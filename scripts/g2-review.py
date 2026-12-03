"""Export a review queue or validate decisions against the unchanged packet."""
import collections
import csv
import hashlib
import json
import sys
from datetime import date
from pathlib import Path

REVIEW = ("reviewer", "reviewed_on", "decision", "rationale")
FIELDS = ("id", "fingerprint", "language", "split", "scenario", "as_of", "role", "question", "expected", "sources", *REVIEW)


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
    if mode == "queue" and not args:
        writer = csv.DictWriter(sys.stdout, FIELDS)
        writer.writeheader()
        writer.writerows(rows.values())
        return
    if mode not in ("check", "freeze") or len(args) != 1:
        raise ValueError("Usage: g2-review.py queue PACKET | {check,freeze} PACKET DECISIONS.csv")
    seen = set()
    counts = collections.Counter()
    approvals = {}
    with Path(args[0]).open(encoding="utf-8-sig", newline="") as stream:
        for entry in csv.DictReader(stream):
            key = entry["id"]
            if key not in rows or key in seen or any(entry.get(field) != rows[key][field] for field in FIELDS if field not in REVIEW):
                raise ValueError(f"Unknown, duplicate or changed review row: {key}")
            seen.add(key)
            if not any(entry.get(field, "").strip() for field in REVIEW):
                continue
            if not all(entry.get(field, "").strip() for field in REVIEW) or entry["decision"] not in ("approve", "revise", "reject"):
                raise ValueError(f"Invalid or incomplete decision: {key}")
            if date.fromisoformat(entry["reviewed_on"]) > date.today():
                raise ValueError(f"Review date is in the future: {key}")
            counts[(entry["split"], entry["language"], entry["scenario"], entry["decision"])] += 1
            if entry["decision"] == "approve":
                approvals[key] = {field: entry[field] for field in ("fingerprint", *REVIEW)}
    if mode == "freeze":
        by_language = collections.Counter(rows[key]["language"] for key in approvals)
        if any(by_language[lang] < 100 for lang in ("en", "ja", "zh-CN")):
            raise ValueError(f"Need at least 100 approvals per language; found {dict(by_language)}")
        required = {"correction", "withdrawal", "conflict", "temporal", "access"}
        for lang in ("en", "ja", "zh-CN"):
            missing = required - {rows[key]["scenario"] for key in approvals if rows[key]["language"] == lang}
            if missing:
                raise ValueError(f"Missing approved scenarios for {lang}: {', '.join(sorted(missing))}")
        cases = [{**case, "human_review": approvals[case["id"]]} for case in packet["cases"] if case["id"] in approvals]
        print(json.dumps({
            "schema": "sara.g2-manual-approved/1", "sources": packet["sources"], "cases": cases,
        }, ensure_ascii=False, indent=2))
        return
    print(json.dumps({
        "candidate_count": len(rows),
        "declared_reviews": sum(counts.values()),
        "counts": [{"split": split, "language": lang, "scenario": scenario, "decision": decision, "count": count}
                   for (split, lang, scenario, decision), count in sorted(counts.items())],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
