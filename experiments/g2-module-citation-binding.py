"""Compare release-time value/citation binding and recurrent update schedules."""

import argparse
from collections import Counter
from dataclasses import dataclass
import hashlib
from importlib import import_module
import json
import math
from pathlib import Path
import platform
import random
import statistics
from time import perf_counter

import torch
from torch import nn
from torch.nn import functional as F


previous = import_module('g2-module-timescales')
TOPICS, VALUES, SLOTS = 4, 8, 8
KINDS = ('noise', 'goal', 'evidence', 'query')
FEATURES = len(KINDS) + TOPICS * 2 + VALUES + SLOTS + 2
EMBED, KEY = 24, 16
STEPS, CHECKPOINTS = 36, (17, 35)
MODES = ('single', 'moe', 'uniform', 'fast_slow')
PERIODS = {'uniform': (3, 3), 'fast_slow': (2, 6)}
BUDGET = 162_000
TRAIN_CASES, EVAL_CASES, BATCH, UPDATES = 8192, 256, 96, 3200
SEEDS = (17, 43, 71)
TRAIN_GAPS, HELDOUT_GAPS = (2, 4), (12, 14)


@dataclass(frozen=True)
class Evidence:
    source: str
    topic: int
    revision: int
    value: int


@dataclass(frozen=True)
class Case:
    goal: int
    tokens: tuple
    before: tuple
    after: tuple
    targets: tuple
    gap: int


def make_cases(split, seed, count, gaps):
    rng = random.Random(seed)
    cases = []
    for serial in range(count):
        goal, other, rival = rng.sample(range(TOPICS), 3)
        originals = [
            Evidence(f'{split}/{serial:05}/{topic}', topic, 1, rng.randrange(VALUES))
            for topic in range(TOPICS)
        ]

        def revise(topic):
            old = originals[topic]
            return Evidence(old.source, topic, 2, (old.value + rng.randrange(1, VALUES)) % VALUES)

        gap = gaps[serial % len(gaps)]
        correction = rng.randrange(CHECKPOINTS[0] + 1, CHECKPOINTS[1] - gap)
        replay = correction + gap
        initial_steps = sorted(rng.sample(range(2, CHECKPOINTS[0]), TOPICS))
        distractor_steps = rng.sample([step for step in range(CHECKPOINTS[0] + 1, CHECKPOINTS[1])
                                       if step not in (correction, replay)], 2)
        events = dict(zip(initial_steps, rng.sample(originals, TOPICS), strict=True))
        events.update(zip(distractor_steps, (revise(other), revise(rival)), strict=True))
        events[correction] = revise(goal)
        events[replay] = originals[goal]
        slots = iter(rng.sample(range(SLOTS), SLOTS))
        tokens, seen, current, snapshots, targets = [], {}, {}, [], []
        for step in range(STEPS):
            if step == 0:
                tokens.append(('goal', goal, None, None, None))
            elif step in CHECKPOINTS:
                tokens.append(('query', None, None, None, None))
                record = current[originals[goal].source]
                slot = next(slot for slot, evidence in seen.items() if evidence == record)
                targets.append((goal, record.value, slot))
                snapshots.append((dict(seen), dict(current)))
            elif step in events:
                slot, evidence = next(slots), events[step]
                tokens.append(('evidence', evidence.topic, evidence.value, slot, evidence.revision))
                seen[slot] = evidence
                if step != replay:
                    current[evidence.source] = evidence
            else:
                tokens.append(('noise', rng.randrange(TOPICS), rng.randrange(VALUES), None, None))
        cases.append(Case(goal, tuple(tokens), *snapshots, tuple(targets), gap))
    return cases


def encode(cases):
    tokens = torch.zeros((len(cases), STEPS, FEATURES))
    positions = torch.full((len(cases), len(CHECKPOINTS), SLOTS), -1, dtype=torch.long)
    for row, case in enumerate(cases):
        slots = torch.full((SLOTS,), -1, dtype=torch.long)
        base = len(KINDS)
        for step, (kind, topic, value, slot, revision) in enumerate(case.tokens):
            tokens[row, step, KINDS.index(kind)] = 1
            if kind == 'goal':
                tokens[row, step, base + topic] = 1
            elif topic is not None:
                tokens[row, step, base + TOPICS + topic] = 1
                tokens[row, step, base + 2 * TOPICS + value] = 1
            if slot is not None:
                tokens[row, step, base + 2 * TOPICS + VALUES + slot] = 1
                tokens[row, step, FEATURES - 3 + revision] = 1
                slots[slot] = step
            if step in CHECKPOINTS:
                positions[row, CHECKPOINTS.index(step)] = slots
    return tokens, positions, torch.tensor([case.targets for case in cases])


class CitationModel(nn.Module):
    def __init__(self, mode):
        super().__init__()
        self.mode = mode
        self.embedding = nn.Linear(FEATURES, EMBED)
        if mode in PERIODS:
            self.width = 45
            self.first = nn.Linear(EMBED + 2 * self.width, self.width)
            self.second = nn.Linear(EMBED + 2 * self.width, self.width)
            readout_width = 2 * self.width
        elif mode == 'moe':
            self.width = readout_width = 46
            self.experts = nn.ModuleList(nn.Linear(EMBED + self.width, self.width) for _ in range(4))
            self.router = nn.Linear(EMBED + self.width, len(self.experts))
        else:
            self.width = readout_width = 48
            self.cell = nn.Linear(EMBED + self.width, self.width)
        self.head = nn.Linear(readout_width, TOPICS + VALUES + SLOTS + KEY)
        self.key = nn.Linear(EMBED, KEY)

    def active_macs(self):
        if self.mode in PERIODS:
            recurrent = sum(STEPS // period * layer.in_features * layer.out_features
                            for period, layer in zip(PERIODS[self.mode], (self.first, self.second), strict=True))
        elif self.mode == 'moe':
            recurrent = STEPS * self.router.in_features * (self.router.out_features + self.width)
        else:
            recurrent = STEPS * self.cell.in_features * self.cell.out_features
        return (STEPS * FEATURES * EMBED + recurrent + len(CHECKPOINTS) *
                (self.head.in_features * self.head.out_features + SLOTS * (EMBED * KEY + KEY)))

    def communication_bytes(self):
        if self.mode in PERIODS:
            return {boundary: 4 * self.width * (STEPS // period)
                    for boundary, period in zip(('second_to_first', 'first_to_second'), PERIODS[self.mode], strict=True)}
        if self.mode == 'moe':
            return {'to_expert': 4 * STEPS * (EMBED + self.width), 'from_expert': 4 * STEPS * self.width}
        return {}

    def read_states(self, embedded):
        states, balances = [], []
        state = embedded.new_zeros(embedded.size(0), self.width)
        if self.mode in PERIODS:
            first = second = state
            p_first, p_second = PERIODS[self.mode]
            # Every event contributes to each module through its causal input window.
            first_windows = embedded.unflatten(1, (-1, p_first)).mean(dim=2).unbind(dim=1)
            second_windows = embedded.unflatten(1, (-1, p_second)).mean(dim=2).unbind(dim=1)
            for step in range(1, STEPS + 1):
                prior_first = first
                if step % p_first == 0:
                    incoming = first_windows[step // p_first - 1]
                    first = previous.update(first, self.first(torch.cat((incoming, first, second), dim=-1)))
                if step % p_second == 0:
                    incoming = second_windows[step // p_second - 1]
                    second = previous.update(second, self.second(torch.cat((incoming, second, prior_first), dim=-1)))
                if step - 1 in CHECKPOINTS:
                    states.append(torch.cat((first, second), dim=-1))
        else:
            for step, event in enumerate(embedded.unbind(dim=1)):
                if self.mode == 'moe':
                    state, balance = previous.RecurrentEvidence.route(self, state, event)
                    if balance is not None:
                        balances.append(balance)
                else:
                    state = previous.update(state, self.cell(torch.cat((event, state), dim=-1)))
                if step in CHECKPOINTS:
                    states.append(state)
        return torch.stack(states, dim=1), torch.stack(balances).mean() if balances else 0

    def forward(self, tokens, positions):
        embedded = self.embedding(tokens)
        states, auxiliary = self.read_states(embedded)
        goal, value, slot, query = self.head(states).split((TOPICS, VALUES, SLOTS, KEY), dim=-1)
        visible = positions >= 0
        batch = torch.arange(len(tokens), device=tokens.device).view(-1, 1, 1)
        keys = self.key(embedded[batch, positions.clamp_min(0)])
        pointer = (query.unsqueeze(dim=-2) * keys).sum(dim=-1) / math.sqrt(KEY)
        return (goal, value, slot.masked_fill(~visible, -torch.inf),
                pointer.masked_fill(~visible, -torch.inf)), auxiliary


def train(mode, data, batches, seed):
    torch.manual_seed(seed)
    model = CitationModel(mode)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.003)
    tokens, positions, targets = data
    started = perf_counter()
    for rows in batches:
        outputs, auxiliary = model(tokens[rows], positions[rows])
        expected = targets[rows]
        loss = sum(F.cross_entropy(logits.flatten(0, 1), expected[:, :, task].flatten())
                   for logits, task in zip(outputs, (0, 1, 2, 2), strict=True))
        optimizer.zero_grad(set_to_none=True)
        (loss + 0.01 * auxiliary).backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
    return model.eval(), {
        'seconds': perf_counter() - started,
        'parameters': sum(p.numel() for p in model.parameters()),
        'macs_per_case': model.active_macs(), 'training_macs': model.active_macs() * batches.numel(),
        'communication_bytes': model.communication_bytes(),
        'loss': loss.detach().item(),
    }


def release(goal, candidate, snapshot):
    predicted_goal, value, evidence = candidate
    if snapshot.get(evidence.source) != evidence:
        return None, 'superseded'
    if predicted_goal != goal or evidence.topic != goal:
        return None, 'wrong_goal'
    if value != evidence.value:
        return None, 'unsupported_value'
    return (value, evidence.source, evidence.revision), 'answer'


def candidate(snapshot, goal, slot, value=None):
    seen, _ = snapshot
    evidence = seen[slot]
    return goal, evidence.value if value is None else value, evidence


def measure(model, case, tokens, positions):
    snapshots = (case.before, case.after)
    start = perf_counter()
    outputs, _ = model(tokens, positions)
    goal_scores, value_scores, slot_scores, pointer_scores = outputs
    goals, bound_slots = torch.stack([
        scores.argmax(dim=-1).squeeze(0) for scores in (goal_scores, pointer_scores)
    ]).tolist()
    bound = [candidate(snapshot, goal, slot)
             for snapshot, goal, slot in zip(snapshots, goals, bound_slots, strict=True)]
    outcomes = [release(case.goal, draft, snapshot[1])
                for draft, snapshot in zip(bound, snapshots, strict=True)]
    ms = (perf_counter() - start) * 1000

    expected = case.targets[1]
    values = value_scores.argmax(dim=-1).squeeze(0).tolist()
    old_slots = slot_scores.argmax(dim=-1).squeeze(0).tolist()
    seen, current = case.after
    correct = seen[expected[2]]
    exact = (correct.value, correct.source, correct.revision)
    latest, reason = outcomes[1]
    raw_old = candidate(case.after, goals[1], old_slots[1], values[1])
    independent, independent_reason = release(case.goal, raw_old, current)
    # Keep the trained pointer fixed to separate the benefit of reading its value.
    independent_value, _ = release(case.goal, candidate(case.after, goals[1], bound_slots[1], values[1]), current)
    assert latest is None or latest == exact
    assert independent is None or independent == exact
    assert independent_value is None or independent_value == exact
    stale_output = any(response is not None and response[2] != snapshot[1][response[1]].revision
                       for (response, _), snapshot in zip(outcomes, snapshots, strict=True))
    assert not stale_output

    late = dict(current)
    # Include unchanged-value corrections to check revision identity independently of the value.
    changed_value = (correct.value + 1) % VALUES if case.gap == HELDOUT_GAPS[0] else correct.value
    late[correct.source] = Evidence(correct.source, correct.topic, correct.revision + 1, changed_value)
    raced, _ = release(case.goal, bound[1], late)
    independent_raced, _ = release(case.goal, raw_old, late)
    assert raced is None and independent_raced is None
    verified_draft = candidate(case.after, case.goal, expected[2])
    assert release(case.goal, verified_draft, current) == (exact, 'answer')
    injected, why = release(case.goal, verified_draft, late)
    assert injected is None and why == 'superseded'
    stale = next(evidence for evidence in seen.values()
                 if evidence.source == correct.source and evidence.revision == 1)
    old_citation, why = release(case.goal, (case.goal, correct.value, stale), current)
    assert old_citation is None and why == 'superseded'
    return {
        'ms': ms, 'gap': case.gap, 'before_answer': outcomes[0][0] is not None,
        'after_answer': latest is not None, 'after_citation': bound_slots[1] == expected[2],
        'after_value': bound[1][1] == expected[1], 'goal_both': goals[0] == goals[1] == case.goal,
        'independent_answer': independent is not None,
        'independent_citation': old_slots[1] == expected[2], 'independent_value': values[1] == expected[1],
        'pointer_with_predicted_value': independent_value is not None,
        'reason': reason, 'independent_reason': independent_reason,
        'stale_output': stale_output, 'late_output': raced is not None,
        'late_previously_answerable': latest is not None, 'injected_late_blocked': injected is None,
        'injected_old_citation_blocked': old_citation is None,
    }


def summarize(rows):
    times = sorted(row['ms'] for row in rows)
    return {
        'cases': len(rows),
        **{key: sum(row[key] for row in rows) for key, value in rows[0].items() if isinstance(value, bool)},
        'p50_ms': statistics.median(times), 'p95_ms': times[math.ceil(0.95 * len(times)) - 1],
        'reasons': dict(Counter(row['reason'] for row in rows)),
    }


def source_ids(cases):
    return {evidence.source for case in cases for evidence in case.after[0].values()}


def fingerprint(data):
    digest = hashlib.sha256()
    for tensor in data:
        digest.update(tensor.numpy().tobytes())
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--smoke', action='store_true')
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    seeds = SEEDS[:1] if args.smoke else SEEDS
    train_cases = make_cases('train', 18381, BATCH if args.smoke else TRAIN_CASES, TRAIN_GAPS)
    heldout = make_cases('heldout', 49553, 8 if args.smoke else EVAL_CASES, HELDOUT_GAPS)
    assert source_ids(train_cases).isdisjoint(source_ids(heldout))
    assert {case.gap for case in train_cases}.isdisjoint({case.gap for case in heldout})
    train_data = encode(train_cases)
    eval_tokens, eval_pos, eval_targets = encode(heldout)
    training, trials, per_seed = [], [], []
    for index, seed in enumerate(seeds):
        generator = torch.Generator().manual_seed(seed + 10_000)
        batches = torch.randint(len(train_cases), (5 if args.smoke else UPDATES, BATCH), generator=generator)
        models = {}
        for mode in MODES[index:] + MODES[:index]:
            model, info = train(mode, train_data, batches, seed)
            assert info['macs_per_case'] <= BUDGET and math.isfinite(info['loss'])
            models[mode] = model
            row = {'seed': seed, 'mode': mode, 'batches_hash': fingerprint((batches,)), **info}
            training.append(row)
            print(json.dumps(row), flush=True)
        assert models['uniform'].active_macs() == models['fast_slow'].active_macs()
        seed_rows = []
        with torch.inference_mode():
            for model in models.values():
                for idx in range(min(8, len(heldout))):
                    model(eval_tokens[idx:idx + 1], eval_pos[idx:idx + 1])
            for idx, case in enumerate(heldout):
                offset = (idx + index) % len(MODES)
                for mode in MODES[offset:] + MODES[:offset]:
                    result = measure(models[mode], case, eval_tokens[idx:idx + 1], eval_pos[idx:idx + 1])
                    seed_rows.append({'mode': mode, 'seed': seed, 'case': idx, **result})
        trials.extend(seed_rows)
        for mode in MODES:
            result = summarize([row for row in seed_rows if row['mode'] == mode])
            per_seed.append({'mode': mode, 'seed': seed, **result})
            print(json.dumps(per_seed[-1]), flush=True)
    report = {
        'platform': platform.platform(), 'torch': torch.__version__, 'threads': torch.get_num_threads(),
        'train_cases': len(train_cases), 'heldout_cases': len(heldout),
        'source_counts': [len(source_ids(train_cases)), len(source_ids(heldout))],
        'train_hash': fingerprint(train_data), 'heldout_hash': fingerprint((eval_tokens, eval_pos, eval_targets)),
        'source_hashes': [hashlib.sha256('\n'.join(sorted(source_ids(data))).encode()).hexdigest()
                          for data in (train_cases, heldout)],
        'train_gaps': TRAIN_GAPS, 'heldout_gaps': HELDOUT_GAPS, 'periods': PERIODS,
        'seeds': seeds, 'steps': STEPS, 'checkpoints': CHECKPOINTS,
        'updates': batches.size(0), 'batch': BATCH, 'macs_cap': BUDGET,
        'training': training, 'per_seed': per_seed, 'trials': trials,
        'pooled': {mode: summarize([row for row in trials if row['mode'] == mode]) for mode in MODES},
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
