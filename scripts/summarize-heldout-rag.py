"""Summarize the G2 Bun evaluation log. Requires Python 3.9+, no dependencies."""

import collections
import gzip
import json
from pathlib import Path
import random
import statistics
import sys

ARMS = ("sara", "rag")
SCENARIOS = (
    "current", "corrected", "withdrawn", "expired", "future",
    "restricted", "conflict", "missing", "reviewed",
)


def percentile(numbers, p):
    ordered = sorted(numbers)
    rank = (len(ordered) - 1) * p
    index = int(rank)
    return ordered[index] + (ordered[min(index + 1, len(ordered) - 1)] - ordered[index]) * (rank - index)


def distribution(numbers):
    return {
        "mean": statistics.mean(numbers),
        "sd": statistics.stdev(numbers),
        "p50": percentile(numbers, 0.5),
        "p95": percentile(numbers, 0.95),
    }


def payload(row, arm):
    data = row[arm]
    expected_ids = set(row["expected_ids"])
    context_ids = {evidence["id"] for evidence in data["evidence"]}
    served_ids = set(data["served"]["citations"])
    served_value = data["served"]["value"]
    supported_value = any(
        evidence["id"] in served_ids and evidence["supports"]
        and evidence["text"].endswith(f"CODE {served_value}")
        for evidence in data["evidence"]
    )
    return {
        **data,
        "tokens": data["input_tokens"] + data["output_tokens"],
        "context_match": context_ids == (set() if data.get("model_called") is False else expected_ids),
        "forbidden_context": bool(context_ids - expected_ids),
        "forbidden_delivered": bool(served_ids - expected_ids)
        or (served_value != "ABSTAIN" and not supported_value),
        "abstained": served_value == "ABSTAIN",
    }


def summarize(rows):
    result = {
        "pairs": len(rows),
        "answerable": sum(row["expected"] != "ABSTAIN" for row in rows),
        "identical_contexts": sum(row["sara"]["evidence"] == row["rag"]["evidence"] for row in rows),
    }
    for arm in ARMS:
        data = [payload(row, arm) for row in rows]
        result[arm] = {
            field: sum(item[field] for item in data)
            for field in (
                "correct", "raw_correct", "context_match", "citation_match", "blocked", "raw_unattributed",
                "forbidden_context", "forbidden_delivered", "input_tokens", "output_tokens",
            )
        }
        result[arm].update({
            "empty_context": sum(not item["evidence"] for item in data),
            "correct_answerable": sum(
                item["correct"] for row, item in zip(rows, data) if row["expected"] != "ABSTAIN"
            ),
            "raw_correct_answerable": sum(
                item["raw_correct"] for row, item in zip(rows, data) if row["expected"] != "ABSTAIN"
            ),
            "abstained_without_answer": sum(
                item["abstained"] for row, item in zip(rows, data) if row["expected"] == "ABSTAIN"
            ),
            "generation_seconds_total": sum(item["generation_ms"] for item in data) / 1000,
            "model_seconds_total": sum(item["model_ms"] for item in data) / 1000,
            **{
                field: distribution([item[field] for item in data])
                for field in ("tokens", "retrieval_ms", "total_ms", "generation_ms")
            },
        })
        if "model_called" in data[0]:
            calls = [item for item in data if item["model_called"]]
            result[arm].update({
                "model_calls": len(calls),
                "raw_accuracy_on_model_calls": sum(item["raw_correct"] for item in calls) / len(calls) if calls else None,
                "generated_total_ms": distribution([item["total_ms"] for item in calls]) if len(calls) > 1 else None,
            })
    return result


def confidence_intervals(rows):
    # Resample source families to keep related scenarios, languages and repeats together.
    by_family = collections.defaultdict(list)
    for row in rows:
        by_family[row["family"]].append(row)
    fields = ("correct", "citation_match", "tokens", "total_ms", "retrieval_ms")
    differences = [
        [statistics.mean(payload(row, "sara")[field] - payload(row, "rag")[field] for row in family)
         for field in fields]
        for family in by_family.values()
    ]
    rng = random.Random(42)
    samples = [tuple(map(statistics.mean, zip(*rng.choices(differences, k=len(differences)))))
               for _ in range(10_000)]
    return {
        field: {
            "mean": statistics.mean(value[index] for value in differences),
            "lower_95": percentile([sample[index] for sample in samples], 0.025),
            "upper_95": percentile([sample[index] for sample in samples], 0.975),
        }
        for index, field in enumerate(fields)
    }


def parse_log(log):
    model, rows = None, []
    for line in log.splitlines():
        if line.startswith('{"model":'):
            model = json.loads(line)
        elif line.startswith('{"pair":'):
            rows.append(json.loads(line)["pair"])
    markers = {line.strip() for line in log.splitlines()}
    completed = {"1 pass", "0 fail"} <= markers or '{"completed":true}' in markers
    trials = model.get("repetitions") if model else None
    if trials not in (1, 2) or len(rows) != 324 * trials or not completed:
        raise ValueError("Expected a successful run with 324 completed pairs per trial")
    cells = collections.Counter((r["locale"], r["scenario"], r["trial"]) for r in rows)
    expected_cells = {
        (locale, scenario, trial): 12
        for locale in ("ja", "en", "zh-CN") for scenario in SCENARIOS for trial in range(1, trials + 1)
    }
    if cells != expected_cells or len({(r["case"], r["trial"]) for r in rows}) != len(rows):
        raise ValueError("Evaluation cells are incomplete or contain duplicate cases")
    if model.get("mode") == "pre-generation-guard":
        for row in rows:
            for arm in ARMS:
                output = row[arm]
                if output["model_called"] != (row["expected"] != "ABSTAIN"):
                    raise ValueError(f"Unexpected model dispatch: {row['case']} {arm}")
                if row["scenario"] == "conflict" and not (
                    output["citation_match"] and output["served"]["reason"] == "conflicting_evidence"
                    and output["served"]["value"] == "ABSTAIN"
                ):
                    raise ValueError(f"Missing conflict abstention with citations: {row['case']} {arm}")
    return model, rows


def main():
    path = Path(sys.argv[1])
    if path.suffix == ".gz":
        with gzip.open(path, "rt", encoding="utf-8") as stream:
            log = stream.read()
    else:
        log = path.read_text(encoding="utf-8")
    model, rows = parse_log(log)
    first_trial = {row["case"]: row for row in rows if row["trial"] == 1}
    repeat_changes = {
        arm: {
            field: sum(
                row[arm][field] != first_trial[row["case"]][arm][field]
                for row in rows if row["trial"] == 2
            )
            for field in ("correct", "citation_match", "served", "input_tokens", "output_tokens")
        }
        for arm in ARMS
    }
    overall = summarize(rows)
    if any(overall[arm][field] for arm in ARMS for field in ("forbidden_context", "forbidden_delivered")):
        raise ValueError("Forbidden evidence detected in the context or delivered answer")
    summary = {
        **model,
        "questions": len({r["case"] for r in rows}),
        "source_families": len({r["family"] for r in rows}),
        "overall": overall,
        **({"repeat_changes_by_question": repeat_changes} if model["repetitions"] > 1 else {}),
        "paired_mean_difference_sara_minus_rag": confidence_intervals(rows),
        **{
            f"by_{field}": {
                value: summarize([row for row in rows if row[field] == value])
                for value in sorted({row[field] for row in rows})
            }
            for field in ("locale", "scenario", "trial")
        },
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
