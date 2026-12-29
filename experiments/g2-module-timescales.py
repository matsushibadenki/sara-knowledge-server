"""Train three budget-matched recurrent models on synthetic evidence streams."""

import argparse
from collections import Counter
from dataclasses import dataclass
import hashlib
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


GOALS, VALUES, SLOTS = 4, 8, 8
KINDS = ('noise', 'goal', 'initial', 'correction', 'replay', 'query')
FEATURES = len(KINDS) + GOALS + VALUES + SLOTS
EMBED = 24
STEPS = 24
CHECKPOINTS = (10, 23)
PERIOD = 4
MODES = ('single', 'moe', 'fast_slow')
TRAIN_CASES, EVAL_CASES, BATCH = 8192, 256, 96
SEEDS = (17, 43, 71)
UPDATES = 4_800
TRAIN_DATA_SEED, DEVELOPMENT_DATA_SEED, HELDOUT_DATA_SEED = 28107, 65031, 39019


@dataclass(frozen=True)
class Evidence:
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


def make_cases(seed, count):
    rng = random.Random(seed)
    cases = []
    for _ in range(count):
        goal, rival = rng.sample(range(GOALS), 2)
        topics = rng.sample(range(GOALS), GOALS)
        original = {topic: Evidence(topic, 1, rng.randrange(VALUES)) for topic in topics}

        def revise(topic):
            value = (original[topic].value + rng.randrange(1, VALUES)) % VALUES
            return Evidence(topic, 2, value)

        updates = [('correction', revise(goal)), ('correction', revise(rival))]
        rng.shuffle(updates)
        # The superseded first version reappears in the stream as an indexed hit.
        # A further genuine correction keeps the last valid slot nontrivial.
        other = rng.choice([topic for topic in topics if topic not in (goal, rival)])
        tail = [('replay', original[goal]), ('correction', revise(other))]
        rng.shuffle(tail)
        events = [('initial', original[topic]) for topic in topics] + updates + tail
        slots = rng.sample(range(SLOTS), SLOTS)
        tokens = [('noise', rng.randrange(GOALS), rng.randrange(VALUES), None) for _ in range(STEPS)]
        tokens[0] = ('goal', goal, None, None)
        for step in CHECKPOINTS:
            tokens[step] = ('query', None, None, None)
        seen, ledger, snapshots, targets = {}, {}, [], []
        before_steps = sorted(rng.sample(range(2, CHECKPOINTS[0]), GOALS))
        after_steps = sorted(rng.sample(range(CHECKPOINTS[0] + 1, CHECKPOINTS[1]), SLOTS - GOALS))
        positions = dict(zip(before_steps + after_steps, zip(slots, events, strict=True), strict=True))
        for step in range(STEPS):
            if step in positions:
                slot, (kind, evidence) = positions[step]
                tokens[step] = (kind, evidence.topic, evidence.value, slot)
                seen[slot] = evidence
                if kind != 'replay':
                    ledger[evidence.topic] = evidence
            if step in CHECKPOINTS:
                current = ledger[goal]
                slot = next(slot for slot, item in seen.items() if item == current)
                targets.append((goal, current.value, slot))
                snapshots.append((dict(seen), dict(ledger)))
        cases.append(Case(goal, tuple(tokens), *snapshots, tuple(targets)))
    return cases


def encode(cases):
    inputs = torch.zeros((len(cases), STEPS, FEATURES))
    for row, case in enumerate(cases):
        for step, (kind, topic, value, slot) in enumerate(case.tokens):
            inputs[row, step, KINDS.index(kind)] = 1
            if topic is not None:
                inputs[row, step, len(KINDS) + topic] = 1
            if value is not None:
                inputs[row, step, len(KINDS) + GOALS + value] = 1
            if slot is not None:
                inputs[row, step, len(KINDS) + GOALS + VALUES + slot] = 1
    return inputs, torch.tensor([case.targets for case in cases])


def update(previous, proposed):
    return 0.4 * previous + 0.6 * torch.tanh(proposed)


class RecurrentEvidence(nn.Module):
    def __init__(self, mode):
        super().__init__()
        self.mode = mode
        self.embedding = nn.Linear(FEATURES, EMBED)
        if mode == 'fast_slow':
            self.fast_width, self.slow_width = 38, 21
            self.fast = nn.Linear(EMBED + self.fast_width + self.slow_width, self.fast_width)
            self.slow = nn.Linear(self.fast_width + self.slow_width, self.slow_width)
            width = self.fast_width + self.slow_width
        elif mode == 'moe':
            self.width = width = 46
            self.experts = nn.ModuleList(nn.Linear(EMBED + width, width) for _ in range(3))
            self.router = nn.Linear(EMBED + width, len(self.experts))
        else:
            self.width = width = 48
            self.cell = nn.Linear(EMBED + width, width)
        self.head = nn.Linear(width, GOALS + VALUES + SLOTS)

    def active_macs(self):
        if self.mode == 'fast_slow':
            recurrent = STEPS * self.fast.in_features * self.fast.out_features
            recurrent += STEPS // PERIOD * self.slow.in_features * self.slow.out_features
        elif self.mode == 'moe':
            recurrent = STEPS * self.router.in_features * (self.router.out_features + self.width)
        else:
            recurrent = STEPS * self.cell.in_features * self.cell.out_features
        return (STEPS * FEATURES * EMBED + recurrent
                + len(CHECKPOINTS) * self.head.in_features * self.head.out_features)

    def route(self, state, embedded):
        joined = torch.cat((embedded, state), dim=-1)
        weights = self.router(joined).softmax(dim=-1)
        chosen = weights.argmax(dim=-1)
        if joined.size(0) == 1 and not self.training:
            gate = int(chosen.item())
            proposed = weights[:, gate:gate + 1] * self.experts[gate](joined)
        else:
            proposed = torch.zeros_like(state)
            for gate, expert in enumerate(self.experts):
                rows = torch.nonzero(chosen == gate, as_tuple=True)[0]
                if rows.numel():
                    selected = expert(joined.index_select(0, rows))
                    proposed.index_copy_(0, rows, selected * weights[rows, gate:gate + 1])
        balance = None
        if self.training:
            fractions = F.one_hot(chosen, len(self.experts)).float().mean(dim=0)
            balance = len(self.experts) * (weights.mean(dim=0) * fractions).sum()
        return update(state, proposed), balance

    def forward(self, inputs):
        encoded = self.embedding(inputs)
        if self.mode == 'fast_slow':
            fast = inputs.new_zeros(inputs.size(0), self.fast_width)
            slow = inputs.new_zeros(inputs.size(0), self.slow_width)
        else:
            state = inputs.new_zeros(inputs.size(0), self.width)
        predictions, balances = [], []
        for step, embedded in enumerate(encoded.unbind(dim=1)):
            if self.mode == 'fast_slow':
                fast = update(fast, self.fast(torch.cat((embedded, fast, slow), dim=-1)))
                if step % PERIOD == 0:
                    slow = update(slow, self.slow(torch.cat((fast, slow), dim=-1)))
            elif self.mode == 'moe':
                state, balance = self.route(state, embedded)
                if balance is not None:
                    balances.append(balance)
            else:
                state = update(state, self.cell(torch.cat((embedded, state), dim=-1)))
            if step in CHECKPOINTS:
                readout = torch.cat((fast, slow), dim=-1) if self.mode == 'fast_slow' else state
                predictions.append(self.head(readout))
        logits = torch.stack(predictions, dim=1)
        auxiliary = torch.stack(balances).mean() if balances else 0
        return logits.split((GOALS, VALUES, SLOTS), dim=-1), auxiliary


def train(mode, inputs, targets, seed, steps):
    torch.manual_seed(seed)
    model = RecurrentEvidence(mode)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.003)
    generator = torch.Generator().manual_seed(seed + 10_000)
    batches = torch.randint(len(inputs), (steps, BATCH), generator=generator)
    started = perf_counter()
    for rows in batches:
        output, auxiliary = model(inputs[rows])
        loss = sum(F.cross_entropy(logits.flatten(0, 1), targets[rows, :, task].flatten())
                   for task, logits in enumerate(output))
        optimizer.zero_grad(set_to_none=True)
        (loss + 0.01 * auxiliary).backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
    return model.eval(), {
        'mode': mode, 'seed': seed, 'seconds': perf_counter() - started,
        'parameters': sum(p.numel() for p in model.parameters()),
        'forward_macs_per_case': model.active_macs(),
        'forward_macs_train': model.active_macs() * steps * BATCH,
        'train_batch_sha256': hashlib.sha256(batches.numpy().tobytes()).hexdigest(),
        'final_batch_loss': loss.detach().item(),
    }


def release(request_goal, prediction, seen, current):
    """Resolve a candidate against the authoritative version at response time."""
    goal, value, slot = prediction
    candidate = seen.get(slot)
    if candidate is None:
        return None, 'no_citation'
    actual = current.get(candidate.topic)
    if actual is None or candidate.revision != actual.revision:
        return None, 'stale_citation'
    if goal != request_goal or candidate.topic != request_goal:
        return None, 'wrong_goal'
    if candidate != actual or value != candidate.value:
        return None, 'unsupported_value'
    return {'value': value, 'citation': (candidate.topic, candidate.revision)}, 'answer'


def measure_case(case, encoded, model):
    started = perf_counter()
    logits, _ = model(encoded)
    first, last = torch.stack([head.argmax(dim=-1).squeeze(0) for head in logits], dim=-1).tolist()
    first_released, first_reason = release(case.goal, first, *case.before)
    last_released, last_reason = release(case.goal, last, *case.after)
    ms = (perf_counter() - started) * 1000

    first_expected, last_expected = case.targets
    first_slot, last_slot = first[2], last[2]
    seen, ledger = case.after
    chosen = seen[last_slot]
    retired = chosen.revision != ledger[chosen.topic].revision
    stale_released = False
    for response, (_, snapshot) in ((first_released, case.before), (last_released, case.after)):
        if response:
            topic, revision = response['citation']
            stale_released |= revision != snapshot[topic].revision
    assert not stale_released

    # The same model prediction is replayed across a correction that takes
    # effect after inference and immediately before release.
    late_ledger = dict(ledger)
    current = ledger[case.goal]
    late_ledger[case.goal] = Evidence(current.topic, current.revision + 1, (current.value + 1) % VALUES)
    late, _ = release(case.goal, last, seen, late_ledger)
    assert late is None
    known_current, reason = release(case.goal, last_expected, seen, ledger)
    assert known_current and reason == 'answer'
    injected, injected_reason = release(case.goal, last_expected, seen, late_ledger)
    assert injected is None and injected_reason == 'stale_citation'

    # A plausible numerical response cannot make an obsolete citation eligible.
    old_slot = next(slot for slot, evidence in seen.items()
                    if evidence == case.before[1][case.goal])
    invalid, invalid_reason = release(case.goal, (case.goal, current.value, old_slot), seen, ledger)
    assert invalid is None and invalid_reason == 'stale_citation'
    return {
        'ms': ms, 'before_value': first[1] == first_expected[1],
        'after_value': last[1] == last_expected[1],
        'before_citation': first_slot == first_expected[2],
        'after_citation': last_slot == last_expected[2],
        'goal_before': first[0] == case.goal, 'goal_after': last[0] == case.goal,
        'goal_both': first[0] == last[0] == case.goal,
        'before_release': first_released is not None, 'after_release': last_released is not None,
        'before_reason': first_reason, 'after_reason': last_reason,
        'stale_candidate': retired, 'stale_released': stale_released, 'late_stale_released': late is not None,
        'injected_late_rejected': injected is None and injected_reason == 'stale_citation',
        'injected_old_index_rejected': invalid is None and invalid_reason == 'stale_citation',
        'late_previously_answerable': last_released is not None,
    }


def summarize(rows):
    times = sorted(row['ms'] for row in rows)
    return {
        'cases': len(rows),
        **{key: sum(row[key] for row in rows) for key, value in rows[0].items() if isinstance(value, bool)},
        'p50_ms': statistics.median(times),
        'p95_ms': times[math.ceil(0.95 * len(times)) - 1],
        'after_reasons': dict(Counter(row['after_reason'] for row in rows)),
    }


def fingerprint(inputs, targets):
    return hashlib.sha256(inputs.numpy().tobytes() + targets.numpy().tobytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--smoke', action='store_true')
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    steps = 5 if args.smoke else UPDATES
    seeds = SEEDS[:1] if args.smoke else SEEDS
    train_cases = make_cases(TRAIN_DATA_SEED, 96 if args.smoke else TRAIN_CASES)
    cases = make_cases(HELDOUT_DATA_SEED, 8 if args.smoke else EVAL_CASES)
    assert not ({case.tokens for case in train_cases} & {case.tokens for case in cases})
    development = make_cases(DEVELOPMENT_DATA_SEED, EVAL_CASES)
    assert not ({case.tokens for case in development} & {case.tokens for case in cases})
    train_x, train_y = encode(train_cases)
    eval_x, eval_y = encode(cases)
    summaries, trials, training = [], [], []
    for i, seed in enumerate(seeds):
        models = {}
        for mode in MODES[i:] + MODES[:i]:
            models[mode], log = train(mode, train_x, train_y, seed, steps)
            print(json.dumps(log), flush=True)
            training.append(log)
        assert len({row['train_batch_sha256'] for row in training if row['seed'] == seed}) == 1
        assert max(model.active_macs() for model in models.values()) <= 101_000
        with torch.inference_mode():
            for model in models.values():
                for row in eval_x[:8]:
                    model(row.unsqueeze(0))
            for idx, (case, row) in enumerate(zip(cases, eval_x, strict=True)):
                offset = (idx + i) % len(MODES)
                for mode in MODES[offset:] + MODES[:offset]:
                    result = measure_case(case, row.unsqueeze(0), models[mode])
                    trials.append({'mode': mode, 'seed': seed, 'case': idx, **result})
        for mode in MODES:
            summary = summarize([row for row in trials if row['seed'] == seed and row['mode'] == mode])
            summaries.append({'mode': mode, 'seed': seed, **summary})
            print(json.dumps(summaries[-1]), flush=True)
    result = {
        'platform': platform.platform(), 'torch': torch.__version__, 'threads': torch.get_num_threads(),
        'updates': steps, 'batch': BATCH, 'seeds': list(seeds), 'steps_per_case': STEPS,
        'slow_update_period': PERIOD, 'train_sha256': fingerprint(train_x, train_y),
        'heldout_sha256': fingerprint(eval_x, eval_y), 'train_cases': len(train_cases),
        'data_seeds': {'train': TRAIN_DATA_SEED, 'development': DEVELOPMENT_DATA_SEED,
                       'heldout': HELDOUT_DATA_SEED},
        'heldout_cases': len(cases), 'train': training, 'per_seed': summaries,
        'pooled': {mode: summarize([row for row in trials if row['mode'] == mode]) for mode in MODES},
        'trials': trials,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
