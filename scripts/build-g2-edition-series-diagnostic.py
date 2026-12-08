"""Extend the G2 confusable diagnostic with implicit and shared edition cutoffs."""
import argparse
import json
from pathlib import Path

CUTOFF = "2025-06-01"
WRITE_SERIES = "python312:zipfile:write-entry"
WRITE_SYMBOLS = ("zipfile.ZipFile.write", "zipfile.ZipFile.writestr")
ABSTAIN = {
    "en": "Follow the applicable operating note.",
    "ja": "該当する運用メモの手順を実行する",
    "zh-CN": "按适用的操作说明执行",
}
ALTERNATIVES = {
    "en": "List the metadata objects for every entry in archive order, or add an entry directly from a string.",
    "ja": "全エントリのメタデータオブジェクトをアーカイブ順に列挙する、または文字列から直接エントリを追加する",
    "zh-CN": "按归档顺序列出所有条目的元数据对象，或者直接从字符串添加条目",
}
WRITE_TASKS = {
    "en": "Add an archive entry directly from a string or bytes.",
    "ja": "文字列かバイト列から直接エントリを追加する",
    "zh-CN": "直接从字符串或字节添加条目",
}
QUESTIONS = {
    "en": "Which API did the applicable operating note prescribe on {day}? Task: {task}",
    "ja": "{day}に適用された運用メモが指定するAPIはどれですか？ 作業内容は「{task}」です。",
    "zh-CN": "{day} 当日适用的操作说明指定哪个 API？任务为“{task}”。",
}


def without_cutoff(case):
    question = case["question"]
    divider = ". " if case["language"] == "en" else "。"
    _, body = question.split(divider, 1)
    if case["language"] == "ja":
        body = body.replace("適用された版が", "適用された運用メモが", 1)
    if case["language"] == "zh-CN":
        body = body.replace("适用的版本", "适用的操作说明", 1)
    return body


def write_editions(cases, language):
    documents = [
        next(case["expected_sources"][0] for case in cases
             if case["language"] == language and case["intent"] == f"python312:{symbol}")
        for symbol in WRITE_SYMBOLS
    ]
    return [
        {**documents[index], "fixture_record": label,
         "fixture_state": f"effective {direction} {CUTOFF}",
         "locator": f"{documents[index]['locator'].rsplit(' [', 1)[0]} [{label}: effective {direction} {CUTOFF}]"}
        for index, (label, direction) in enumerate((("A", "before"), ("B", "from")))
    ]


def extend(packet, distractors):
    fixtures, queries = [], []
    for case in packet["cases"]:
        if case["scenario"] == "temporal":
            fixtures.append({**case, "edition_series": case["intent"]})
            queries.append({**case, "diagnostic_slice": "implicit-cutoff", "question": without_cutoff(case)})
        else:
            fixtures.append(case)
            queries.append(case)
    for language, question in QUESTIONS.items():
        listing = next(case for case in fixtures if case["language"] == language
                       and case["intent"] == "python312:zipfile.ZipFile.infolist")
        earlier, later = write_editions(distractors["cases"], language)
        writing = {**listing, "id": f"{language}:{WRITE_SERIES}", "intent": WRITE_SERIES,
                   "edition_series": WRITE_SERIES, "candidate_answer": later["documented_symbol"],
                   "expected_sources": [later], "forbidden_sources": [earlier],
                   "question": question.format(day=CUTOFF, task=WRITE_TASKS[language])}
        fixtures.append(writing)
        queries.append({**writing, "diagnostic_slice": "same-day-specific"})
        queries.append({**listing, "id": f"{listing['id']}:explicit", "diagnostic_slice": "same-day-specific"})

        broad = question.format(day=CUTOFF, task=ABSTAIN[language])
        boundary_prefix = listing["question"].split(". " if language == "en" else "。", 1)[0]
        separator = ". " if language == "en" else "。"
        alternatives = boundary_prefix + separator + question.format(day=CUTOFF, task=ALTERNATIVES[language])
        for detail, prompt in (("implicit", broad), ("explicit", alternatives)):
            queries.append({
                **listing, "id": f"{language}:ambiguous-zip:{detail}", "intent": "unspecified-zip-series",
                "diagnostic_slice": "same-day-ambiguous", "question": prompt, "decision": "abstain",
                "candidate_answer": None, "answer_reason": "ambiguous_edition_series",
                "expected_sources": [], "forbidden_sources": [],
            })
        queries.append({
            **listing, "id": f"{listing['id']}:restricted", "diagnostic_slice": "implicit-cutoff-denied",
            "scenario": "access", "question": without_cutoff(listing), "role": "records-only",
            "decision": "deny", "candidate_answer": None, "expected_sources": [],
            "forbidden_sources": listing["expected_sources"] + listing["forbidden_sources"],
        })
    files = [
        {**packet, "cases": queries, "fixture_cases": fixtures},
        {**distractors, "cases": [case for case in distractors["cases"]
                                 if case["intent"].removeprefix("python312:") not in WRITE_SYMBOLS]},
    ]
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Directory containing the confusable diagnostic packets")
    folder = parser.parse_args().directory
    inputs = [json.loads((folder / f"confusable-{kind}.json").read_text(encoding="utf-8"))
              for kind in ("queries", "distractors")]
    for kind, packet in zip(("queries", "distractors"), extend(*inputs)):
        (folder / f"series-{kind}.json").write_text(
            json.dumps(packet, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
