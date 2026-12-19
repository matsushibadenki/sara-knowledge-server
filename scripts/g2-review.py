"""Export a review queue or validate decisions against the unchanged packet."""
import argparse
import collections
import csv
import hashlib
import json
import os
import re
import statistics
import sys
import tempfile
import unicodedata
from datetime import date
from pathlib import Path
from urllib.parse import quote
from g2_source_isolation import (
    FORMAL_SCHEMA, LANGUAGES, LIFECYCLE, case_source_identities, case_source_keys,
    diagnostic_sources, expand_development_sources, review_fingerprint, source_identities,
)

REVIEW = ("reviewer", "reviewed_on", "decision", "rationale")
CONTEXT = ("id", "fingerprint", "language", "split", "scenario", "as_of", "role", "question", "expected")
FIELDS = (*CONTEXT, "sources", *REVIEW)
EVIDENCE = ("evidence_to_show", "evidence_to_exclude")
TIME = "active_seconds"
HELDOUT = "held-out"
DECISIONS = ("approve", "revise", "reject")


def readable_refs(refs):
    return "\n".join(f"{ref['url']} — {ref['locator']}" for ref in refs)


def review_card(row):
    def plain(text):
        return re.sub(r"([\\`*_{}\[\]<>#|])", r"\\\1", " ".join(str(text).split()))

    labels = {
        "en": ("Question", "Expected decision", "Evidence to show", "Evidence to exclude", "As of", "Role", "None"),
        "ja": ("設問", "期待する判定", "示す根拠", "除外する根拠", "基準日", "権限", "なし"),
        "zh-CN": ("问题", "预期判定", "应展示的证据", "应排除的证据", "基准日期", "权限", "无"),
    }
    question, expected, allowed, forbidden, as_of, role, empty = labels[row["language"]]
    decision, answer = json.loads(row["expected"])
    refs = json.loads(row["sources"])
    decision_text = f"`{plain(decision)}`"
    if answer is not None:
        decision_text += f" · {plain(answer)}"
    lines = [f"## {plain(row['id'])}", "", f"{plain(row['language'])} · {plain(row['scenario'])}", ""]
    for key, label in (("as_of", as_of), ("role", role)):
        if row[key]:
            lines.extend((f"**{label}**  {plain(row[key])}", ""))
    lines.extend((f"**{question}**  {plain(row['question'])}", "",
                  f"**{expected}**  {decision_text}", ""))
    for side, label in (("allowed", allowed), ("forbidden", forbidden)):
        lines.extend((f"**{label}**", ""))
        for ref in refs[side]:
            url = quote(ref["url"], safe=":/?#[]@!$&'()*+,;=%")
            lines.append(f"- {plain(ref['locator'])}  <{url}>")
        if not refs[side]:
            lines.append(empty)
        lines.append("")
    lines.extend((f"SHA-256 `{row['fingerprint']}`", ""))
    return "\n".join(lines)


def row_for(case, packet):
    source = packet["sources"].get(case["source_family"])
    fingerprint = review_fingerprint(case, packet["sources"])
    lookup = {**(source or {}), "anchor": case.get("source_anchor"), "locator": case.get("source_locator")}
    refs = {"allowed": case.get("expected_sources", [lookup]), "forbidden": case.get("forbidden_sources", [])}
    return {
        "id": case["id"], "fingerprint": fingerprint, "language": case["language"],
        "split": case["split"], "scenario": case.get("scenario", "lookup"),
        "as_of": case.get("as_of", ""), "role": case.get("role", ""), "question": case["question"],
        "expected": json.dumps([case.get("decision", "answer"), case["candidate_answer"]], ensure_ascii=False),
        "sources": json.dumps(refs, ensure_ascii=False),
        **dict.fromkeys(REVIEW, ""),
    }


def validate_decision(entry):
    key = entry["id"]
    if not all((entry.get(field) or "").strip() for field in REVIEW) or entry["decision"] not in DECISIONS:
        raise ValueError(f"Invalid or incomplete decision: {key}")
    if date.fromisoformat(entry["reviewed_on"]) > date.today():
        raise ValueError(f"Review date is in the future: {key}")
    seconds = (entry.get(TIME) or "").strip()
    if (entry["split"] == HELDOUT or entry["scenario"] in LIFECYCLE) and not seconds:
        raise ValueError(f"Missing active review time: {key}")
    if seconds and (not seconds.isascii() or not seconds.isdecimal() or int(seconds) < 1):
        raise ValueError(f"Review time must be a positive integer in seconds: {key}")
    return int(seconds) if seconds else None


def record_review(row, directory, reviewer, reviewed_on):
    prompts = {
        "en": ("Decision (approve/revise/reject, or skip)", "Reason", "Hands-on seconds"),
        "ja": ("判定 (approve/revise/reject、見送る場合は skip)", "理由", "実作業秒数"),
        "zh-CN": ("判定（approve/revise/reject，跳过请输入 skip）", "理由", "实际操作秒数"),
    }
    print(review_card(row))
    decision_prompt, reason_prompt, time_prompt = prompts[row["language"]]
    try:
        decision = input(decision_prompt + " > ").strip()
        if decision in {"", "skip"}:
            return
        if decision not in DECISIONS:
            raise ValueError(f"Invalid decision: {decision}")
        rationale = input(reason_prompt + " > ").strip()
        seconds = input(time_prompt + " > ").strip()
    except EOFError:
        return
    entry = {**row, "reviewer": reviewer, "reviewed_on": reviewed_on, "decision": decision,
             "rationale": rationale, TIME: seconds}
    validate_decision(entry)
    # A deterministic filename makes a competing decision for the same case
    # fail at publication. Only a complete CSV becomes visible to readers.
    filename = hashlib.sha256(row["id"].encode("utf-8")).hexdigest() + ".csv"
    destination = directory / filename
    stream = tempfile.NamedTemporaryFile(dir=directory, prefix=".review-", mode="w", newline="",
                                         encoding="utf-8", delete=False)
    temporary = Path(stream.name)
    try:
        with stream:
            writer = csv.DictWriter(stream, (*FIELDS, TIME), lineterminator="\n")
            writer.writeheader()
            writer.writerow(entry)
            stream.flush()
            os.fsync(stream.fileno())
        os.link(temporary, destination)
    except FileExistsError as exc:
        raise ValueError(f"Review already recorded: {row['id']}") from exc
    finally:
        temporary.unlink(missing_ok=True)
    print(destination)


def heldout_readiness(packet, approvals, completed=(), used_sources=(), replacements=None):
    sources = packet["sources"]
    development = packet.get("development_source_families")
    declared = (isinstance(development, list) and bool(development)
                and all(isinstance(key, str) and key in sources and source_identities(sources[key])
                        for key in development))
    def identities(case):
        return case_source_identities(case, sources) | {
            ("family", key) for key in {case["source_family"]} | case_source_keys(case, sources)
        }

    def question_key(case):
        question = unicodedata.normalize("NFKC", case.get("question", "")).casefold()
        return (case["language"], " ".join(question.split())) if question.strip() else None

    other_questions = set()
    other_intents = set()
    excluded = set(used_sources)
    if declared:
        for family in development:
            excluded.add(("family", family))
            excluded.update(source_identities(sources[family]))
    for case in packet["cases"]:
        if case["split"] != HELDOUT:
            excluded.update(identities(case))
            if key := question_key(case):
                other_questions.add(key)
            if intent := case.get("intent"):
                other_intents.add(intent)
    excluded = expand_development_sources(excluded)
    retired = replacements or {}
    heldout = [case for case in packet["cases"] if case["split"] == HELDOUT and case["id"] not in retired]
    overlaps = [case["id"] for case in heldout if identities(case) & excluded]
    missing_sources = [case["id"] for case in heldout
                       if not source_identities(sources.get(case["source_family"], {}))]
    by_question = collections.Counter(filter(None, map(question_key, heldout)))
    by_intent = collections.Counter(
        (case["language"], case["intent"]) for case in heldout if case.get("intent"))
    duplicate_cases = [
        case["id"] for case in heldout
        if question_key(case) in other_questions or by_question[question_key(case)] > 1
        or case.get("intent") in other_intents
        or by_intent[(case["language"], case.get("intent"))] > 1
    ]
    ineligible = set(overlaps + missing_sources + duplicate_cases)
    eligible = [case for case in heldout if case["id"] not in ineligible]
    coverage = {}
    for language in LANGUAGES:
        candidates = [case for case in eligible if case["language"] == language]
        approved = [case for case in candidates if case["id"] in approvals]
        pending = [case for case in candidates
                   if case["id"] not in completed and case["id"] not in approvals]
        attainable = len(approved) + len(pending)
        unavailable = LIFECYCLE - {case.get("scenario") for case in (*approved, *pending)}
        coverage[language] = {
            "approved": len(approved), "shortfall": max(0, 100 - len(approved)),
            "eligible_candidates": len(candidates),
            "excluded_approvals": sum(case["language"] == language and case["id"] in approvals
                                      and case["id"] in ineligible for case in heldout),
            "undecided": len(pending),
            "max_approvals_without_new_candidates": attainable,
            "additional_candidates_needed": max(len(unavailable), 100 - attainable),
            "missing_lifecycle_scenarios": sorted(LIFECYCLE - {case.get("scenario") for case in approved}),
            "unattainable_lifecycle_scenarios": sorted(unavailable),
        }
    ready = declared and not missing_sources and not duplicate_cases and all(
        not result["shortfall"] and not result["missing_lifecycle_scenarios"]
        for result in coverage.values()
    )
    return {
        "ready": ready, "candidate_count": len(heldout), "development_sources_declared": declared,
        "eligible_candidate_count": len(eligible),
        "replaced_case_ids": retired,
        "overlap_case_ids": overlaps, "missing_source_case_ids": missing_sources,
        "duplicate_question_or_intent_case_ids": duplicate_cases, "by_language": coverage,
        "development_source_inventory": sorted(identity for identity in excluded if identity[0] != "family"),
    }


def combine_candidates(packet, supplements):
    if not supplements:
        return packet
    schema = "sara.g2-manual-review-candidates/1"
    sources = {}
    cases = []
    development = set()
    for item in (packet, *supplements):
        if item.get("schema") != schema:
            raise ValueError("Supplements require manual review candidate packets")
        for key, source in item["sources"].items():
            if key in sources and sources[key] != source:
                raise ValueError(f"Conflicting source metadata in supplement: {key}")
            sources[key] = source
        cases.extend(item["cases"])
        development.update(item.get("development_source_families", []))
    return {**packet, "sources": sources, "cases": cases, "development_source_families": sorted(development)}


def reviewed_replacements(packet, rows, decisions):
    """Keep review rows immutable and retire a returned case after a valid replacement."""
    earlier = {}
    replacements = {}
    identity_fields = ("language", "split", "scenario", "intent", "source_family")
    bookkeeping_fields = {"id", "revises", "human_review"}
    for case in packet["cases"]:
        key = case["id"]
        if "revises" in case:
            link = case["revises"]
            if (not isinstance(link, dict) or set(link) != {"id", "fingerprint"}
                    or not isinstance(link["id"], str)):
                raise ValueError(f"Invalid revision link: {key}")
            previous_id = link["id"]
            previous = earlier.get(previous_id)
            if previous is None or link["fingerprint"] != rows[previous_id]["fingerprint"]:
                raise ValueError(f"Revision must point to an earlier candidate and its fingerprint: {key}")
            if previous_id in replacements:
                raise ValueError(f"Multiple replacements for {previous_id}")
            if decisions.get(previous_id) != "revise":
                raise ValueError(f"Include the completed revise submission for {previous_id} before reviewing {key}")
            if (case["split"] != HELDOUT or not case.get("intent")
                    or any(case.get(field) != previous.get(field) for field in identity_fields)):
                raise ValueError(f"Revision changed its held-out case identity: {key}")
            sources = packet["sources"]
            if case_source_identities(case, sources) != case_source_identities(previous, sources):
                raise ValueError(f"Revision changed its source inventory: {key}")
            if ({k: v for k, v in previous.items() if k not in bookkeeping_fields}
                    == {k: v for k, v in case.items() if k not in bookkeeping_fields}):
                raise ValueError(f"Revision has no changes to review: {key}")
            replacements[previous_id] = key
        earlier[key] = case
    return replacements


def main():
    queue_modes = {"queue", "lifecycle-queue", "heldout-queue"}
    pending_modes = {"pending", "lifecycle-pending", "heldout-pending"}
    export_modes = queue_modes | pending_modes
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=sorted(export_modes | {"check", "freeze", "freeze-heldout", "heldout-review"}))
    parser.add_argument("packet", type=Path)
    parser.add_argument("submissions", nargs="*", type=Path)
    parser.add_argument("--language", choices=LANGUAGES)
    parser.add_argument("--scenario", choices=sorted(LIFECYCLE | {"lookup"}))
    parser.add_argument("--eligible-only", action="store_true", help="Exclude exposed or invalid held-out candidates")
    parser.add_argument("--limit", type=int, help="Maximum candidates in a held-out review batch")
    parser.add_argument("--format", choices=("csv", "markdown"), default="csv",
                        help="Render held-out review cards as Markdown instead of the submission CSV")
    parser.add_argument("--prioritize-missing", action="store_true",
                        help="Start an eligible pending batch with one case per missing language and lifecycle scenario")
    parser.add_argument("--development-run", action="append", default=[], type=Path,
                        help="Include an additional diagnostic JSONL or JSONL.gz")
    parser.add_argument("--supplement", action="append", default=[], type=Path,
                        help="Include a supplemental candidate packet without changing existing review rows")
    parser.add_argument("--review-dir", type=Path, help="Include saved one-case CSV submissions from this directory")
    parser.add_argument("--reviewer", help="Reviewer ID for heldout-review")
    parser.add_argument("--reviewed-on", help="Human review date (YYYY-MM-DD) for heldout-review")
    options = parser.parse_intermixed_args()
    mode = options.mode
    interactive = mode == "heldout-review"
    if options.review_dir:
        if mode in queue_modes or not options.review_dir.is_dir():
            parser.error("--review-dir requires an existing submission directory and a non-queue mode")
        options.submissions.extend(sorted(options.review_dir.glob("*.csv")))
    if mode in queue_modes and options.submissions:
        parser.error("queue modes take no review CSVs")
    if not interactive and mode not in queue_modes and not (options.submissions or options.review_dir):
        parser.error("supply review CSVs or a submission directory")
    if interactive:
        if not options.review_dir or not (options.reviewer or "").strip() or not options.reviewed_on:
            parser.error("heldout-review requires --review-dir, --reviewer and --reviewed-on")
        if date.fromisoformat(options.reviewed_on) > date.today():
            parser.error("Review date is in the future")
    elif options.reviewer is not None or options.reviewed_on is not None:
        parser.error("--reviewer and --reviewed-on require heldout-review")
    if (options.language or options.scenario) and mode not in {"heldout-queue", "heldout-pending", "heldout-review"}:
        parser.error("--language and --scenario filter only held-out review modes")
    if options.limit is not None and (options.limit < 1 or mode not in {"heldout-queue", "heldout-pending"}):
        parser.error("--limit requires a positive count and a held-out queue or pending mode")
    if options.format == "markdown" and mode not in {"heldout-queue", "heldout-pending"}:
        parser.error("Markdown is available for held-out review queues")
    if options.prioritize_missing and not (mode == "heldout-pending" and options.eligible_only):
        parser.error("--prioritize-missing requires heldout-pending and --eligible-only")
    if options.eligible_only and mode not in {"heldout-queue", "heldout-pending"}:
        parser.error("--eligible-only filters only heldout-queue and heldout-pending")
    if options.development_run and not (options.eligible_only or mode in {"check", "freeze-heldout", "heldout-review"}):
        parser.error("--development-run requires an independence check")
    packet, *supplements = (json.loads(path.read_text(encoding="utf-8"))
                            for path in (options.packet, *options.supplement))
    packet = combine_candidates(packet, supplements)
    rows = {case["id"]: row_for(case, packet) for case in packet["cases"]}
    if len(rows) != len(packet["cases"]):
        raise ValueError("Duplicate case IDs in packet")
    seen = set()
    completed = {}
    counts = collections.Counter()
    approvals = {}
    work = collections.defaultdict(list)
    for path in options.submissions:
        seen_in_file = set()
        with path.open(encoding="utf-8-sig", newline="") as stream:
            for entry in csv.DictReader(stream):
                key = entry["id"]
                if key not in rows or key in seen_in_file or any(entry.get(field) != rows[key][field] for field in FIELDS if field not in REVIEW):
                    raise ValueError(f"Unknown, duplicate or changed review row: {key}")
                seen_in_file.add(key)
                seen.add(key)
                if any(field in entry for field in EVIDENCE):
                    refs = json.loads(rows[key]["sources"])
                    if any(entry.get(field) != readable_refs(refs[side]) for field, side in zip(EVIDENCE, ("allowed", "forbidden"))):
                        raise ValueError(f"Changed evidence display: {key}")
                if not any((entry.get(field) or "").strip() for field in (*REVIEW, TIME)):
                    continue
                if key in completed:
                    raise ValueError(f"Multiple completed decisions for {key}")
                seconds = validate_decision(entry)
                completed[key] = entry["decision"]
                group = (entry["split"], entry["language"], entry["scenario"], entry["decision"])
                counts[group] += 1
                timing = {TIME: seconds} if seconds else {}
                if seconds:
                    work[group].append(seconds)
                if entry["decision"] == "approve":
                    approvals[key] = {**{field: entry[field] for field in ("fingerprint", *REVIEW)}, **timing}
    replacements = reviewed_replacements(packet, rows, completed)
    readiness = None
    excluded_rows = set()
    if mode in {"check", "freeze-heldout", "heldout-review"} or options.eligible_only:
        readiness = heldout_readiness(packet, approvals, completed,
                                      diagnostic_sources(options.development_run), replacements)
        excluded_rows.update(readiness["overlap_case_ids"])
        excluded_rows.update(readiness["missing_source_case_ids"])
        excluded_rows.update(readiness["duplicate_question_or_intent_case_ids"])
    if interactive and not readiness["development_sources_declared"]:
        raise ValueError("Independent review requires a declared development source inventory")
    if mode in export_modes or interactive:
        lifecycle = mode.startswith("lifecycle-")
        heldout = mode.startswith("heldout-")
        with_evidence = lifecycle or heldout
        fields = (*CONTEXT, *EVIDENCE, *REVIEW, TIME, "sources") if with_evidence else (*FIELDS, TIME)
        selected = []
        for key, row in rows.items():
            if key in completed or key in excluded_rows or (lifecycle and row["scenario"] not in LIFECYCLE):
                continue
            if heldout and row["split"] != HELDOUT:
                continue
            if options.language and row["language"] != options.language:
                continue
            if options.scenario and row["scenario"] != options.scenario:
                continue
            selected.append(row)
        if options.prioritize_missing or interactive:
            gaps = {(lang, scenario) for lang, state in readiness["by_language"].items()
                    for scenario in state["missing_lifecycle_scenarios"]}
            first_by_gap = {}
            for row in selected:
                group = (row["language"], row["scenario"])
                if group in gaps:
                    first_by_gap.setdefault(group, row)
            priority_ids = {row["id"] for row in first_by_gap.values()}
            selected = [*first_by_gap.values(), *(row for row in selected if row["id"] not in priority_ids)]
        selected = selected[:options.limit]
        if interactive:
            if selected:
                record_review(selected[0], options.review_dir, options.reviewer, options.reviewed_on)
            else:
                print("No eligible review candidates / 確認待ちの適格候補なし / 无待审合格候选")
            return
        if options.format == "markdown":
            for row in selected:
                print(review_card(row))
            return
        writer = csv.DictWriter(sys.stdout, fields, lineterminator="\n")
        writer.writeheader()
        for row in selected:
            if with_evidence:
                refs = json.loads(row["sources"])
                row = {**row, **dict(zip(EVIDENCE, (readable_refs(refs[side]) for side in ("allowed", "forbidden"))))}
            writer.writerow(row)
        return
    if mode == "freeze-heldout":
        if not readiness["ready"]:
            raise ValueError(f"G2 held-out set is not ready: {json.dumps(readiness, ensure_ascii=False)}")
        cases = [{**case, "human_review": approvals[case["id"]]}
                 for case in packet["cases"] if case["split"] == HELDOUT and case["id"] in approvals
                 and case["id"] not in excluded_rows]
        sources = packet["sources"]
        source_keys = set().union(*(case_source_keys(case, sources) for case in cases))
        print(json.dumps({
            "schema": FORMAL_SCHEMA,
            "development_source_inventory": readiness["development_source_inventory"],
            "sources": {key: sources[key] for key in sorted(source_keys)}, "cases": cases,
        }, ensure_ascii=False, indent=2))
        return
    if mode == "freeze":
        by_language = collections.Counter(rows[key]["language"] for key in approvals)
        if any(by_language[lang] < 100 for lang in ("en", "ja", "zh-CN")):
            raise ValueError(f"Need at least 100 approvals per language; found {dict(by_language)}")
        for lang in ("en", "ja", "zh-CN"):
            missing = LIFECYCLE - {rows[key]["scenario"] for key in approvals if rows[key]["language"] == lang}
            if missing:
                raise ValueError(f"Missing approved scenarios for {lang}: {', '.join(sorted(missing))}")
        cases = [{**case, "human_review": approvals[case["id"]]} for case in packet["cases"] if case["id"] in approvals]
        print(json.dumps({
            "schema": "sara.g2-manual-approved/1", "sources": packet["sources"], "cases": cases,
        }, ensure_ascii=False, indent=2))
        return
    groups = []
    for group, count in sorted(counts.items()):
        split, lang, scenario, decision = group
        samples = work[group]
        groups.append({
            "split": split, "language": lang, "scenario": scenario, "decision": decision, "count": count,
            "timed_count": len(samples), "total_active_seconds": sum(samples),
            "median_active_seconds": statistics.median(samples) if samples else None,
        })
    coverage = collections.defaultdict(collections.Counter)
    for key, row in rows.items():
        group = (row["split"], row["language"], row["scenario"])
        coverage[group]["candidates"] += 1
        coverage[group]["reviewed"] += key in completed
        coverage[group]["approved"] += key in approvals
    published_coverage = [
        {"split": split, "language": lang, "scenario": scenario, **values}
        for (split, lang, scenario), values in sorted(coverage.items())
    ]
    approved_by_language = collections.Counter(rows[key]["language"] for key in approvals)
    families = collections.defaultdict(set)
    approved_families = collections.defaultdict(set)
    for case in packet["cases"]:
        split = case["split"]
        families[split].add(case["source_family"])
        if case["id"] in approvals:
            approved_families[split].add(case["source_family"])
    lifecycle_gaps = []
    for split in sorted(families):
        for lang in ("en", "ja", "zh-CN"):
            missing = sorted(
                scenario for scenario in LIFECYCLE
                if not coverage.get((split, lang, scenario), {}).get("approved", 0)
            )
            lifecycle_gaps.append({"split": split, "language": lang, "missing_approved_scenarios": missing})
    print(json.dumps({
        "candidate_count": len(rows),
        "heldout_readiness": readiness,
        "submitted_rows": len(seen),
        "declared_reviews": len(completed),
        "unreviewed_count": len(rows) - len(completed),
        "approved_count": len(approvals),
        "timed_reviews": sum(map(len, work.values())),
        "total_active_seconds": sum(sum(samples) for samples in work.values()),
        "counts": groups,
        "coverage": published_coverage,
        "lifecycle_approval_gaps": lifecycle_gaps,
        "source_family_coverage": [
            {"split": split, "candidates": len(source_families),
             "with_approval": len(approved_families[split])}
            for split, source_families in sorted(families.items())
        ],
        "approval_shortfall_to_100_by_language": {
            lang: max(0, 100 - approved_by_language[lang]) for lang in ("en", "ja", "zh-CN")
        },
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
