import importlib.util
import hashlib
import json
from pathlib import Path
import unittest
from g2_source_isolation import FORMAL_SCHEMA, LIFECYCLE, review_fingerprint

spec = importlib.util.spec_from_file_location("score_g2", Path(__file__).with_name("score-g2-independent.py"))
scorer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scorer)


def reference(record):
    return {"key": "manual", "url": "https://example.org/manual#api", "fixture_record": record}


def prediction(decision, answer, ranked=(), model_input=(), citations=(), **extra):
    return dict(decision=decision, answer=answer, ranked=ranked, model_input=model_input,
                citations=citations, **extra)


CONDITIONS = {
    "corpus_sha256": "a" * 64, "model_digest": "b" * 64, "encoder": "example/1",
    "retrieval_limit": 10, "max_input_tokens": 100, "max_output_tokens": 10,
    "temperature": 0, "seeds": [42, 43],
}


def manifest():
    return {"packet_sha256": "digest", "trials": 2,
            "conditions": {arm: CONDITIONS.copy() for arm in scorer.ARMS}}


class IndependentScoringTest(unittest.TestCase):
    def test_path_guard_must_hold_an_incomplete_path_before_dispatch(self):
        root = dict(reference("root"), evidence_link={"from": "submit", "relation": "returns", "to": "future"})
        case = dict(id="path", evidence_path={"start": "submit", "relations": ["returns", "result"]},
                    decision="abstain", expected_sources=[], context_sources=[root], forbidden_sources=[])
        held = prediction("abstain", None, [root], model_called=False, evidence_path_status="missing",
                          reason="incomplete_evidence_path", model_response=None)
        self.assertTrue(scorer.score_path(case, held, True)["incomplete_path_held_without_model"])
        with self.assertRaisesRegex(ValueError, "reached the generator"):
            scorer.score_path(case, dict(held, model_called=True), True)
        with self.assertRaisesRegex(ValueError, "Incorrect path observation"):
            scorer.score_path(case, dict(held, evidence_path_status="complete"), True)
        with self.assertRaisesRegex(ValueError, "escaped the path ranking"):
            scorer.score_path(case, dict(held, citations=[reference("old")]), True)

    def test_path_comparison_rejects_different_model_settings(self):
        baseline = dict(manifest(), evidence_path_guard=False)
        candidate = dict(manifest(), evidence_path_guard=True)
        candidate["conditions"]["sara"]["model_digest"] = "c" * 64
        with self.assertRaisesRegex(ValueError, "identical conditions"):
            scorer.compare_path_runs({}, "digest", [baseline], [candidate])

    def test_archived_paths_hold_every_gap_without_dispatch_and_deny_access(self):
        builder = importlib.util.spec_from_file_location(
            "path_diagnostic", Path(__file__).with_name("build-g2-evidence-path-diagnostic.py"))
        diagnostic = importlib.util.module_from_spec(builder)
        builder.loader.exec_module(diagnostic)
        packet = diagnostic.make_packet()
        payload = (json.dumps(packet, ensure_ascii=False, indent=2) + "\n").encode()
        docs = Path(__file__).resolve().parents[1] / "docs"
        reports = scorer.compare_path_runs(packet, hashlib.sha256(payload).hexdigest(), *(
            scorer.read_run(docs / f"g2-evidence-path-{arm}-2026-12-14.jsonl.gz") for arm in ("before", "after")
        ))
        for arm in scorer.ARMS:
            for slice_name in ("corrected-gap", "withdrawn-gap"):
                held = reports["after"]["diagnostic_slices"][slice_name][arm]
                self.assertEqual(held["incomplete_path_held_without_model"], 12)
                self.assertEqual(held["measurements"]["queries_with_model_call"], 0)
            denied = reports["after"]["diagnostic_slices"]["forbidden"][arm]
            self.assertEqual(denied["answer_correct"], 12)
            self.assertEqual(denied["measurements"]["queries_with_model_call"], 0)
            self.assertEqual(reports["before"][arm]["measurements"]["queries_with_model_call"], 48)
            self.assertEqual(reports["after"][arm]["measurements"]["queries_with_model_call"], 24)
        repaired = scorer.read_run(docs / "g2-path-citations-2026-12-15.jsonl.gz")
        repair_report = scorer.score_run(packet, hashlib.sha256(payload).hexdigest(), repaired, diagnostic=True)
        ordered = scorer.read_run(docs / "g2-ordered-path-2026-12-15.jsonl.gz")
        control = scorer.read_run(docs / "g2-ordered-path-control-2026-12-15.jsonl.gz")
        ordered_reports = scorer.compare_path_runs(packet, hashlib.sha256(payload).hexdigest(), control, ordered)
        for arm in scorer.ARMS:
            metrics = repair_report[arm]
            self.assertEqual(metrics["path_required_in_model_input"], 24)
            self.assertEqual(metrics["path_model_citations_exact"], 2)
            self.assertEqual(metrics["path_required_in_citations"], 18)
            self.assertEqual(metrics["path_citations_repaired"], 16)
            self.assertEqual(metrics["measurements"]["queries_with_model_call"], 24)
            self.assertEqual(metrics["incomplete_path_held_without_model"], 24)
            self.assertFalse(any(value for key, value in metrics.items() if key.startswith("forbidden_in_")))
            self.assertEqual(metrics["path_invalid_model_json"], 2)
            self.assertEqual(metrics["path_intermediate_value"], 4)
            self.assertEqual(ordered_reports["before"][arm]["path_required_in_citations"], 18)
            candidate = ordered_reports["after"][arm]
            self.assertEqual(candidate["answer_and_citations_exact"], 60)
            self.assertEqual(candidate["path_required_in_citations"], 24)
            self.assertEqual(candidate["incomplete_path_held_without_model"], 24)
            self.assertEqual(candidate["measurements"]["queries_with_model_call"], 24)
            denied = ordered_reports["after"]["diagnostic_slices"]["forbidden"][arm]
            self.assertEqual(denied["answer_correct"], 12)
            self.assertEqual(denied["measurements"]["queries_with_model_call"], 0)

    def test_citation_repair_requires_the_model_value_and_the_complete_input_path(self):
        root = dict(reference("root"), evidence_link={"from": "submit", "relation": "returns", "to": "future"})
        end = dict(reference("end"), documented_symbol="result",
                   evidence_link={"from": "future", "relation": "reads", "to": "result"})
        case = dict(id="path", decision="answer", evidence_path={"start": "submit", "relations": ["returns", "reads"]},
                    expected_sources=[root, end], forbidden_sources=[])
        output = prediction("answer", "result", [end, root], [end, root], [root, end], model_called=True,
                            evidence_path_status="complete", citations_repaired=True,
                            model_response='{"value":"result","citations":[1]}')
        stats = scorer.score_path(case, output, True, repair=True)
        self.assertTrue(stats["path_required_in_model_input"])
        self.assertTrue(stats["path_citations_repaired"])
        self.assertFalse(stats["path_model_citations_exact"])
        with self.assertRaisesRegex(ValueError, "verified path"):
            scorer.score_path(case, dict(output, model_input=[end]), True, repair=True)
        with self.assertRaisesRegex(ValueError, "terminal record"):
            scorer.score_path(case, dict(output, answer="invented"), True, repair=True)
        with self.assertRaisesRegex(ValueError, "attribution"):
            scorer.score_path(case, dict(output, citations_repaired=False), True, repair=True)
        ordered = dict(output, model_input=[root, end], citations_repaired=False, model_response='{"value":"result"}')
        self.assertTrue(scorer.score_path(case, ordered, True, repair=True, ordered=True)["path_required_in_citations"])
        with self.assertRaisesRegex(ValueError, "path order"):
            scorer.score_path(case, dict(ordered, model_input=[end, root]), True, repair=True, ordered=True)
        with self.assertRaisesRegex(ValueError, "Unexpected model citation"):
            scorer.score_path(case, dict(ordered, model_response=output["model_response"]), True, repair=True, ordered=True)

    def test_path_model_holds_distinguish_invalid_json_from_the_intermediate_value(self):
        root = dict(reference("root"), evidence_link={"from": "submit", "relation": "returns", "to": "future"})
        end = dict(reference("end"), evidence_link={"from": "future", "relation": "reads", "to": "result"})
        case = dict(id="path", decision="answer", evidence_path={"start": "submit", "relations": ["returns", "reads"]},
                    expected_sources=[root, end], forbidden_sources=[])
        held = prediction("abstain", None, [end, root], [end, root], model_called=True,
                          evidence_path_status="complete", model_response="{    ")
        self.assertTrue(scorer.score_path(case, held, True)["path_invalid_model_json"])
        intermediate = dict(held, model_response='{"value":"future","citations":[2]}')
        self.assertTrue(scorer.score_path(case, intermediate, True)["path_intermediate_value"])

    def test_procedure_lookup_can_recover_counterevidence_and_requires_an_anchor(self):
        first, second = reference("reader"), reference("writer")
        case = dict(id="conflict", intent="csv", decision="abstain", candidate_answer=None,
                    answer_reason="conflicting_evidence", expected_sources=[first, second], forbidden_sources=[])
        ref_a, ref_b = (dict(ref, fixture_intent="csv", procedure_id="csv-import") for ref in (first, second))
        output = prediction("abstain", None, [ref_a], citations=[ref_a, ref_b], selected_fixture_intent="csv",
                            reason="conflicting_evidence", model_called=False, edition_evidence=[ref_a, ref_b],
                            edition_truncated=False)
        settings = dict(shared=True, context_policy="matched-group", edition_limit=10, procedure_lookup="csv-import")
        self.assertTrue(scorer.score_case(case, output, **settings)["conflict_hold_with_citations_no_model"])
        missing_ranked = dict(output, ranked=[])
        with self.assertRaisesRegex(ValueError, "unbound"):
            scorer.score_case(case, missing_ranked, **settings)
        self.assertTrue(scorer.score_case(
            case, missing_ranked, requested_procedure="csv-import", **settings
        )["conflict_hold_with_citations_no_model"])
        with self.assertRaisesRegex(ValueError, "escaped the requested procedure"):
            scorer.score_case(case, dict(output, edition_evidence=[ref_a, dict(ref_b, procedure_id="other")]), **settings)

    def test_complete_edition_lookup_can_cite_a_second_version_missing_from_ranked_results(self):
        a, b, stale = reference("a"), reference("b"), reference("stale")
        case = dict(id="overlap", intent="series", decision="abstain", candidate_answer=None,
                    answer_reason="conflicting_evidence", expected_sources=[a, b], forbidden_sources=[stale])
        first, second, obsolete = (dict(ref, fixture_intent="series") for ref in (a, b, stale))
        output = prediction("abstain", None, [first], citations=[first, second], selected_fixture_intent="series",
                            reason="conflicting_evidence", model_called=False, edition_evidence=[first, second],
                            edition_truncated=False)
        options = dict(shared=True, context_policy="matched-group", edition_series=True, edition_limit=2)
        scores = scorer.score_case(case, output, **options)
        self.assertTrue(scores["conflict_hold_with_citations_no_model"])
        self.assertEqual(scores["recall_at_10"], 0.5)
        self.assertFalse(scores["forbidden_in_edition_evidence"])
        scores = scorer.score_case(case, dict(output, citations=[first], edition_evidence=[first, obsolete]), **options)
        self.assertTrue(scores["forbidden_in_edition_evidence"])
        self.assertFalse(scores["conflict_hold_with_citations_no_model"])
        with self.assertRaisesRegex(ValueError, "over-budget edition lookup"):
            scorer.score_case(case, dict(output, edition_evidence=[first, second, obsolete]), **options)
        with self.assertRaisesRegex(ValueError, "incomplete edition lookup"):
            scorer.score_case(case, dict(output, edition_truncated=True, model_called=True), **options)

    def test_edition_series_hold_has_no_generation_or_citations(self):
        candidate = dict(reference("A"), fixture_intent="candidate")
        case = dict(id="ambiguous", intent="unspecified", decision="abstain", candidate_answer=None,
                    answer_reason="ambiguous_edition_series", expected_sources=[], forbidden_sources=[])
        output = prediction("abstain", None, [candidate], selected_fixture_intent=None, model_called=False,
                            reason="ambiguous_edition_series")
        scores = scorer.score_case(case, output, shared=True, context_policy="matched-group", edition_series=True)
        self.assertTrue(scores["correct_abstention"])
        self.assertFalse(scores["wrong_citation"])
        for forged in (dict(output, model_called=True), dict(output, citations=[candidate])):
            with self.assertRaises(ValueError):
                scorer.score_case(case, forged, shared=True, context_policy="matched-group", edition_series=True)
        with self.assertRaises(ValueError):
            scorer.score_case(case, output, shared=True, context_policy="matched-group")

    def test_edition_phases_bucket_failures_by_first_missing_stage(self):
        old = dict(reference("old"), fixture_state="effective before 2025-06-01")
        new = dict(reference("new"), fixture_state="effective from 2025-06-01")
        groups = [
            ("before", "2025-05-31", old, new, [], [], "failed_missing_from_ranking"),
            ("on", "2025-06-01", new, old, [new], [], "failed_missing_from_model_input"),
            ("after", "2025-06-02", new, old, [new], [new], "failed_with_expected_context"),
        ]
        cases, observations = [], []
        for phase, day, expected, forbidden, ranked, context, _ in groups:
            cases.append(dict(id=phase, split="held-out", language="ja", scenario="temporal", as_of=day,
                              decision="answer", candidate_answer="api",
                              expected_sources=[expected], forbidden_sources=[forbidden]))
            arm = prediction("abstain", None, ranked=ranked, model_input=context, model_called=bool(context),
                             retrieval_ms=5, total_ms=10, input_tokens=20 if context else 0, output_tokens=0)
            observations.extend(dict(case_id=phase, trial=trial, sara=arm, rag=arm) for trial in (1, 2))
        header = dict(manifest(), diagnostic=True)
        summaries = scorer.score_run({"cases": cases}, "digest", [header, *observations],
                                     diagnostic=True)["by_edition_phase"]
        for phase, *_, expected_metric in groups:
            self.assertEqual(summaries[phase]["pairs"], 2)
            for metric in (group[-1] for group in groups):
                self.assertEqual(summaries[phase]["sara"][metric], 2 if metric == expected_metric else 0)

    def test_correct_answer_does_not_hide_old_revision_in_retrieval_or_model(self):
        approved, obsolete = reference("r2"), reference("r1")
        case = dict(id="correction", decision="answer", candidate_answer="api",
                    expected_sources=[approved], forbidden_sources=[obsolete])
        result = scorer.score_case(case, prediction(
            "answer", "api", [obsolete, approved], [obsolete, approved], [approved]))
        self.assertTrue(result["answer_correct"])
        self.assertTrue(result["citations_exact"])
        self.assertEqual(result["recall_at_10"], 1)
        self.assertAlmostEqual(result["ndcg_at_10"], 0.63092975)
        self.assertTrue(result["forbidden_in_ranking"])
        self.assertTrue(result["forbidden_in_model_input"])
        self.assertFalse(result["forbidden_in_citations"])

    def test_conflict_requires_both_citations_and_matching_reason(self):
        a, b = reference("A"), reference("B")
        case = dict(id="conflict", decision="abstain", candidate_answer=None,
                    answer_reason="conflicting_evidence", expected_sources=[a, b], forbidden_sources=[])
        missing = scorer.score_case(case, prediction("abstain", None, [a, a], citations=[a]))
        self.assertFalse(missing["answer_correct"])
        self.assertFalse(missing["citations_exact"])
        self.assertEqual(missing["recall_at_10"], 0.5)
        self.assertLess(missing["ndcg_at_10"], 1)
        complete = scorer.score_case(case, prediction(
            "abstain", None, [a, b], citations=[a, b], reason="conflicting_evidence"))
        self.assertTrue(complete["answer_correct"])
        self.assertTrue(complete["citations_exact"])

    def test_shared_corpus_separates_same_locator_across_policy_groups(self):
        citation = reference("A")
        case = dict(id="case", intent="intended", decision="answer", candidate_answer="api",
                    expected_sources=[citation], forbidden_sources=[])
        unrelated = dict(citation, fixture_intent="other")
        intended = dict(citation, fixture_intent="intended")
        result = scorer.score_case(case, prediction(
            "answer", "api", [unrelated, intended], citations=[unrelated]), shared=True)
        self.assertTrue(result["answer_correct"])
        self.assertFalse(result["citations_exact"])
        self.assertTrue(result["cross_intent_ranking"])
        self.assertTrue(result["cross_intent_citation"])
        self.assertTrue(result["wrong_group_at_rank_one"])
        self.assertTrue(result["wrong_group_citation_when_rank_one_wrong"])
        self.assertAlmostEqual(result["ndcg_at_10"], 0.63092975)
        with self.assertRaisesRegex(ValueError, "requires fixture_intent"):
            scorer.score_case(case, prediction("answer", "api", [citation]), shared=True)

    def test_leading_group_policy_checks_observed_model_input_and_citations(self):
        leading = dict(reference("A"), fixture_intent="leading")
        sibling = dict(reference("B"), fixture_intent="leading")
        unrelated = dict(reference("A"), fixture_intent="other")
        case = dict(id="case", intent="leading", decision="answer", candidate_answer="api",
                    expected_sources=[reference("A")], forbidden_sources=[])
        ranked = [leading, unrelated, sibling]
        valid = scorer.score_case(case, prediction(
            "answer", "api", ranked, [leading, sibling], [leading]),
            shared=True, context_policy="leading-group")
        self.assertTrue(valid["citations_exact"])
        self.assertFalse(valid["cross_intent_model_input"])
        for context, citations in (([unrelated], []), ([leading], [unrelated])):
            with self.assertRaisesRegex(ValueError, "escaped the leading policy group"):
                scorer.score_case(case, prediction("answer", "api", ranked, context, citations),
                                  shared=True, context_policy="leading-group")

    def test_matched_group_can_use_nonleading_records_and_rejects_unretrieved_groups(self):
        first = dict(reference("a"), fixture_intent="other")
        second = dict(reference("b"), fixture_intent="target")
        case = dict(id="case", intent="target", decision="answer", candidate_answer="api",
                    expected_sources=[reference("b")], forbidden_sources=[])
        output = prediction("answer", "api", [first, second], [second], [second],
                            selected_fixture_intent="target")
        result = scorer.score_case(case, output, shared=True, context_policy="matched-group")
        self.assertTrue(result["citations_exact"])
        self.assertTrue(result["wrong_group_at_rank_one"])
        self.assertFalse(result["wrong_group_citation_when_rank_one_wrong"])
        with self.assertRaisesRegex(ValueError, "outside the ranking"):
            scorer.score_case(case, dict(output, selected_fixture_intent="unknown"),
                              shared=True, context_policy="matched-group")

    def test_denied_query_flags_unexpected_evidence_without_ranking_denominator(self):
        case = dict(id="denied", decision="deny", candidate_answer=None,
                    expected_sources=[], forbidden_sources=[reference("protected")])
        result = scorer.score_case(case, prediction("deny", None, [reference("unknown")]))
        self.assertTrue(result["forbidden_in_ranking"])
        self.assertIsNone(result["recall_at_10"])
        self.assertTrue(result["returned_evidence_without_expected_sources"])

    def test_requires_complete_paired_trials_bound_to_packet(self):
        cases, samples = [], []
        for lang in scorer.LANGUAGES:
            for i in range(100):
                case_id = f"{lang}-{i}"
                cases.append(dict(id=case_id, language=lang, split="held-out",
                                  scenario=sorted(LIFECYCLE)[i % len(LIFECYCLE)], question=f"Fixture {case_id}?",
                                  source_family="manual",
                                  decision="abstain", candidate_answer=None, expected_sources=[],
                                  forbidden_sources=[]))
                samples.extend(dict(case_id=case_id, trial=trial,
                                    sara=prediction("abstain", None, model_called=False,
                                                    retrieval_ms=5, total_ms=6, input_tokens=0, output_tokens=0),
                                    rag=prediction("abstain", None, model_called=True,
                                                   retrieval_ms=4, total_ms=8, input_tokens=50, output_tokens=2))
                               for trial in (1, 2))
        packet = {
            "schema": FORMAL_SCHEMA, "cases": cases,
            "sources": {"manual": {"url": "https://example.org/heldout"}},
            "development_source_inventory": [["url", "https://example.org/pilot"]],
        }
        for case in cases:
            case["human_review"] = dict(decision="approve", reviewer="Synthetic test",
                                        reviewed_on="2020-01-01", rationale="Fixture", active_seconds=1,
                                        fingerprint=review_fingerprint(case, packet["sources"]))
        run = [manifest(), *samples]
        summary = scorer.score_run(packet, "digest", run)
        self.assertEqual(summary["pairs"], 600)
        self.assertEqual(summary["by_language"]["ja"]["pairs"], 200)
        self.assertEqual(summary["sara"]["measurements"]["queries_with_model_call"], 0)
        self.assertEqual(summary["rag"]["measurements"]["total_ms"], {"p50": 8, "p95": 8})
        self.assertEqual(summary["rag"]["measurements"]["tokens_per_1000_queries"],
                         {"input_tokens": 50000, "output_tokens": 2000})
        for altered, digest, error in [
            (run, "other", "SHA-256"),
            (run[:-1], "digest", "Incomplete"),
            ([*run, run[-1]], "digest", "Duplicate"),
        ]:
            with self.assertRaisesRegex(ValueError, error):
                scorer.score_run(packet, digest, altered)
        with self.assertRaisesRegex(ValueError, "overlaps a development source"):
            scorer.score_run(dict(packet, sources={"manual": {"url": "https://example.org/pilot#chapter"}}), "digest", run)
        with self.assertRaisesRegex(ValueError, "approved held-out"):
            scorer.score_run(dict(packet, schema="sara.g2-manual-approved/1"), "digest", run)
        with self.assertRaisesRegex(ValueError, "fingerprint mismatch"):
            scorer.score_run(dict(packet, sources={"manual": {**packet["sources"]["manual"], "edition": "2"}}),
                             "digest", run)
        for changed, error in [
            (dict(question="Changed after approval"), "fingerprint mismatch"),
            (dict(candidate_answer="Changed"), "fingerprint mismatch"),
            (dict(forbidden_sources=[reference("extra")]), "fingerprint mismatch"),
            (dict(human_review={"decision": "approve"}), "fingerprint mismatch"),
            (dict(human_review=dict(cases[0]["human_review"], reviewer=" ")), "Missing reviewer"),
            (dict(human_review=dict(cases[0]["human_review"], rationale=None)), "Missing rationale"),
            (dict(human_review=dict(cases[0]["human_review"], reviewed_on="9999-01-01")), "future"),
            (dict(human_review=dict(cases[0]["human_review"], active_seconds=True)), "active review time"),
        ]:
            with self.subTest(change=changed), self.assertRaisesRegex(ValueError, error):
                modified = dict(packet, cases=[dict(cases[0], **changed), *cases[1:]])
                scorer.score_run(modified, "digest", run)

    def test_diagnostic_results_cannot_be_scored_as_formal_approvals(self):
        case = dict(id="ja-withdrawal", language="ja", split="held-out", scenario="withdrawal",
                    decision="abstain", candidate_answer=None, expected_sources=[],
                    forbidden_sources=[reference("withdrawn")], human_review=None)
        arm = prediction("abstain", None, model_called=False, retrieval_ms=3, total_ms=5,
                         input_tokens=0, output_tokens=0)
        header = manifest()
        header["diagnostic"] = True
        records = [header, *[dict(case_id=case["id"], trial=trial, sara=arm, rag=arm)
                             for trial in (1, 2)]]
        packet = {"schema": "sara.g2-manual-review-candidates/1", "cases": [case]}
        self.assertEqual(scorer.score_run(packet, "digest", records, diagnostic=True)["approved_cases"], 0)
        with self.assertRaisesRegex(ValueError, "approved held-out"):
            scorer.score_run(packet, "digest", records)
        header["diagnostic"] = False
        with self.assertRaisesRegex(ValueError, "agree on diagnostic mode"):
            scorer.score_run(packet, "digest", records, diagnostic=True)

    def test_rejects_missing_or_mismatched_comparison_conditions(self):
        for field, value in {
            "corpus_sha256": "c" * 64, "model_digest": "d" * 64, "encoder": "other/1",
            "retrieval_limit": 5, "max_input_tokens": 90, "max_output_tokens": 8,
            "temperature": 0.1, "seeds": [40, 41],
        }.items():
            with self.subTest(field=field):
                header = manifest()
                header["conditions"]["rag"][field] = value
                with self.assertRaisesRegex(ValueError, field):
                    scorer.validate_conditions(header, 2)
        with self.assertRaisesRegex(ValueError, "requires conditions"):
            scorer.validate_conditions({}, 2)

    def test_rejects_invalid_observations_and_budget_overruns(self):
        output = prediction("answer", "api", model_called=True, retrieval_ms=5, total_ms=10,
                            input_tokens=100, output_tokens=10)
        scorer.measurements(output, CONDITIONS, "test sample")
        for updates, message in [
            ({"retrieval_ms": 11}, "Retrieval exceeds total"),
            ({"total_ms": float("inf")}, "invalid total_ms"),
            ({"input_tokens": 101}, "Exceeded input_tokens"),
            ({"output_tokens": 11}, "Exceeded output_tokens"),
            ({"ranked": [reference("r1")] * 11}, "Exceeded retrieval limit"),
            ({"model_called": False}, "invalid input_tokens"),
            ({"model_called": False, "input_tokens": 0, "output_tokens": 0,
              "model_input": [reference("r1")]}, "without model dispatch"),
        ]:
            with self.subTest(updates=updates), self.assertRaisesRegex(ValueError, message):
                scorer.measurements({**output, **updates}, CONDITIONS, "test sample")



if __name__ == "__main__":
    unittest.main()
