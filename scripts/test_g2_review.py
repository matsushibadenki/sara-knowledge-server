import csv
import contextlib
import gzip
import importlib.util
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from g2_source_isolation import diagnostic_sources, expand_development_sources, source_url_identity, validate_frozen_sources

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

    def test_development_fixtures_leave_enough_independent_candidates(self):
        docs = Path(__file__).resolve().parents[1] / "docs"
        base = docs / "g2-independent-review-candidates-2026-12-05.json"
        supplement = docs / "g2-independent-review-supplement-2026-12-09.json"
        packet = review.combine_candidates(json.loads(base.read_text(encoding="utf-8")),
                                           [json.loads(supplement.read_text(encoding="utf-8"))])
        state = review.heldout_readiness(packet, {}, used_sources=review.diagnostic_sources())
        self.assertFalse(state["missing_source_case_ids"])
        self.assertFalse(state["duplicate_question_or_intent_case_ids"])
        for lang, coverage in state["by_language"].items():
            with self.subTest(language=lang):
                self.assertEqual(coverage["additional_candidates_needed"], 0, coverage)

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

    def test_g3_manual_development_sources_are_excluded_from_review_and_freeze(self):
        case = self.cases[0]
        sources = review.diagnostic_sources()
        for url in (
            "https://developer.mozilla.org/ja/docs/Web/API/AbortController/abort",
            "https://kubernetes.io/zh-cn/docs/concepts/policy/resource-quotas/",
            "https://kubernetes.io/ja/docs/concepts/configuration/configmap/",
            "https://kubernetes.io/zh-cn/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/",
            "https://git-scm.com/book/ja/v2/Git-のさまざまなツール-サブモジュール",
            "https://git-scm.com/book/zh/v2/Git-工具-子模块",
            "https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage",
            "https://developer.mozilla.org/ja/docs/Web/API/Intersection_Observer_API",
            "https://developer.mozilla.org/zh-CN/docs/Web/API/BroadcastChannel",
            "https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver/observe",
            "https://developer.mozilla.org/ja/docs/Web/API/PerformanceObserver/observe",
            "https://developer.mozilla.org/zh-CN/docs/Web/API/ResizeObserverEntry/borderBoxSize",
            "https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/rootMargin",
            "https://developer.mozilla.org/ja/docs/Web/API/StorageManager/estimate",
            "https://developer.mozilla.org/zh-CN/docs/Web/API/BroadcastChannel/message_event",
        ):
            with self.subTest(url=url):
                case["expected_sources"] = [{"url": url + "#section"}]
                result = review.heldout_readiness(self.packet, self.approvals, used_sources=sources)
                self.assertIn(case["id"], result["overlap_case_ids"])
                self.assertFalse(result["ready"])
                packet = {**self.packet, "development_source_inventory": [["url", "https://example.org/pilot"]]}
                with self.assertRaisesRegex(ValueError, "overlaps a development source"):
                    validate_frozen_sources(packet)

    def test_source_url_identity_keeps_reserved_escapes_and_version_parameters(self):
        self.assertEqual(
            source_url_identity("https://example.org/%e6%89%8b%e9%a0%86/%7erun?ref=%76%32#step"),
            source_url_identity("https://example.org/手順/~run?ref=v2"),
        )
        self.assertNotEqual(source_url_identity("https://example.org/manual%2fja?version=1"),
                            source_url_identity("https://example.org/manual/ja?version=1"))
        self.assertNotEqual(source_url_identity("https://example.org/manual?version=1"),
                            source_url_identity("https://example.org/manual?version=2"))

    def test_historical_development_sources_are_excluded(self):
        locations = (
            "https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html",
            "https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age",
            "https://developer.mozilla.org/zh-CN/docs/Web/CSS/Reference/Properties/scroll-snap-type",
            "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/keys",
            "https://docs.python.org/3.13/library/array.html",
        )
        excluded = diagnostic_sources()
        for url in locations:
            with self.subTest(url=url):
                self.cases[0]["forbidden_sources"] = [{"url": url + "#section"}]
                self.assertIn(self.cases[0]["id"], review.heldout_readiness(
                    self.packet, self.approvals, used_sources=excluded)["overlap_case_ids"])

    def test_corpus_diagnostic_loads_current_manifest_without_reusing_stale_inventory(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp, "comparison.jsonl")
            for suffix in ("first", "second"):
                url = f"https://example.org/development/{suffix}"
                archive.write_text(json.dumps({"corpus_sha256": "fixture", "diagnostic": True,
                                               "corpus_source_urls": [url]}) + "\n", encoding="utf-8")
                sources = diagnostic_sources([archive])
                self.assertIn(("url", url), sources)
                if suffix == "second":
                    self.assertNotIn(("url", "https://example.org/development/first"), sources)
            archive.write_text(json.dumps({"corpus_sha256": "fixture", "diagnostic": False,
                                           "corpus_source_urls": [url]}) + "\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "No diagnostic manifest"):
                diagnostic_sources([archive])

    def test_review_and_frozen_packet_exclude_translations_of_the_same_reference(self):
        japanese = "https://docs.python.org/ja/3.12/library/collections.html#collections.Counter"
        english = "https://docs.python.org/3.12/library/collections.html"
        simplified_chinese = "https://docs.python.org/zh-cn/3.12/library/collections.html"
        self.packet["sources"]["pilot"]["url"] = japanese
        self.packet["sources"]["manual"]["url"] = english

        result = self.check()
        self.assertFalse(result["ready"])
        self.assertEqual(result["eligible_candidate_count"], 0)
        self.assertIn(("url", simplified_chinese), result["development_source_inventory"])

        frozen = {**self.packet, "cases": self.cases[:1],
                  "development_source_inventory": [["url", japanese]]}
        with self.assertRaisesRegex(ValueError, "overlaps a development source"):
            validate_frozen_sources(frozen)

        self.packet["sources"]["manual"]["url"] = english.replace("/3.12/", "/3.13/")
        self.assertTrue(self.check()["ready"])
        validate_frozen_sources(frozen)

    def test_translation_expansion_preserves_hashes_versions_and_other_sites(self):
        source = "https://docs.python.org/zh-cn/3.12/library/collections.html"
        different_version = "https://docs.python.org/ja/3.13/library/collections.html"
        version_query = source + "?edition=archive"
        other_site = source.replace("docs.python.org", "example.org")
        original = {("url", source), ("url", version_query), ("url", other_site), ("sha256", "a" * 64)}
        expanded = expand_development_sources(iter(original))
        self.assertEqual(expanded - original, {
            ("url", "https://docs.python.org/3.12/library/collections.html"),
            ("url", "https://docs.python.org/ja/3.12/library/collections.html"),
        })
        self.assertNotIn(("url", different_version), expanded)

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
            guard = [sys.executable, str(Path(script).with_name("g2_source_isolation.py")), "-", "--formal", *excluded]
            subprocess.run(guard, input=json.dumps(result), text=True, check=True)
            changed = dict(result, cases=[dict(result["cases"][0], question="Edited"), *result["cases"][1:]])
            blocked = subprocess.run(guard, input=json.dumps(changed), text=True, capture_output=True)
            self.assertNotEqual(blocked.returncode, 0)
            self.assertIn("fingerprint mismatch", blocked.stderr)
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

    def test_pending_batch_prioritizes_uncovered_eligible_scenarios(self):
        for case in self.cases:
            case.update(question=f"Question {case['id']}", candidate_answer="Fixture", intent=case["id"])
        excluded = dict(self.cases[1], id="exposed", question="Used elsewhere", intent="exposed", source_family="pilot")
        self.cases.insert(0, excluded)
        with tempfile.TemporaryDirectory() as tmp:
            packet = Path(tmp, "packet.json")
            packet.write_text(json.dumps(self.packet), encoding="utf-8")
            cmd = [sys.executable, str(review.__file__)]
            args = [str(packet), "--eligible-only", "--language", "en"]
            queue = csv.DictReader(subprocess.check_output([*cmd, "heldout-queue", *args], text=True).splitlines())
            first = next(queue)
            self.assertNotEqual(first["id"], excluded["id"])
            submitted = Path(tmp, "submitted.csv")
            with submitted.open("w", newline="", encoding="utf-8") as file:
                writer = csv.DictWriter(file, queue.fieldnames)
                writer.writeheader()
                writer.writerow(dict(first, decision="approve", reviewer="Fixture", reviewed_on="2020-01-01",
                                     rationale="Fixture approval", active_seconds="30"))
            batch = subprocess.check_output([*cmd, "heldout-pending", *args, str(submitted),
                                             "--prioritize-missing", "--limit", "4"], text=True)
            rows = list(csv.DictReader(batch.splitlines()))
            self.assertEqual(len(rows), 4)
            self.assertEqual({row["scenario"] for row in rows}, review.LIFECYCLE - {first["scenario"]})
            self.assertTrue(all(row["language"] == "en" for row in rows))
            self.assertTrue({first["id"], excluded["id"]}.isdisjoint(row["id"] for row in rows))
            cards = subprocess.check_output([*cmd, "heldout-pending", *args, str(submitted),
                                             "--prioritize-missing", "--limit", "4", "--format", "markdown"], text=True)
            self.assertEqual([line for line in cards.splitlines() if line.startswith("## ")],
                             [f"## {row['id']}" for row in rows])
            for row in rows:
                self.assertIn(row["fingerprint"], cards)
            self.assertIn("Evidence to show", cards)
            self.assertIn("Evidence to exclude", cards)

    def test_guided_review_saves_one_eligible_case_and_resumes_in_each_language(self):
        for case in self.cases:
            case.update(question=f"Question {case['id']}", candidate_answer="Fixture", intent=case["id"])
        exposed = dict(self.cases[0], id="exposed", question="Used in pilot", intent="exposed", source_family="pilot")
        self.cases.insert(0, exposed)
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp, "reviews")
            directory.mkdir()
            packet = Path(tmp, "packet.json")
            packet.write_text(json.dumps(self.packet), encoding="utf-8")
            command = [sys.executable, str(review.__file__)]
            shared = [str(packet), "--review-dir", str(directory)]
            for language in review.LANGUAGES:
                run = [*command, "heldout-review", *shared, "--language", language,
                       "--reviewer", "test", "--reviewed-on", "2020-01-01"]
                with self.subTest(language=language):
                    previous_files = set(directory.glob("*.csv"))
                    skip = subprocess.check_output(run, input="skip\n", text=True)
                    self.assertIn(f"## {language}-0", skip)
                    self.assertNotIn("## exposed", skip)
                    self.assertEqual(set(directory.glob("*.csv")), previous_files)
                    rejected = subprocess.run(run, input="approve\nSynthetic check\n0\n", text=True, capture_output=True)
                    self.assertNotEqual(rejected.returncode, 0)
                    self.assertIn("positive integer", rejected.stderr)
                    self.assertEqual(set(directory.glob("*.csv")), previous_files)
                    completed = subprocess.check_output(run, input="approve\nSynthetic check\n30\n", text=True)
                    self.assertIn(f"## {language}-0", completed)
                    self.assertEqual(len(set(directory.glob("*.csv")) - previous_files), 1)
                    pending = subprocess.check_output([*command, "heldout-pending", *shared, "--language", language,
                                                       "--eligible-only", "--prioritize-missing", "--limit", "1"], text=True)
                    first, = csv.DictReader(io.StringIO(pending))
                    self.assertEqual(first["id"], f"{language}-1")
            summary = json.loads(subprocess.check_output([*command, "check", *shared], text=True))
            self.assertEqual(summary["total_active_seconds"], 90)
            for state in summary["heldout_readiness"]["by_language"].values():
                self.assertEqual(state["approved"], 1)

    def test_guided_review_never_replaces_a_saved_review(self):
        case = dict(self.cases[0], question="Unique case", candidate_answer="Fixture")
        row = review.row_for(case, self.packet)
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            directory = Path(tmp)
            with patch("builtins.input", side_effect=["revise", "Needs clarification", "30"]):
                review.record_review(row, directory, "test", "2020-01-01")
            file, = directory.glob("*.csv")
            saved = file.read_bytes()
            with patch("builtins.input", side_effect=["approve", "New reason", "60"]):
                with self.assertRaisesRegex(ValueError, "already recorded"):
                    review.record_review(row, directory, "test", "2020-01-01")
            self.assertEqual(file.read_bytes(), saved)
            self.assertEqual(list(directory.iterdir()), [file])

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

    def test_resubmit_a_returned_case_and_freeze_only_the_approved_revision(self):
        for case in self.cases:
            case.update(question=f"Original question {case['id']}", candidate_answer="Fixture only",
                        intent=case["id"])
        original = self.cases[0]
        original_row = review.row_for(original, self.packet)
        corrected = dict(original, id="en-0-revision-2", question="Corrected question",
                         revises={"id": original["id"], "fingerprint": original_row["fingerprint"]})
        schema = "sara.g2-manual-review-candidates/1"
        self.packet["schema"] = schema
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp, "base.json")
            supplement = Path(tmp, "supplement.json")
            base.write_text(json.dumps(self.packet), encoding="utf-8")
            supplement.write_text(json.dumps({"schema": schema, "cases": [corrected], "sources": {}}),
                                  encoding="utf-8")
            command = [sys.executable, str(review.__file__)]

            def decision(row, value="approve"):
                return dict(row, reviewer="Fixture reviewer", reviewed_on="2020-01-01",
                            decision=value, rationale="Fixture reason", active_seconds="30")

            def submission(filename, fields, rows):
                path = Path(tmp, filename)
                with path.open("w", newline="", encoding="utf-8") as stream:
                    writer = csv.DictWriter(stream, fields)
                    writer.writeheader()
                    writer.writerows(rows)
                return str(path)

            queue = subprocess.check_output([*command, "heldout-queue", str(base)], text=True)
            initial = csv.DictReader(queue.splitlines())
            returned = submission("initial.csv", initial.fieldnames, [
                decision(row, "revise" if row["id"] == original["id"] else "approve") for row in initial])
            inputs = [str(base), "--supplement", str(supplement), returned]
            state = json.loads(subprocess.check_output([*command, "check", *inputs], text=True))
            readiness = state["heldout_readiness"]
            self.assertFalse(readiness["ready"])
            self.assertEqual(readiness["candidate_count"], 300)
            self.assertEqual(readiness["replaced_case_ids"], {original["id"]: corrected["id"]})
            self.assertEqual(readiness["by_language"]["en"]["undecided"], 1)
            self.assertEqual(readiness["duplicate_question_or_intent_case_ids"], [])
            self.assertEqual(state["total_active_seconds"], 9000)
            blocked = subprocess.run([*command, "freeze-heldout", *inputs], capture_output=True, text=True)
            self.assertNotEqual(blocked.returncode, 0)
            self.assertEqual(blocked.stdout, "")
            self.assertIn("G2 held-out set is not ready", blocked.stderr)

            queue = subprocess.check_output([*command, "heldout-pending", *inputs, "--eligible-only"], text=True)
            pending = csv.DictReader(queue.splitlines())
            row, = list(pending)
            self.assertEqual(row["id"], corrected["id"])
            self.assertNotEqual(row["fingerprint"], original_row["fingerprint"])
            approved = submission("approved.csv", pending.fieldnames, [decision(row)])
            result = json.loads(subprocess.check_output([*command, "freeze-heldout", *inputs, approved], text=True))
            validate_frozen_sources(result)
            cases = {case["id"]: case for case in result["cases"]}
            self.assertEqual(len(cases), 300)
            self.assertNotIn(original["id"], cases)
            self.assertEqual(cases[corrected["id"]]["human_review"]["fingerprint"], row["fingerprint"])
            state = json.loads(subprocess.check_output([*command, "check", *inputs, approved], text=True))
            self.assertEqual(state["declared_reviews"], 301)
            self.assertEqual(state["total_active_seconds"], 9030)

    def test_replacements_require_returned_review_unchanged_identity_and_single_successor(self):
        root = self.cases[0]
        root.update(question="Original wording", intent="manual-0", candidate_answer="Fixture only")
        case = dict(root, id="new", question="Corrected wording",
                    revises={"id": root["id"], "fingerprint": review.row_for(root, self.packet)["fingerprint"]})

        def validate(cases, decision):
            packet = {**self.packet, "cases": cases}
            rows = {item["id"]: review.row_for(item, packet) for item in cases}
            return review.reviewed_replacements(packet, rows, {root["id"]: decision})

        for decision in (None, "approve", "reject"):
            with self.subTest(decision=decision), self.assertRaisesRegex(ValueError, "completed revise submission"):
                validate([root, case], decision)
        with self.assertRaisesRegex(ValueError, "earlier candidate and its fingerprint"):
            validate([root, dict(case, revises={**case["revises"], "fingerprint": "stale"})], "revise")
        with self.assertRaisesRegex(ValueError, "changed its held-out case identity"):
            validate([root, dict(case, language="ja")], "revise")
        with self.assertRaisesRegex(ValueError, "changed its source inventory"):
            validate([root, dict(case, expected_sources=[{"url": "https://example.org/other"}])], "revise")
        with self.assertRaisesRegex(ValueError, "no changes to review"):
            validate([root, dict(case, question=root["question"])], "revise")
        with self.assertRaisesRegex(ValueError, "Multiple replacements"):
            validate([root, case, dict(case, id="fork")], "revise")


if __name__ == "__main__":
    unittest.main()
