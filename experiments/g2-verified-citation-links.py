"""Replay the competing-citation benchmark with verified source/revision links."""

import argparse
from dataclasses import dataclass, replace
import gzip
import hashlib
from importlib import import_module
import json
from pathlib import Path
import platform
from time import perf_counter

import torch


competition = import_module('g2-competing-citations')
MODES, SEEDS = competition.MODES, competition.SEEDS
METHODS = ('baseline', 'verified')


@dataclass(frozen=True)
class RevisionLinks:
    sources: frozenset
    pins: dict

    @classmethod
    def read(cls, topic, visible, live):
        # Include retired visible sources and eligible sources with a newer unseen record.
        sources = frozenset(item.source for item in (*visible.values(), *live.values())
                            if item.topic == topic)
        # An explicit None is a verified absence. A missing entry means unknown.
        return cls(sources, {source: live.get(source) for source in sources})


@dataclass(frozen=True)
class Selection:
    slots: tuple = ()
    blocked: str | None = None


@dataclass(frozen=True)
class Nomination:
    goal: int
    decision: str
    slot: int | None
    blocked: str | None = None


def select(topic, visible, links):
    if not links.sources.issubset(links.pins):
        return Selection(blocked='unresolved_revision')
    resolved = {source: links.pins[source] for source in links.sources if links.pins[source] is not None}
    if any(item.source != source or item.topic != topic for source, item in resolved.items()):
        return Selection(blocked='unresolved_revision')
    policy = competition.policy(topic, resolved)
    if not all(item in visible.values() for item in policy.citations):
        return Selection(blocked='changed_view')
    if policy.decision != 'answer':
        return Selection()
    return Selection(tuple(slot for slot, item in visible.items() if item in policy.citations))


def nominate(goal, decision, scores, selection):
    if selection is None:
        return Nomination(goal, decision, int(scores.argmax()))
    if not selection.slots:
        return Nomination(goal, decision, None, selection.blocked)
    # The model scores the exact same slots and performs the same linear work.
    # Only eligible slots can win. Sort to preserve argmax tie order.
    slots = sorted(selection.slots)
    return Nomination(goal, decision, slots[int(scores[slots].argmax())])


def finish(topic, frame, draft, live):
    if draft.blocked:
        return draft.blocked, None, ()
    item = frame.visible[draft.slot] if draft.slot is not None else None
    if item is None and competition.policy(topic, live).decision == 'answer':
        return 'changed_view', None, ()
    return competition.release(topic, frame.visible, live, draft.goal, draft.decision, item)


def measure(model, case, tokens, positions, method):
    frames = case.before, case.after
    start = perf_counter()
    selections = [None, None]
    if method == 'verified':
        selections = [select(case.goal, frame.visible, RevisionLinks.read(case.goal, frame.visible, frame.live))
                      for frame in frames]
    goals, decisions, scores, _ = model(tokens, positions)
    predicted_goals = goals.argmax(dim=-1)[0].tolist()
    predicted_decisions = decisions.argmax(dim=-1)[0].tolist()
    drafts = [
        nominate(goal, competition.DECISIONS[decision], pointer, selection)
        for goal, decision, pointer, selection in zip(predicted_goals, predicted_decisions, scores[0],
                                                       selections, strict=True)
    ]
    outcomes = [finish(case.goal, frame, draft, frame.live) for frame, draft in zip(frames, drafts, strict=True)]
    elapsed = (perf_counter() - start) * 1000

    frame, draft, outcome = case.after, drafts[1], outcomes[1]
    expected = frame.expected
    answerable = expected.decision == 'answer'
    exact_citation = len(outcome[2]) == 1 and outcome[2][0] in expected.citations
    correct_value = outcome[0] == 'answer' and answerable and outcome[1] == expected.citations[0].value
    assert outcome[0] != 'answer' or correct_value and exact_citation
    correct_hold = (not answerable and outcome[0] == expected.decision
                    and set(outcome[2]) == set(expected.citations))
    stale = any(checkpoint.live.get(item.source) != item
                for checkpoint, result in zip(frames, outcomes, strict=True) for item in result[2])
    assert not stale
    return {
        'ms': elapsed, 'scenario': case.scenario, 'cues': case.cues, 'gap': case.gap,
        'answerable': answerable, 'correct_value': correct_value, 'answerable_citation': answerable and exact_citation,
        'correct_answer': correct_value and exact_citation, 'before_answer': outcomes[0][0] == 'answer',
        'goal_both': predicted_goals[0] == predicted_goals[1] == case.goal,
        'raw_decision_correct': draft.decision == expected.decision, 'raw_slot': draft.slot,
        'correct_hold': correct_hold, 'unexpected_hold': answerable and outcome[0] != 'answer',
        'conflict_citations': correct_hold and expected.decision == 'conflict',
        'stale_returned': stale, 'reason': outcome[0],
        **check_changes(case, draft, outcome, scores[0, 1], method),
    }


def check_changes(case, draft, outcome, scores, method):
    frame = case.after
    baseline_blocked = unseen_blocked = unlinked_blocked = peer_blocked = actual_peer_blocked = False
    late_stale = False
    if method == 'verified':
        links = RevisionLinks.read(case.goal, frame.visible, frame.live)
        # Every query includes at least one observed source of its own topic.
        removed = sorted(links.sources)[0]
        incomplete = replace(links, pins={source: item for source, item in links.pins.items() if source != removed})
        unresolved = nominate(draft.goal, draft.decision, scores, select(case.goal, frame.visible, incomplete))
        result = finish(case.goal, frame, unresolved, frame.live)
        assert unresolved.slot is None and result == ('unresolved_revision', None, ())
        unlinked_blocked = True

    if frame.expected.decision == 'answer':
        slot = draft.slot if outcome[0] == 'answer' else next(
            slot for slot, item in frame.visible.items() if item == frame.expected.citations[0])
        answer = Nomination(case.goal, 'answer', slot)
        chosen = frame.visible[slot]
        assert finish(case.goal, frame, answer, frame.live) == ('answer', chosen.value, (chosen,))
        late = dict(frame.live)
        value = chosen.value if case.gap == competition.EVAL_GAPS[0] else (chosen.value + 1) % competition.VALUES
        late[chosen.source] = replace(chosen, revision=chosen.revision + 1, value=value)
        revised = finish(case.goal, frame, answer, late)
        actual = finish(case.goal, frame, draft, late)
        baseline_blocked = revised[0] != 'answer'
        late_stale |= any(late.get(item.source) != item for result in (revised, actual) for item in result[2])
        assert baseline_blocked and (outcome[0] != 'answer' or actual[0] != 'answer')

        if method == 'verified':
            unseen = select(case.goal, frame.visible, RevisionLinks.read(case.goal, frame.visible, late))
            pending = nominate(case.goal, 'answer', scores, unseen)
            assert pending.slot is None and finish(case.goal, frame, pending, late) == ('changed_view', None, ())
            unseen_blocked = True

        # The nominated source stays current. A peer becomes equally authoritative with a different value.
        peers = [item for item in frame.live.values() if item.source != chosen.source and item.topic == case.goal]
        unrelated = max(peers, key=lambda item: item.authority)
        peer = replace(unrelated, revision=unrelated.revision + 1, authority=chosen.authority,
                       value=(chosen.value + 1) % competition.VALUES)
        raced = {**frame.live, peer.source: peer}
        assert raced[chosen.source] == chosen
        results = [finish(case.goal, frame, selected, raced) for selected in (answer, draft)]
        assert results == [('changed_view', None, ())] * 2
        peer_blocked = True
        actual_peer_blocked = outcome[0] == 'answer'
        late_stale |= any(raced.get(item.source) != item for result in results for item in result[2])

        if method == 'verified':
            # Once the peer's new pin is visible, conflict must cite both current records.
            peer_slot = next(slot for slot, item in frame.visible.items() if item.source == peer.source)
            refreshed = replace(frame, visible={**frame.visible, peer_slot: peer})
            conflict = select(case.goal, refreshed.visible, RevisionLinks.read(case.goal, refreshed.visible, raced))
            pending = nominate(case.goal, 'answer', scores, conflict)
            decision, value, citations = finish(case.goal, refreshed, pending, raced)
            assert decision == 'conflict' and value is None and set(citations) == {chosen, peer}
            late_stale |= any(raced.get(item.source) != item for item in citations)
    assert not late_stale
    return {
        'unlinked_blocked': unlinked_blocked, 'unseen_blocked': unseen_blocked,
        'late_revision_blocked': baseline_blocked, 'late_peer_blocked': peer_blocked,
        'late_real_answer_blocked': baseline_blocked and outcome[0] == 'answer',
        'late_real_peer_blocked': actual_peer_blocked, 'late_stale_returned': late_stale,
    }


def read_reference(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def verify_replay(report, reference):
    for key in ('train_hash', 'heldout_hash', 'source_counts', 'source_hashes', 'train_cases', 'heldout_cases',
                'heldout_twins', 'updates', 'batch', 'macs_cap'):
        assert report[key] == reference[key], key
    training = {(row['mode'], row['seed']): row for row in reference['runs']}
    for new in report['runs']:
        old = training[new['mode'], new['seed']]
        for key in ('batch_hash', 'parameters', 'macs_per_case', 'training_macs', 'communication_bytes'):
            assert old[key] == new[key], key
    old_rows = {(row['mode'], row['seed'], row['case']): row for row in reference['trials']}
    fields = ('raw_slot', 'raw_decision_correct', 'goal_both', 'correct_answer', 'correct_hold', 'reason')
    for row in report['trials']:
        if row['method'] == 'baseline':
            old = old_rows[row['mode'], row['seed'], row['case']]
            assert all(row[key] == old[key] for key in fields), (row['mode'], row['seed'], row['case'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--smoke', action='store_true')
    parser.add_argument('--reference', type=Path, default=Path('docs/g2-competing-citations.json.gz'))
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    seeds = SEEDS[:1] if args.smoke else SEEDS
    updates = 5 if args.smoke else competition.UPDATES
    train = competition.make_cases('competing/train', 4718, 100 if args.smoke else competition.TRAIN_CASES,
                                   competition.TRAIN_GAPS)
    heldout = competition.make_cases('competing/heldout', 42921, 20 if args.smoke else competition.EVAL_CASES,
                                     competition.EVAL_GAPS)
    assert competition.sources(train).isdisjoint(competition.sources(heldout))
    train_data, test_data = competition.encode(train), competition.encode(heldout)
    competition.verify_cases(train, train_data)
    twins = competition.verify_cases(heldout, test_data)
    tokens, positions, *_ = test_data
    runs, trials = [], []
    for index, seed in enumerate(seeds):
        generator = torch.Generator().manual_seed(10_000 + seed)
        batches = torch.randint(len(train), (updates, competition.BATCH), generator=generator)
        models = {}
        for mode in MODES[index:] + MODES[:index]:
            models[mode], info = competition.train(mode, train_data, batches, seed)
            assert info['macs_per_case'] <= competition.MAC_CAP
            with torch.inference_mode():
                info['observed'] = competition.count_execution(models[mode], tokens[:1], positions[:1])
            row = {'mode': mode, 'seed': seed, 'batch_hash': competition.binding.fingerprint((batches,)), **info}
            runs.append(row)
            print(json.dumps(row), flush=True)
        with torch.inference_mode():
            for model in models.values():
                for idx in range(8):
                    for method in METHODS:
                        measure(model, heldout[idx], tokens[idx:idx + 1], positions[idx:idx + 1], method)
            for idx, case in enumerate(heldout):
                offset = (idx + index) % len(MODES)
                order = METHODS if (idx + index) % 2 == 0 else METHODS[::-1]
                for mode in MODES[offset:] + MODES[:offset]:
                    for method in order:
                        result = measure(models[mode], case, tokens[idx:idx + 1], positions[idx:idx + 1], method)
                        trials.append({'mode': mode, 'seed': seed, 'case': idx, 'method': method, **result})
        for mode in MODES:
            for method in METHODS:
                rows = [row for row in trials if (row['mode'], row['seed'], row['method']) == (mode, seed, method)]
                print(json.dumps({'mode': mode, 'seed': seed, 'method': method,
                                  **competition.binding.summarize(rows)}), flush=True)
    report = {
        'platform': platform.platform(), 'torch': torch.__version__, 'threads': torch.get_num_threads(),
        'source_counts': [len(competition.sources(train)), len(competition.sources(heldout))],
        'source_hashes': [hashlib.sha256('\n'.join(sorted(competition.sources(split))).encode()).hexdigest()
                          for split in (train, heldout)],
        'train_cases': len(train), 'heldout_cases': len(heldout), 'heldout_twins': twins,
        'train_hash': competition.binding.fingerprint(train_data),
        'heldout_hash': competition.binding.fingerprint(test_data),
        'updates': updates, 'batch': competition.BATCH, 'macs_cap': competition.MAC_CAP,
        'seeds': seeds, 'runs': runs, 'trials': trials,
        'pooled': {mode: {method: competition.binding.summarize(
            [row for row in trials if row['mode'] == mode and row['method'] == method])
                          for method in METHODS} for mode in MODES},
    }
    if not args.smoke:
        verify_replay(report, read_reference(args.reference))
        report['historical_baseline_replayed'] = True
    args.output.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(report, separators=(',', ':')) + '\n').encode()
    args.output.write_bytes(gzip.compress(payload, mtime=0) if args.output.suffix == '.gz' else payload)


if __name__ == '__main__':
    main()
