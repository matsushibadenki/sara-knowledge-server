"""Export a review queue or validate decisions against the unchanged packet."""
import collections
import csv
import hashlib
import json
import statistics
import sys
from datetime import date
from pathlib import Path

REVIEW = ("reviewer", "reviewed_on", "decision", "rationale")
CONTEXT = ("id", "fingerprint", "language", "split", "scenario", "as_of", "role", "question", "expected")
FIELDS = (*CONTEXT, "sources", *REVIEW)
LIFECYCLE = {"correction", "withdrawal", "conflict", "temporal", "access"}
EVIDENCE = ("evidence_to_show", "evidence_to_exclude")
TIME = "active_seconds"


def readable_refs(refs):
    return "\n".join(f"{ref['url']} — {ref['locator']}" for ref in refs)


def row_for(case, packet):
    content = {key: value for key, value in case.items() if key != "human_review"}
    source = packet["sources"].get(case["source_family"])
    fingerprint = hashlib.sha256(
        json.dumps([content, source], sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()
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


def main():
    mode, path, *args = sys.argv[1:]
    packet = json.loads(Path(path).read_text(encoding="utf-8"))
    rows = {case["id"]: row_for(case, packet) for case in packet["cases"]}
    if len(rows) != len(packet["cases"]):
        raise ValueError("Duplicate case IDs in packet")
    export_modes = {"queue", "lifecycle-queue", "pending", "lifecycle-pending"}
    if not ((mode in {"queue", "lifecycle-queue"} and not args)
            or (mode in {"check", "freeze", "pending", "lifecycle-pending"} and args)):
        raise ValueError(
            "Usage: g2-review.py {queue,lifecycle-queue} PACKET | "
            "{check,freeze,pending,lifecycle-pending} PACKET CSV [CSV ...]"
        )
    seen = set()
    completed = set()
    counts = collections.Counter()
    approvals = {}
    work = collections.defaultdict(list)
    for path in args:
        seen_in_file = set()
        with Path(path).open(encoding="utf-8-sig", newline="") as stream:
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
                completed.add(key)
                if not all((entry.get(field) or "").strip() for field in REVIEW) or entry["decision"] not in ("approve", "revise", "reject"):
                    raise ValueError(f"Invalid or incomplete decision: {key}")
                if date.fromisoformat(entry["reviewed_on"]) > date.today():
                    raise ValueError(f"Review date is in the future: {key}")
                seconds = (entry.get(TIME) or "").strip()
                if entry["scenario"] in LIFECYCLE and not seconds:
                    raise ValueError(f"Missing active review time: {key}")
                if seconds and (not seconds.isascii() or not seconds.isdecimal() or int(seconds) < 1):
                    raise ValueError(f"Review time must be a positive integer in seconds: {key}")
                group = (entry["split"], entry["language"], entry["scenario"], entry["decision"])
                counts[group] += 1
                timing = {TIME: int(seconds)} if seconds else {}
                if seconds:
                    work[group].append(int(seconds))
                if entry["decision"] == "approve":
                    approvals[key] = {**{field: entry[field] for field in ("fingerprint", *REVIEW)}, **timing}
    if mode in export_modes:
        lifecycle = mode.startswith("lifecycle-")
        fields = (*CONTEXT, *EVIDENCE, *REVIEW, TIME, "sources") if lifecycle else (*FIELDS, TIME)
        writer = csv.DictWriter(sys.stdout, fields, lineterminator="\n")
        writer.writeheader()
        for key, row in rows.items():
            if key in completed or (lifecycle and row["scenario"] not in LIFECYCLE):
                continue
            if lifecycle:
                refs = json.loads(row["sources"])
                row = {**row, **dict(zip(EVIDENCE, (readable_refs(refs[side]) for side in ("allowed", "forbidden"))))}
            writer.writerow(row)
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
