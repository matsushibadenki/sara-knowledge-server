import csv
import gzip
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from g2_source_isolation import validate_frozen_sources

spec = importlib.util.spec_from_file_location("g2_review", Path(__file__).with_name("g2-review.py"))
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)


class HeldoutReadinessTest(unittest.TestCase):
    def setUp(self):
        self.cases = [
            {"id": f"{lang}-{i}", "language": lang, "split": "held-out",
             "source_family": "manual", "scenario": sorted(review.LIFECYCLE)[i % 5]}
            for lang in review.LANGUAGES for i in range(100)
        ]
        self.packet = {
            "cases": self.cases,
            "sources": {"pilot": {"url": "https://example.org/pilot"},
                        "manual": {"url": "https://example.org/manual"}},
            "development_source_families": ["pilot"],
        }
        self.approvals = {case["id"]: {} for case in self.cases}

    def check(self):
        return review.heldout_readiness(self.packet, self.approvals)

    def test_separate_holdout_meets_the_gate(self):
        self.assertTrue(self.check()["ready"])

    def test_diagnostic_approval_does_not_count(self):
        self.cases[0]["split"] = "pilot-derived-challenge"
        self.cases[0]["source_family"] = "pilot"
        result = self.check()
        self.assertFalse(result["ready"])
        self.assertEqual(result["by_language"]["en"]["shortfall"], 1)

    def test_detects_shared_source_even_in_forbidden_references(self):
        case = self.cases[0]
        case["forbidden_sources"] = [{"url": "https://example.org/pilot#older-edition"}]
        self.assertIn(case["id"], self.check()["overlap_case_ids"])

    def test_cli_export_contains_only_confirmed_heldout_cases_and_their_sources(self):
        for case in self.cases:
            case.update(question=f"What does the manual say for {case['id']}?", candidate_answer="Fixture only")
        self.packet["sources"]["exposed"] = {"url": "https://example.org/exposed"}
        self.cases.append(dict(self.cases[0], id="exposed", source_family="exposed", question="Previously used?"))
        with tempfile.TemporaryDirectory() as tmp:
            packet = Path(tmp, "packet.json")
            packet.write_text(json.dumps(self.packet), encoding="utf-8")
            script = str(Path(review.__file__))
            command = [sys.executable, script]
            queue = subprocess.check_output([*command, "queue", str(packet)], text=True)
            reader = csv.DictReader(queue.splitlines())
            submitted = Path(tmp, "approved.csv")
            with submitted.open("w", newline="", encoding="utf-8") as file:
                writer = csv.DictWriter(file, reader.fieldnames)
                writer.writeheader()
                for entry in reader:
                    writer.writerow(dict(entry, reviewer="Synthetic test", reviewed_on="2020-01-01",
                                         decision="approve", rationale="Test fixture", active_seconds="1"))
            archive = Path(tmp, "diagnostic.jsonl.gz")
            with gzip.open(archive, "wt", encoding="utf-8") as stream:
                stream.write(json.dumps({"record": {"packet_sha256": "old", "diagnostic": True,
                                                    "corpus_source_urls": ["https://example.org/exposed#unretrieved"]}}) + "\n")
            excluded = ["--development-run", str(archive)]
            eligible_queue = subprocess.check_output(
                [*command, "heldout-queue", str(packet), "--eligible-only", *excluded], text=True)
            self.assertEqual(len(list(csv.DictReader(eligible_queue.splitlines()))), 300)
            readiness = json.loads(subprocess.check_output(
                [*command, "check", str(packet), str(submitted), *excluded], text=True))["heldout_readiness"]
            self.assertEqual(readiness["by_language"]["en"]["excluded_approvals"], 1)
            result = json.loads(subprocess.check_output(
                [*command, "freeze-heldout", str(packet), str(submitted), *excluded], text=True))
            validate_frozen_sources(result, [archive])
            with gzip.open(archive, "at", encoding="utf-8") as stream:
                stream.write(json.dumps({"packet_sha256": "later", "diagnostic": True,
                                         "corpus_source_urls": ["https://example.org/manual#other"]}) + "\n")
            with self.assertRaisesRegex(ValueError, "overlaps a development source"):
                validate_frozen_sources(result, [archive])
        self.assertEqual(len(result["cases"]), 300)
        self.assertEqual(set(result["sources"]), {"manual"})

    def test_filtered_resume_and_required_lookup_time(self):
        for case in self.cases:
            case.update(question="Task?", candidate_answer="API", scenario="lookup")
        with tempfile.TemporaryDirectory() as tmp:
            packet = Path(tmp, "packet.json")
            packet.write_text(json.dumps(self.packet), encoding="utf-8")
            cmd = [sys.executable, str(review.__file__)]
            filters = ["--language", "ja", "--scenario", "lookup"]
            queue = subprocess.check_output([*cmd, "heldout-queue", str(packet), *filters], text=True)
            reader = csv.DictReader(queue.splitlines())
            rows = list(reader)
            self.assertEqual(len(rows), 100)
            self.assertEqual({row["language"] for row in rows}, {"ja"})
            self.assertIn("evidence_to_show", reader.fieldnames)
            submitted = Path(tmp, "submitted.csv")
            decision = dict(rows[0], reviewer="Synthetic test", reviewed_on="2020-01-01",
                            decision="approve", rationale="Test fixture")
            for seconds in ("", "30"):
                with submitted.open("w", newline="", encoding="utf-8") as file:
                    writer = csv.DictWriter(file, reader.fieldnames)
                    writer.writeheader()
                    writer.writerow(dict(decision, active_seconds=seconds))
                result = subprocess.run([*cmd, "check", str(packet), str(submitted)],
                                        capture_output=True, text=True)
                if not seconds:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("Missing active review time", result.stderr)
                else:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(json.loads(result.stdout)["total_active_seconds"], 30)
            pending = subprocess.check_output(
                [*cmd, "heldout-pending", str(packet), *filters, str(submitted)], text=True)
            self.assertEqual(list(csv.DictReader(pending.splitlines())), rows[1:])

    def test_flags_candidate_and_scenario_shortages_after_review_decisions(self):
        withdrawn = [case for case in self.cases
                     if case["language"] == "ja" and case["scenario"] == "withdrawal"]
        for case in withdrawn:
            del self.approvals[case["id"]]
        completed = self.approvals.keys() | {case["id"] for case in withdrawn}
        japanese = review.heldout_readiness(self.packet, self.approvals, completed)["by_language"]["ja"]
        self.assertEqual(japanese["undecided"], 0)
        self.assertEqual(japanese["max_approvals_without_new_candidates"], 80)
        self.assertEqual(japanese["additional_candidates_needed"], 20)
        self.assertEqual(japanese["unattainable_lifecycle_scenarios"], ["withdrawal"])

        self.cases.extend(dict(case, id=f"extra-{index}", scenario="lookup")
                          for index, case in enumerate(withdrawn))
        japanese = review.heldout_readiness(self.packet, self.approvals, completed)["by_language"]["ja"]
        self.assertEqual(japanese["max_approvals_without_new_candidates"], 100)
        self.assertEqual(japanese["additional_candidates_needed"], 1)


    def test_detects_normalized_repeat_and_intent_reused_across_splits(self):
        first, second, third = self.cases[:3]
        first.update(question="What is Ａ?", intent="manual-a")
        second.update(question=" what  IS a? ")
        third.update(intent="reused")
        self.cases.append(dict(third, id="pilot-third", language="ja", split="pilot",
                               source_family="pilot"))
        result = self.check()
        self.assertFalse(result["ready"])
        self.assertEqual(result["overlap_case_ids"], [])
        self.assertEqual(result["duplicate_question_or_intent_case_ids"],
                         [first["id"], second["id"], third["id"]])

    def test_missing_development_inventory_blocks_freeze(self):
        del self.packet["development_source_families"]
        self.assertFalse(self.check()["ready"])

    def test_supplement_keeps_review_fingerprint_and_rejects_source_changes(self):
        schema = "sara.g2-manual-review-candidates/1"
        original = dict(self.cases[0], question="Existing question", candidate_answer="original")
        base = {**self.packet, "schema": schema, "cases": [original]}
        new_case = dict(original, id="en-new", source_family="new", question="New question")
        supplement = {"schema": schema, "cases": [new_case], "sources": {
            "new": {"url": "https://example.org/new"}, "pilot": base["sources"]["pilot"],
        }, "development_source_families": ["pilot"]}
        merged = review.combine_candidates(base, [supplement])
        self.assertEqual(merged["cases"], [original, new_case])
        self.assertEqual(review.row_for(original, base), review.row_for(original, merged))
        supplement["sources"]["manual"] = {"url": "https://example.org/changed"}
        with self.assertRaisesRegex(ValueError, "Conflicting source metadata"):
            review.combine_candidates(base, [supplement])


if __name__ == "__main__":
    unittest.main()
