"""Build a fixed G2 prose diagnostic with simulated written operating notes."""
import argparse
import json
from pathlib import Path

LANGUAGES = ("en", "ja", "zh-CN")
QUESTIONS = (
    "Which setting did the applicable operating note prescribe on {day}? Task: {task}.",
    "{day}に適用された運用メモが指定する設定値はどれですか？ 作業内容は「{task}」です。",
    "{day} 当日适用的操作说明指定哪个 设置值？任务为“{task}”。",
)
TASKS = {
    "request-timeout": ("Find the request timeout", "リクエストのタイムアウト", "请求超时时间"),
    "maximum-retries": ("Find the maximum retries", "最大再試行回数", "最大重试次数"),
    "automatic-retry": ("Determine whether automatic retry is enabled", "自動再試行は有効か", "自动重试是否启用"),
}
NOTES = {
    "request-timeout": (
        ("The request timeout is 30 seconds.", "リクエストのタイムアウトは30秒とする。", "请求超时时间为30秒。"),
        ("Set the request timeout to 45000 ms.", "リクエストタイムアウトを45000ミリ秒に設定する。", "请求超时设为45000毫秒。"),
        ("Requests time out after 0.75 minutes.", "リクエストのタイムアウトは45秒です。", "请求超时时间设置为０．７５分钟。"),
        ("If running in staging, the request timeout is 60 seconds.",
         "ステージングの場合、リクエストのタイムアウトは60秒とする。", "如果在测试环境，请求超时时间为60秒。"),
    ),
    "maximum-retries": (
        ("Retry at most 3 times.", "最大再試行回数は3回とする。", "请求最多重试3次。"),
        ("The maximum retries must be 4.", "最大再試行回数は4回です。", "最大重试次数为4次。"),
        ("Requests may be retried up to 4 times.", "再試行の上限を４回に設定する。", "请求至多重试4次。"),
    ),
    "automatic-retry": (
        ("Automatic retries are enabled.", "自動再試行は有効です。", "启用自动重试。"),
        ("Automatic retry is disabled.", "自動再試行を無効にする。", "自动重试已禁用。"),
        ("Do not retry automatically.", "自動再試行を行わない。", "关闭自动重试。"),
    ),
}
VALUES = {
    "request-timeout": ("30000 ms", "45000 ms"),
    "maximum-retries": ("3", "4"),
    "automatic-retry": ("enabled", "disabled"),
}
TIMES = [
    {"from": "2025-05-01", "until": "2025-06-15"}, {"from": "2025-06-01"},
    {"from": "2025-07-01"}, {"from": "2025-08-01"},
]
CONTROLS = {"access", "conflict", "correction", "withdrawal"}
CONTROL_SLICES = {"edition-overlap-start", "edition-agree"}


def build(packet):
    fixtures = list(packet["fixture_cases"])
    cases = [row for row in packet["cases"]
             if (row["scenario"] in CONTROLS and not row.get("diagnostic_slice"))
             or row.get("diagnostic_slice") in CONTROL_SLICES]
    for key, notes in NOTES.items():
        series = f"diagnostic:operations:{key}"
        for index, language in enumerate(LANGUAGES):
            docs = []
            for label, interval, translations in zip("ABCD", TIMES, notes):
                docs.append({
                    "key": series, "url": f"https://example.test/operations/{key}/{label.lower()}",
                    "fixture_record": label, "fixture_state": "approved", "effective_interval": interval,
                    "locator": f"Operating note {label}", "prose": translations[index],
                })
            a, b, c, *conditional = docs
            base = {
                "id": f"{language}:{series}", "intent": series, "language": language,
                "split": "held-out", "scenario": "temporal", "edition_series": series, "human_review": None,
                "role": "records-and-sources", "assertion_key": key,
            }
            conditions = [
                ("conflict", "2025-06-01", "abstain", None, "conflicting_evidence", [a, b], docs[2:]),
                ("agreement", "2025-07-01", "answer", VALUES[key][1], None, [b, c], [a, *conditional]),
            ]
            if conditional:
                conditions += [
                    ("uncertain", "2025-08-01", "abstain", None, "incomplete_evidence", [], [a]),
                    ("old-excluded", "2025-06-15", "answer", VALUES[key][1], None, [b], docs[:1] + docs[2:]),
                    ("restricted", "2025-06-01", "deny", None, "access_denied", [], docs),
                ]
            for label, day, decision, value, reason, expected, forbidden in conditions:
                question = QUESTIONS[index].format(day=day, task=TASKS[key][index])
                cases.append({
                    **base, "id": f"{base['id']}:{label}", "as_of": day, "question": question,
                    "diagnostic_slice": f"prose-{label}", "decision": decision, "answer_reason": reason,
                    "candidate_answer": value, "expected_sources": expected, "forbidden_sources": forbidden,
                    "role": "records-only" if decision == "deny" else base["role"],
                    **({"citation_policy": "one-of"} if label == "agreement" else {}),
                })
            fixtures.append({**base, "question": QUESTIONS[index].format(day="2025-06-01", task=TASKS[key][index]),
                             "expected_sources": docs, "forbidden_sources": []})
    return {**packet, "cases": cases, "fixture_cases": fixtures}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Directory containing overlap-queries.json")
    folder = parser.parse_args().directory
    packet = json.loads((folder / "overlap-queries.json").read_text(encoding="utf-8"))
    (folder / "prose-queries.json").write_text(
        json.dumps(build(packet), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
