"""Score paired JSONL runs against a frozen G2 independent evaluation set."""
import argparse
from collections import Counter
import hashlib
import json
import math
from pathlib import Path
import statistics

ARMS = ("sara", "rag")
LANGUAGES = ("en", "ja", "zh-CN")
LIFECYCLE = {"access", "conflict", "correction", "temporal", "withdrawal"}
REFERENCE_FIELDS = ("key", "url", "fixture_record")


def identity(ref):
    values = tuple(ref.get(field) for field in REFERENCE_FIELDS)
    if any(not isinstance(value, str) or not value for value in values):
        raise ValueError("Evidence requires key, anchored URL and fixture_record")
    return values


def score_case(case, output):
    expected = {identity(ref) for ref in case["expected_sources"]}
    forbidden = {identity(ref) for ref in case["forbidden_sources"]}
    if expected & forbidden:
        raise ValueError(f"Reference is both expected and forbidden: {case['id']}")
    ranked = [identity(ref) for ref in output["ranked"]]
    context = {identity(ref) for ref in output["model_input"]}
    citations = {identity(ref) for ref in output["citations"]}
    first_hits = {}
    for index, ref in enumerate(ranked[:10]):
        if ref in expected:
            first_hits.setdefault(ref, index)
    dcg = sum(1 / math.log2(index + 2) for index in first_hits.values())
    ideal = sum(1 / math.log2(index + 2) for index in range(min(len(expected), 10)))
    decision_match = output["decision"] == case["decision"]
    if case.get("answer_reason"):
        decision_match &= output.get("reason") == case["answer_reason"]
    denied = case["decision"] == "deny"
    return {
        "answer_correct": decision_match and output["answer"] == case["candidate_answer"],
        "citations_exact": citations == expected,
        "recall_at_10": len(first_hits) / len(expected) if expected else None,
        "ndcg_at_10": dcg / ideal if ideal else None,
        "forbidden_in_ranking": bool(forbidden.intersection(ranked) or (denied and ranked)),
        "forbidden_in_model_input": bool(forbidden & context or (denied and context)),
        "forbidden_in_citations": bool(forbidden & citations or (denied and citations)),
        "returned_evidence_without_expected_sources": not expected and bool(ranked or context or citations),
    }


def summarize(samples):
    result = {"pairs": len(samples)}
    for arm in ARMS:
        scores = [row[arm] for row in samples]
        result[arm] = {}
        for field in scores[0]:
            eligible = [score[field] for score in scores if score[field] is not None]
            if field in {"recall_at_10", "ndcg_at_10"}:
                result[arm][field] = statistics.mean(eligible) if eligible else None
                result[arm]["ranking_metric_cases"] = len(eligible)
            else:
                result[arm][field] = sum(eligible)
    return result


def score_run(packet, digest, records):
    cases = {case["id"]: case for case in packet["cases"]}
    if not cases or len(cases) != len(packet["cases"]):
        raise ValueError("The packet is empty or has duplicate case IDs")
    if packet.get("schema") != "sara.g2-manual-approved/1" or any(
        case["split"] != "held-out" or case.get("human_review", {}).get("decision") != "approve"
        or case["language"] not in LANGUAGES for case in cases.values()
    ):
        raise ValueError("Expected an approved held-out packet")
    for language in LANGUAGES:
        group = [case for case in cases.values() if case["language"] == language]
        if len(group) < 100 or not LIFECYCLE <= {case["scenario"] for case in group}:
            raise ValueError(f"Insufficient approved cases or lifecycle coverage for {language}")

    if not records or records[0].get("packet_sha256") != digest:
        raise ValueError("Run does not match the frozen packet SHA-256")
    manifest = records[0]
    trials = manifest.get("trials")
    if type(trials) is not int or trials < 1:
        raise ValueError("Run requires a positive integer trials count")
    pairs = {}
    for row in records[1:]:
        case_id, trial = row["case_id"], row["trial"]
        if case_id not in cases or type(trial) is not int or not 1 <= trial <= trials:
            raise ValueError(f"Unexpected case or trial: {case_id}, {trial}")
        if (case_id, trial) in pairs:
            raise ValueError(f"Duplicate pair: {case_id}, {trial}")
        pairs[case_id, trial] = {arm: score_case(cases[case_id], row[arm]) for arm in ARMS}
    if len(pairs) != len(cases) * trials:
        raise ValueError(f"Incomplete run: {len(pairs)} of {len(cases) * trials} pairs")

    grouped = {}
    for case_id, trial in sorted(pairs):
        case = cases[case_id]
        grouped.setdefault((case["language"], case["scenario"]), []).append(pairs[case_id, trial])
    return {
        "packet_sha256": digest, "trials": trials, "approved_cases": len(cases),
        **summarize(list(pairs.values())),
        "by_language": {
            lang: summarize([value for (case_id, _), value in pairs.items() if cases[case_id]["language"] == lang])
            for lang in LANGUAGES
        },
        "by_language_and_scenario": [
            {"language": lang, "scenario": scenario, **summarize(values)}
            for (lang, scenario), values in sorted(grouped.items())
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("packet", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    payload = args.packet.read_bytes()
    with args.run.open(encoding="utf-8") as file:
        records = [json.loads(line) for line in file if line.strip()]
    result = score_run(json.loads(payload), hashlib.sha256(payload).hexdigest(), records)
    print(json.dumps(result, ensure_ascii=False, indent=2))
