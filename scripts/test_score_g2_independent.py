import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("score_g2", Path(__file__).with_name("score-g2-independent.py"))
scorer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scorer)


def reference(record):
    return {"key": "manual", "url": "https://example.org/manual#api", "fixture_record": record}


def prediction(decision, answer, ranked=(), model_input=(), citations=(), **extra):
    return dict(decision=decision, answer=answer, ranked=ranked, model_input=model_input,
                citations=citations, **extra)


class IndependentScoringTest(unittest.TestCase):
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
                                  scenario=sorted(scorer.LIFECYCLE)[i % len(scorer.LIFECYCLE)],
                                  decision="abstain", candidate_answer=None, expected_sources=[],
                                  forbidden_sources=[], human_review={"decision": "approve"}))
                samples.extend(dict(case_id=case_id, trial=trial,
                                    sara=prediction("abstain", None), rag=prediction("abstain", None))
                               for trial in (1, 2))
        packet = {"schema": "sara.g2-manual-approved/1", "cases": cases}
        run = [{"packet_sha256": "digest", "trials": 2}, *samples]
        summary = scorer.score_run(packet, "digest", run)
        self.assertEqual(summary["pairs"], 600)
        self.assertEqual(summary["by_language"]["ja"]["pairs"], 200)
        for altered, digest, error in [
            (run, "other", "SHA-256"),
            (run[:-1], "digest", "Incomplete"),
            ([*run, run[-1]], "digest", "Duplicate"),
        ]:
            with self.assertRaisesRegex(ValueError, error):
                scorer.score_run(packet, digest, altered)


if __name__ == "__main__":
    unittest.main()
