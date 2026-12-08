"""Add conflicting, agreeing, expired and restricted edition overlaps to G2."""
import argparse
import json
from pathlib import Path

WRITE_SERIES = "python312:zipfile:write-entry"
FIRST_OVERLAP = "2025-06-01"
LAST_OVERLAP = "2025-06-14"
EXCLUSIVE_END = "2025-06-15"
REPRINT_START = "2025-07-01"
DISK_TASK = {
    "en": "Add a file from disk to the ZIP archive.",
    "ja": "ディスクのファイルをZIPアーカイブに追加する",
    "zh-CN": "将磁盘中的文件加入 ZIP 归档",
}


def assertion(ref):
    return {**ref, "edition_assertion": {"key": "prescribed-api", "value": ref["documented_symbol"]}}


def write_versions(fixture):
    first = {**fixture["forbidden_sources"][0], "effective_interval": {"from": "2000-01-01", "until": EXCLUSIVE_END}}
    second = fixture["expected_sources"][0]
    reprint = {
        **second, "fixture_record": "C", "fixture_state": f"effective from {REPRINT_START}",
        "effective_interval": {"from": REPRINT_START},
    }
    return [assertion(ref) for ref in (first, second, reprint)]


def extend(packet):
    fixtures, added = [], []
    for row in packet["fixture_cases"]:
        if row["intent"] == WRITE_SERIES:
            first, second, reprint = write_versions(row)
            fixtures.append({**row, "expected_sources": [first, second, reprint], "forbidden_sources": []})
            for label, day, decision, expected, forbidden in (
                ("before", "2025-05-31", "answer", [first], [second, reprint]),
                ("overlap-start", FIRST_OVERLAP, "abstain", [first, second], [reprint]),
                ("overlap-last", LAST_OVERLAP, "abstain", [first, second], [reprint]),
                ("exclusive-end", EXCLUSIVE_END, "answer", [second], [first, reprint]),
                ("agree", REPRINT_START, "answer", [second, reprint], [first]),
                ("denied", FIRST_OVERLAP, "deny", [], [first, second, reprint]),
            ):
                question = row["question"].replace(FIRST_OVERLAP, day, 1)
                if label == "before":
                    from_task = row["question"].split({"en": "Task: ", "ja": "作業内容は「", "zh-CN": "任务为“"}[row["language"]], 1)[1]
                    tail = {"en": "", "ja": "」です。", "zh-CN": "”。"}[row["language"]]
                    question = question.removesuffix(from_task) + DISK_TASK[row["language"]] + tail
                added.append({
                    **row, "id": f"{row['id']}:{label}", "as_of": day, "question": question,
                    "diagnostic_slice": f"edition-{label}", "decision": decision,
                    "answer_reason": "conflicting_evidence" if decision == "abstain" else None,
                    "candidate_answer": expected[0]["documented_symbol"] if decision == "answer" else None,
                    "expected_sources": expected, "forbidden_sources": forbidden,
                    "role": "records-only" if decision == "deny" else row["role"],
                    **({"citation_policy": "one-of"} if label == "agree" else {}),
                })
        elif row.get("edition_series"):
            fixtures.append({**row, "expected_sources": list(map(assertion, row["expected_sources"])),
                             "forbidden_sources": list(map(assertion, row["forbidden_sources"]))})
        else:
            fixtures.append(row)
    cases = [row for row in packet["cases"] if row["intent"] != WRITE_SERIES]
    return {**packet, "cases": cases + added, "fixture_cases": fixtures}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Directory containing series-queries.json")
    folder = parser.parse_args().directory
    packet = json.loads((folder / "series-queries.json").read_text(encoding="utf-8"))
    (folder / "overlap-queries.json").write_text(
        json.dumps(extend(packet), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
