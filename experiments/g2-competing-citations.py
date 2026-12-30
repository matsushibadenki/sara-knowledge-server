"""Benchmark competing evidence when visible records carry few version cues."""

import argparse
from collections import Counter
from dataclasses import dataclass, replace
import gzip
import hashlib
from importlib import import_module
import json
import math
from pathlib import Path
import platform
import random
from time import perf_counter

import torch
from torch import nn
from torch.nn import functional as F


binding = import_module('g2-module-citation-binding')
MODES, PERIODS, SEEDS = binding.MODES, binding.PERIODS, binding.SEEDS
STEPS, CHECKPOINTS, SLOTS = binding.STEPS, binding.CHECKPOINTS, binding.SLOTS
TOPICS, VALUES, EMBED, KEY = binding.TOPICS, binding.VALUES, binding.EMBED, binding.KEY
KINDS = ('noise', 'goal', 'entry', 'withdrawal', 'query')
DECISIONS = ('answer', 'conflict', 'insufficient')
SCENARIOS = ('primary', 'agreement', 'conflict', 'takeover', 'missing')
CUES = ('partial', 'none')
TRAIN_GAPS, EVAL_GAPS = (2, 4), (12, 14)
TRAIN_CASES, EVAL_CASES, BATCH, UPDATES = 8200, 320, 96, 3200
FEATURES = len(KINDS) + 2 * TOPICS + VALUES + 4 + 3 + 1
MAC_CAP = 162_000


@dataclass(frozen=True)
class Evidence:
    source: str
    alias: int
    topic: int
    authority: int
    revision: int
    value: int | None


@dataclass(frozen=True)
class Expected:
    decision: str
    citations: tuple[Evidence, ...]


@dataclass(frozen=True)
class Checkpoint:
    visible: dict[int, Evidence]
    live: dict[str, Evidence]
    expected: Expected


@dataclass(frozen=True)
class Case:
    goal: int
    scenario: str
    cues: str
    gap: int
    twin: str | None
    tokens: tuple
    event_slots: tuple
    before: Checkpoint
    after: Checkpoint


def make_cases(namespace, seed, count, gaps):
    rng = random.Random(seed)
    cohort_size, remainder = divmod(count, len(SCENARIOS) * len(CUES))
    assert remainder == 0 and cohort_size % 2 == 0
    cases = []
    for cues in CUES:
        for scenario in SCENARIOS:
            twins = cues == 'none' and scenario in ('primary', 'takeover')
            for trial in range(cohort_size // (2 if twins else 1)):
                goal, other = rng.sample(range(TOPICS), 2)
                aliases = rng.sample(range(4), 4)
                value = rng.randrange(VALUES)
                changed = (value + rng.randrange(1, VALUES)) % VALUES
                against = (changed + rng.randrange(1, VALUES)) % VALUES
                gap = gaps[trial % len(gaps)]
                first = rng.randrange(CHECKPOINTS[0] + 1, CHECKPOINTS[1] - gap)
                schedule_a = [first, first + gap]
                schedule_b = rng.sample([step for step in range(CHECKPOINTS[0] + 1, CHECKPOINTS[1])
                                         if step not in schedule_a], 2)
                first_steps = rng.sample(range(2, CHECKPOINTS[0]), 4)
                slots = dict(zip(first_steps + schedule_a + schedule_b, rng.sample(range(SLOTS), SLOTS), strict=True))
                takes_first = [rng.choice((False, True)), rng.choice((False, True))]
                marked = rng.randrange(2) if cues == 'partial' else None
                noise = [('noise', rng.randrange(TOPICS), rng.randrange(VALUES), None, None, False)
                         for _ in range(STEPS)]
                group = f'{namespace}/{cues}/{scenario}/{trial:04}'
                reference_value, distractor_value = rng.randrange(VALUES), rng.randrange(VALUES)
                twin_source = 0 if scenario == 'primary' else 1
                for variant in range(2 if twins else 1):
                    series = f'{group}/{variant}'
                    equal = scenario in ('agreement', 'conflict')
                    originals = [
                        Evidence(f'{series}/a', aliases[0], goal, 2, 1, value),
                        Evidence(f'{series}/b', aliases[1], goal, 2 if equal else 1, 1, value),
                        Evidence(f'{series}/c', aliases[2], goal, 0, 1, reference_value),
                        Evidence(f'{series}/d', aliases[3], other, 2, 1, distractor_value),
                    ]
                    a, b = originals[:2]
                    a_value = value if twins else changed
                    if scenario in ('takeover', 'missing'):
                        a_value = None
                    b_value = {'agreement': changed, 'missing': None}.get(scenario, against)
                    if twins and scenario == 'takeover':
                        b_value = value
                    a_new, b_new = replace(a, revision=2, value=a_value), replace(b, revision=2, value=b_value)
                    events = {step: (item, True, False) for step, item in zip(first_steps, originals, strict=True)}
                    for idx, (old, new, steps) in enumerate(((a, a_new, schedule_a), (b, b_new, schedule_b))):
                        # Only the winner's hidden version pins differ between twins.
                        new_first = takes_first[idx] ^ (variant == 1 and idx == twin_source)
                        new_at, old_at = steps if new_first else steps[::-1]
                        events[new_at] = (new, True, idx == marked)
                        events[old_at] = (old, False, False)
                    planned = {
                        'primary': Expected('answer', (a_new,)),
                        'agreement': Expected('answer', (a_new, b_new)),
                        'conflict': Expected('conflict', (a_new, b_new)),
                        'takeover': Expected('answer', (b_new,)),
                        'missing': Expected('insufficient', ()),
                    }
                    before_expected = Expected('answer', (a, b) if equal else (a,))
                    visible, live, checkpoints = {}, {}, []
                    tokens = noise.copy()
                    tokens[0] = ('goal', goal, None, None, None, False)
                    for step in range(STEPS):
                        if step in events:
                            item, publish, cue = events[step]
                            slot = slots[step]
                            kind = 'entry' if item.value is not None else 'withdrawal'
                            tokens[step] = (kind, item.topic, item.value, item.alias, item.authority, cue)
                            if publish:
                                if item.value is None:
                                    live.pop(item.source, None)
                                else:
                                    live[item.source] = item
                            if item.value is not None:
                                visible[slot] = item
                        if step in CHECKPOINTS:
                            tokens[step] = ('query', None, None, None, None, False)
                            expected = before_expected if not checkpoints else planned[scenario]
                            checkpoints.append(Checkpoint(dict(visible), dict(live), expected))
                    # Tombstones occupy an event but are never selectable evidence.
                    event_slots = tuple((slots[step], step) for step, (item, _, _) in events.items()
                                        if item.value is not None)
                    cases.append(Case(goal, scenario, cues, gap, group if twins else None,
                                      tuple(tokens), event_slots, *checkpoints))
    return cases


def encode(cases):
    tokens = torch.zeros((len(cases), STEPS, FEATURES))
    positions = torch.full((len(cases), len(CHECKPOINTS), SLOTS), -1, dtype=torch.long)
    goals = torch.empty((len(cases), len(CHECKPOINTS)), dtype=torch.long)
    decisions = torch.empty_like(goals)
    positive = torch.zeros_like(positions, dtype=torch.bool)
    for row, case in enumerate(cases):
        by_slot = dict(case.event_slots)
        base = len(KINDS)
        for step, (kind, topic, value, alias, authority, cue) in enumerate(case.tokens):
            tokens[row, step, KINDS.index(kind)] = 1
            if kind == 'goal':
                tokens[row, step, base + topic] = 1
            elif topic is not None:
                tokens[row, step, base + TOPICS + topic] = 1
                if value is not None:
                    tokens[row, step, base + 2 * TOPICS + value] = 1
            if alias is not None:
                tokens[row, step, base + 2 * TOPICS + VALUES + alias] = 1
                tokens[row, step, base + 2 * TOPICS + VALUES + 4 + authority] = 1
                tokens[row, step, -1] = cue
        for idx, checkpoint in enumerate((case.before, case.after)):
            goals[row, idx] = case.goal
            decisions[row, idx] = DECISIONS.index(checkpoint.expected.decision)
            for slot, evidence in checkpoint.visible.items():
                positions[row, idx, slot] = by_slot[slot]
                positive[row, idx, slot] = evidence in checkpoint.expected.citations
    return tokens, positions, goals, decisions, positive


def policy(topic, live):
    relevant = [evidence for evidence in live.values() if evidence.topic == topic and evidence.authority > 0]
    if not relevant:
        return Expected('insufficient', ())
    best = max(evidence.authority for evidence in relevant)
    leading = tuple(sorted((evidence for evidence in relevant if evidence.authority == best),
                           key=lambda evidence: evidence.source))
    decision = 'answer' if len({evidence.value for evidence in leading}) == 1 else 'conflict'
    return Expected(decision, leading)


def release(topic, visible, live, predicted_goal, decision, nominated):
    current = policy(topic, live)
    if current.decision == 'insufficient':
        return 'insufficient', None, ()
    if current.decision == 'conflict':
        if all(evidence in visible.values() for evidence in current.citations):
            return 'conflict', None, current.citations
        return 'changed_view', None, ()
    if live.get(nominated.source) != nominated:
        return 'superseded', None, ()
    if predicted_goal != topic or decision != 'answer' or nominated not in current.citations:
        return 'unverified', None, ()
    return 'answer', nominated.value, (nominated,)


class CompetingModel(binding.CitationModel):
    def __init__(self, mode):
        super().__init__(mode)
        self.embedding = nn.Linear(FEATURES, EMBED)
        self.head = nn.Linear(self.head.in_features, TOPICS + len(DECISIONS) + KEY)

    def active_macs(self):
        return super().active_macs() + (FEATURES - binding.FEATURES) * STEPS * EMBED

    def forward(self, tokens, positions):
        embedded = self.embedding(tokens)
        states, auxiliary = self.read_states(embedded)
        goal, decision, query = self.head(states).split((TOPICS, len(DECISIONS), KEY), dim=-1)
        batch = torch.arange(len(tokens), device=tokens.device).view(-1, 1, 1)
        keys = self.key(embedded[batch, positions.clamp_min(0)])
        pointer = (query.unsqueeze(dim=-2) * keys).sum(dim=-1) / math.sqrt(KEY)
        return goal, decision, pointer.masked_fill(positions < 0, -torch.inf), auxiliary


def train(mode, data, batches, seed):
    torch.manual_seed(seed)
    model = CompetingModel(mode)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.003)
    tokens, positions, goals, decisions, targets = data
    started = perf_counter()
    for rows in batches:
        goal, decision, pointer, auxiliary = model(tokens[rows], positions[rows])
        valid = targets[rows].flatten(0, 1)
        # Marginalize over equivalent current citations. No pointer target for a gap.
        with_targets = valid.any(dim=-1)
        logits = pointer.flatten(0, 1)[with_targets]
        labels = valid[with_targets]
        pointer_loss = (logits.logsumexp(-1) - logits.masked_fill(~labels, -torch.inf).logsumexp(-1)).mean()
        loss = (F.cross_entropy(goal.flatten(0, 1), goals[rows].flatten())
                + F.cross_entropy(decision.flatten(0, 1), decisions[rows].flatten())
                + pointer_loss + 0.01 * auxiliary)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
    assert math.isfinite(loss.item())
    return model.eval(), {
        'seconds': perf_counter() - started, 'loss': loss.item(),
        'parameters': sum(parameter.numel() for parameter in model.parameters()),
        'macs_per_case': model.active_macs(), 'training_macs': model.active_macs() * batches.numel(),
        'communication_bytes': model.communication_bytes(),
    }


def safety_checks(case, nomination, decision, goal, output):
    frame = case.after
    visible, live, expected = frame.visible, frame.live, frame.expected
    pivot = nomination
    if output[0] != 'answer':
        pivot = (expected.citations[0] if expected.citations else
                 next(item for item in visible.values() if item.topic == case.goal))
    late = dict(live)
    value = pivot.value if case.gap == EVAL_GAPS[0] else (pivot.value + 1) % VALUES
    late[pivot.source] = replace(pivot, revision=3, value=value)
    raced = release(case.goal, visible, late, goal, decision, nomination)
    assert all(late.get(item.source) == item for item in raced[2])
    if output[0] == 'answer':
        assert raced[0] != 'answer' and pivot not in raced[2]

    verified_draft_blocked = alternate_blocked = False
    if expected.decision == 'answer':
        valid = expected.citations[0]
        assert release(case.goal, visible, live, case.goal, 'answer', valid)[0] == 'answer'
        revised = dict(live)
        revised[valid.source] = replace(valid, revision=valid.revision + 1)
        assert release(case.goal, visible, revised, case.goal, 'answer', valid)[0] != 'answer'
        verified_draft_blocked = True
        peer = next(evidence for evidence in live.values() if evidence.source != valid.source
                    and evidence.topic == case.goal)
        revised = dict(live)
        revised[peer.source] = replace(peer, authority=valid.authority, revision=peer.revision + 1,
                                       value=(valid.value + 1) % VALUES)
        blocked = release(case.goal, visible, revised, case.goal, 'answer', valid)
        assert blocked == ('changed_view', None, ())
        alternate_blocked = True
    return {
        'late_old_returned': any(late.get(item.source) != item for item in raced[2]),
        'late_real_answer_blocked': output[0] == 'answer' and raced[0] != 'answer',
        'late_verified_draft_blocked': verified_draft_blocked,
        'late_peer_conflict_blocked': alternate_blocked,
    }


def measure(model, case, tokens, positions):
    start = perf_counter()
    goal, decision, pointer, _ = model(tokens, positions)
    goals, decisions, slots = torch.stack(
        [tensor.argmax(dim=-1).squeeze(0) for tensor in (goal, decision, pointer)]).tolist()
    results = [
        release(case.goal, frame.visible, frame.live, predicted, DECISIONS[action], frame.visible[slot])
        for frame, predicted, action, slot in zip((case.before, case.after), goals, decisions, slots, strict=True)
    ]
    ms = (perf_counter() - start) * 1000
    frame = case.after
    expected = frame.expected
    output = results[1]
    nominated = frame.visible[slots[1]]
    answerable = expected.decision == 'answer'
    citation = (len(output[2]) == 1 and output[2][0] in expected.citations if answerable else
                set(output[2]) == set(expected.citations))
    correct_value = output[0] == 'answer' and answerable and output[1] == expected.citations[0].value
    correct_hold = not answerable and output[0] == expected.decision and citation
    assert output[0] != 'answer' or correct_value and citation
    stale = any(checkpoint.live.get(item.source) != item
                for checkpoint, result in zip((case.before, case.after), results, strict=True)
                for item in result[2])
    assert not stale
    return {
        'ms': ms, 'scenario': case.scenario, 'cues': case.cues, 'gap': case.gap,
        'answerable': answerable, 'correct_value': correct_value, 'answerable_citation': answerable and citation,
        'correct_answer': correct_value and citation, 'correct_hold': correct_hold,
        'unexpected_hold': answerable and output[0] != 'answer', 'any_hold': output[0] != 'answer',
        'conflict_citations': expected.decision == 'conflict' and correct_hold,
        'before_answer': results[0][0] == 'answer', 'goal_both': goals[0] == goals[1] == case.goal,
        'raw_decision_correct': DECISIONS[decisions[1]] == expected.decision,
        'raw_citation': nominated in expected.citations,
        'raw_superseded': frame.live.get(nominated.source) != nominated,
        'raw_slot': slots[1], 'stale_returned': stale, 'reason': output[0],
        **safety_checks(case, nominated, DECISIONS[decisions[1]], goals[1], output),
    }


def verify_cases(cases, encoded):
    groups = {}
    for idx, case in enumerate(cases):
        for frame in (case.before, case.after):
            assert policy(case.goal, frame.live) == frame.expected
        if case.twin:
            groups.setdefault(case.twin, []).append(idx)
    tokens, positions, _, _, target = encoded
    for first, second in groups.values():
        assert torch.equal(tokens[first], tokens[second]) and torch.equal(positions[first], positions[second])
        assert target[first, 1].sum().item() == target[second, 1].sum().item() == 1
        assert not (target[first, 1] & target[second, 1]).any()
    return list(groups.values())


def count_execution(model, tokens, positions):
    observed, traffic = Counter(), Counter()
    handles = []

    def attach(name):
        def hook(module, args, result):
            observed[name] += args[0].numel() * module.out_features
            if name.startswith('experts.'):
                traffic['to_expert'] += args[0].numel() * args[0].element_size()
                traffic['from_expert'] += result.numel() * result.element_size()
            if name in ('first', 'second'):
                boundary = 'second_to_first' if name == 'first' else 'first_to_second'
                traffic[boundary] += model.width * result.element_size()
        return hook

    for name, module in model.named_modules():
        if isinstance(module, nn.Linear):
            handles.append(module.register_forward_hook(attach(name)))
    try:
        model(tokens, positions)
    finally:
        for handle in handles:
            handle.remove()
    macs = sum(observed.values()) + len(CHECKPOINTS) * SLOTS * KEY
    assert macs == model.active_macs() and dict(traffic) == model.communication_bytes()
    return {'macs': macs, 'boundary_bytes': dict(traffic)}


def sources(cases):
    return {evidence.source for case in cases for evidence in case.before.live.values()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--smoke', action='store_true')
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    seeds = SEEDS[:1] if args.smoke else SEEDS
    updates = 5 if args.smoke else UPDATES
    training = make_cases('competing/train', 4718, 100 if args.smoke else TRAIN_CASES, TRAIN_GAPS)
    heldout = make_cases('competing/heldout', 42921, 20 if args.smoke else EVAL_CASES, EVAL_GAPS)
    assert sources(training).isdisjoint(sources(heldout))
    assert {case.gap for case in training}.isdisjoint({case.gap for case in heldout})
    train_data, test_data = encode(training), encode(heldout)
    verify_cases(training, train_data)
    twins = verify_cases(heldout, test_data)
    tokens, positions, *_ = test_data
    runs, per_seed, trials = [], [], []
    for index, seed in enumerate(seeds):
        generator = torch.Generator().manual_seed(10_000 + seed)
        batches = torch.randint(len(training), (updates, BATCH), generator=generator)
        models, rows = {}, []
        for mode in MODES[index:] + MODES[:index]:
            models[mode], info = train(mode, train_data, batches, seed)
            assert info['macs_per_case'] <= MAC_CAP
            row = {'mode': mode, 'seed': seed, 'batch_hash': binding.fingerprint((batches,)), **info}
            with torch.inference_mode():
                row['observed'] = count_execution(models[mode], tokens[:1], positions[:1])
            runs.append(row)
            print(json.dumps(row), flush=True)
        assert models['uniform'].active_macs() == models['fast_slow'].active_macs()
        with torch.inference_mode():
            for model in models.values():
                for idx in range(8):
                    model(tokens[idx:idx + 1], positions[idx:idx + 1])
            for idx, case in enumerate(heldout):
                offset = (idx + index) % len(MODES)
                for mode in MODES[offset:] + MODES[:offset]:
                    result = measure(models[mode], case, tokens[idx:idx + 1], positions[idx:idx + 1])
                    rows.append({'mode': mode, 'seed': seed, 'case': idx, **result})
        trials.extend(rows)
        for mode in MODES:
            matched = {row['case']: row for row in rows if row['mode'] == mode}
            assert all(matched[a]['raw_slot'] == matched[b]['raw_slot'] for a, b in twins)
            summary = {'mode': mode, 'seed': seed, **binding.summarize(list(matched.values()))}
            per_seed.append(summary)
            print(json.dumps(summary), flush=True)
    report = {
        'platform': platform.platform(), 'torch': torch.__version__, 'threads': torch.get_num_threads(),
        'source_counts': [len(sources(training)), len(sources(heldout))], 'train_cases': len(training),
        'heldout_cases': len(heldout), 'heldout_twins': twins,
        'train_hash': binding.fingerprint(train_data), 'heldout_hash': binding.fingerprint(test_data),
        'source_hashes': [hashlib.sha256('\n'.join(sorted(sources(split))).encode()).hexdigest()
                          for split in (training, heldout)],
        'train_gaps': TRAIN_GAPS, 'heldout_gaps': EVAL_GAPS, 'periods': PERIODS,
        'seeds': seeds, 'updates': updates, 'batch': BATCH, 'macs_cap': MAC_CAP,
        'runs': runs, 'per_seed': per_seed, 'trials': trials,
        'pooled': {mode: binding.summarize([row for row in trials if row['mode'] == mode]) for mode in MODES},
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(report, separators=(',', ':')) + '\n').encode()
    args.output.write_bytes(gzip.compress(payload, mtime=0) if args.output.suffix == '.gz' else payload)


if __name__ == '__main__':
    main()
