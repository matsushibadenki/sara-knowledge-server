"""Release uniquely verified structured evidence without model inference."""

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


verified = import_module('g2-verified-citation-links')
competition = verified.competition
MODES, SEEDS = competition.MODES, competition.SEEDS
METHODS = ('model', 'hybrid')


@dataclass(frozen=True)
class Plan:
    route: str
    selection: verified.Selection
    pin: competition.Evidence | None = None
    slot: int | None = None


def prepare(topic, frame, links):
    selection = verified.select(topic, frame.visible, links)
    if not selection.slots:
        return Plan('hold', selection)
    pins = {frame.visible[slot] for slot in selection.slots}
    if any(pin.value is None for pin in pins):
        return Plan('hold', verified.Selection(blocked='unresolved_revision'))
    if len(pins) != 1:
        return Plan('model', selection)
    return Plan('direct', selection, pins.pop(), min(selection.slots))


def complete(topic, frame, plan, draft, live, latest_links):
    # An unverified preparation cannot be promoted during response assembly.
    if plan.selection.blocked:
        return plan.selection.blocked, None, ()
    current = prepare(topic, frame, latest_links)
    if current.selection.blocked:
        return current.selection.blocked, None, ()
    if current.route == 'hold':
        empty = verified.Nomination(topic, 'answer', None)
        return verified.finish(topic, frame, empty, live)
    if plan.route == 'hold':
        return 'changed_view', None, ()
    if plan.route == 'direct':
        if current.route != 'direct' or current.pin != plan.pin:
            return 'changed_view', None, ()
        authority = competition.policy(topic, live)
        if authority.decision != 'answer' or authority.citations != (plan.pin,):
            return 'changed_view', None, ()
        return 'answer', plan.pin.value, (plan.pin,)
    if draft is None or draft.slot not in current.selection.slots:
        return 'changed_view', None, ()
    return verified.finish(topic, frame, draft, live)


class Predictor:
    def __init__(self, model, tokens, positions):
        self.model, self.tokens, self.positions = model, tokens, positions
        self.calls = 0

    def __call__(self, selection):
        self.calls += 1
        goal, decision, scores, _ = self.model(self.tokens, self.positions)
        topic = int(goal[0, -1].argmax())
        action = competition.DECISIONS[int(decision[0, -1].argmax())]
        return verified.nominate(topic, action, scores[0, -1], selection)


def read_links(topic, frame, live):
    return verified.RevisionLinks.read(topic, frame.visible, live)


def answer(topic, frame, predict, method, read_latest=None, initial_links=None):
    links = read_links(topic, frame, frame.live) if initial_links is None else initial_links
    if method == 'model':
        selection = verified.select(topic, frame.visible, links)
        draft = predict(selection)
        live = frame.live if read_latest is None else read_latest()[0]
        return 'model', verified.finish(topic, frame, draft, live)
    plan = prepare(topic, frame, links)
    draft = predict(plan.selection) if plan.route == 'model' else None
    live, current = (frame.live, read_links(topic, frame, frame.live)) if read_latest is None else read_latest()
    return plan.route, complete(topic, frame, plan, draft, live, current)


def never_predict(_):
    raise AssertionError('A model was called on a direct or blocked request')


def safety(case):
    topic, frame = case.goal, case.after
    links = read_links(topic, frame, frame.live)
    plan = prepare(topic, frame, links)
    source = sorted(links.sources)[0]
    incomplete = replace(links, pins={key: item for key, item in links.pins.items() if key != source})
    route, result = answer(topic, frame, never_predict, 'hybrid', initial_links=incomplete)
    assert route == 'hold' and result == ('unresolved_revision', None, ())
    assert complete(topic, frame, plan, None, frame.live, incomplete) == ('unresolved_revision', None, ())
    key_pin = next(iter(frame.expected.citations), None)
    if key_pin is None:
        return {'unknown_before_blocked': True, 'unknown_at_release_blocked': True,
                'unseen_blocked': False, 'late_pinned_blocked': False, 'late_peer_blocked': False,
                'late_agreement_blocked': False, 'late_fallback_blocked': False, 'late_stale_returned': False}

    # Corrections may keep the number while replacing the cited revision.
    value = key_pin.value if case.gap == competition.EVAL_GAPS[0] else (key_pin.value + 1) % competition.VALUES
    newer = replace(key_pin, revision=key_pin.revision + 1, value=value)
    revised = {**frame.live, key_pin.source: newer}
    revised_links = read_links(topic, frame, revised)
    unseen = prepare(topic, frame, revised_links)
    assert unseen.route == 'hold' and unseen.selection.blocked == 'changed_view'
    assert complete(topic, frame, unseen, None, revised, revised_links) == ('changed_view', None, ())
    changed = late_peer = late_agreement = late_fallback = False
    if plan.route == 'direct':
        assert plan.pin == key_pin
        # Duplicate visibility of the same source/revision still identifies one pin.
        duplicate = replace(frame, visible={**frame.visible, max(frame.visible) + 1: key_pin})
        assert prepare(topic, duplicate, links).pin == key_pin

        def recheck(live, view=frame):
            return live, read_links(topic, view, live)

        route, result = answer(topic, frame, never_predict, 'hybrid', lambda: recheck(revised))
        assert route == 'direct' and result == ('changed_view', None, ())
        changed = True

        peer = max((item for item in frame.live.values()
                    if item.source != key_pin.source and item.topic == topic), key=lambda item: item.authority)
        new_peer = replace(peer, revision=peer.revision + 1, authority=key_pin.authority,
                           value=(key_pin.value + 1) % competition.VALUES)
        conflict_live = {**frame.live, peer.source: new_peer}
        assert conflict_live[key_pin.source] == key_pin
        route, result = answer(topic, frame, never_predict, 'hybrid', lambda: recheck(conflict_live))
        assert route == 'direct' and result == ('changed_view', None, ())
        late_peer = True

        peer_slot = next(slot for slot, item in frame.visible.items() if item.source == peer.source)
        refreshed = replace(frame, visible={**frame.visible, peer_slot: new_peer}, live=conflict_live)
        route, conflict = answer(topic, refreshed, never_predict, 'hybrid')
        assert route == 'hold' and conflict[0] == 'conflict' and conflict[1] is None
        assert set(conflict[2]) == {key_pin, new_peer}
        assert all(conflict_live.get(item.source) == item for item in conflict[2])

        other_pin = replace(new_peer, value=key_pin.value)
        together = {**frame.live, peer.source: other_pin}
        # Here the competing revision was visible all along, so only uniqueness changes.
        same_value = replace(frame, visible={**frame.visible, max(frame.visible) + 1: other_pin})
        assert prepare(topic, same_value, read_links(topic, same_value, together)).route == 'model'
        route, result = answer(topic, same_value, never_predict, 'hybrid', lambda: recheck(together, same_value))
        assert route == 'direct' and result == ('changed_view', None, ())
        cached_plan = prepare(topic, same_value, links)
        assert complete(topic, same_value, cached_plan, None, together, links) == ('changed_view', None, ())
        late_agreement = True

        # A stale selection-time mapping must not bypass the live release check.
        assert complete(topic, frame, plan, None, revised, links) == ('changed_view', None, ())
    elif plan.route == 'model':
        slot = next(slot for slot in plan.selection.slots if frame.visible[slot] == key_pin)
        draft = verified.Nomination(topic, 'answer', slot)
        route, result = answer(topic, frame, lambda _: draft, 'hybrid', lambda: (revised, revised_links))
        assert route == 'model' and result == ('changed_view', None, ())
        late_fallback = True
    return {
        'unknown_before_blocked': True, 'unknown_at_release_blocked': True,
        'unseen_blocked': True, 'late_pinned_blocked': changed, 'late_peer_blocked': late_peer,
        'late_agreement_blocked': late_agreement, 'late_fallback_blocked': late_fallback,
        'late_stale_returned': False,
    }


def measure(model, case, tokens, positions, method):
    expected = case.after.expected
    predictor = Predictor(model, tokens, positions)
    started = perf_counter()
    route, outcome = answer(case.goal, case.after, predictor, method)
    elapsed = (perf_counter() - started) * 1000
    decision, value, citations = outcome
    answerable = expected.decision == 'answer'
    correct_value = decision == 'answer' and answerable and value == expected.citations[0].value
    correct_citation = decision == 'answer' and len(citations) == 1 and citations[0] in expected.citations
    correct_hold = (not answerable and decision == expected.decision and set(citations) == set(expected.citations))
    stale = any(case.after.live.get(item.source) != item for item in citations)
    assert not stale and (decision != 'answer' or correct_value and correct_citation)
    assert predictor.calls == int(route == 'model')
    return {
        'ms': elapsed, 'model_calls': predictor.calls, 'route': route, 'reason': decision,
        'scenario': case.scenario, 'cues': case.cues, 'gap': case.gap, 'answerable': answerable,
        'unique_case': answerable and len(expected.citations) == 1,
        'correct_value': correct_value, 'correct_citation': correct_citation,
        'correct_answer': correct_value and correct_citation, 'correct_hold': correct_hold,
        'conflict_citations': correct_hold and expected.decision == 'conflict',
        'unexpected_hold': answerable and decision != 'answer', 'stale_returned': stale,
    }


def summarize(rows):
    return {**competition.binding.summarize(rows), 'model_calls': sum(row['model_calls'] for row in rows),
            'answerable_model_calls': sum(row['model_calls'] for row in rows if row['answerable'])}


def verify_replay(report, reference):
    for key in ('train_hash', 'heldout_hash', 'source_counts', 'source_hashes', 'train_cases', 'heldout_cases',
                'heldout_twins', 'updates', 'batch', 'macs_cap'):
        assert report[key] == reference[key], key
    old_runs = {(row['mode'], row['seed']): row for row in reference['runs']}
    for row in report['runs']:
        old = old_runs[row['mode'], row['seed']]
        assert all(row[key] == old[key] for key in ('batch_hash', 'training_macs', 'macs_per_case', 'parameters'))
    old_rows = {(row['mode'], row['seed'], row['case']): row
                for row in reference['trials'] if row['method'] == 'verified'}
    fields = ('correct_answer', 'correct_hold', 'reason', 'conflict_citations')
    for row in report['trials']:
        if row['method'] == 'model':
            old = old_rows[row['mode'], row['seed'], row['case']]
            assert all(row[key] == old[key] for key in fields), (row['mode'], row['seed'], row['case'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--smoke', action='store_true')
    parser.add_argument('--reference', type=Path, default=Path('docs/g2-verified-citation-links.json.gz'))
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
    safety_rows = [dict(case=idx, **safety(case)) for idx, case in enumerate(heldout)]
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
        rows = []
        with torch.inference_mode():
            for model in models.values():
                for idx in range(8):
                    for method in METHODS:
                        measure(model, heldout[idx], tokens[idx:idx + 1], positions[idx:idx + 1], method)
            for idx, case in enumerate(heldout):
                offset = (idx + index) % len(MODES)
                order = METHODS if (idx + index) % 2 == 0 else METHODS[::-1]
                for mode in MODES[offset:] + MODES[:offset]:
                    pair = {}
                    for method in order:
                        result = measure(models[mode], case, tokens[idx:idx + 1], positions[idx:idx + 1], method)
                        pair[method] = result
                        rows.append({'mode': mode, 'seed': seed, 'case': idx, 'method': method, **result})
                    assert not pair['model']['correct_answer'] or pair['hybrid']['correct_answer']
                    if pair['hybrid']['route'] == 'model':
                        assert all(pair['model'][key] == pair['hybrid'][key]
                                   for key in ('reason', 'correct_answer', 'correct_citation'))
        trials.extend(rows)
        for mode in MODES:
            for method in METHODS:
                selected = [row for row in rows if (row['mode'], row['method']) == (mode, method)]
                print(json.dumps({'mode': mode, 'seed': seed, 'method': method, **summarize(selected)}), flush=True)
    report = {
        'platform': platform.platform(), 'torch': torch.__version__, 'threads': torch.get_num_threads(),
        'source_counts': [len(competition.sources(train)), len(competition.sources(heldout))],
        'source_hashes': [hashlib.sha256('\n'.join(sorted(competition.sources(split))).encode()).hexdigest()
                          for split in (train, heldout)],
        'train_cases': len(train), 'heldout_cases': len(heldout), 'heldout_twins': twins,
        'train_hash': competition.binding.fingerprint(train_data),
        'heldout_hash': competition.binding.fingerprint(test_data),
        'updates': updates, 'batch': competition.BATCH, 'macs_cap': competition.MAC_CAP,
        'seeds': seeds, 'runs': runs, 'trials': trials, 'safety': safety_rows,
        'pooled': {mode: {method: summarize([row for row in trials if row['mode'] == mode and row['method'] == method])
                          for method in METHODS} for mode in MODES},
    }
    if not args.smoke:
        verify_replay(report, verified.read_reference(args.reference))
        report['historical_model_replayed'] = True
    args.output.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(report, separators=(',', ':')) + '\n').encode()
    args.output.write_bytes(gzip.compress(payload, mtime=0) if args.output.suffix == '.gz' else payload)


if __name__ == '__main__':
    main()
