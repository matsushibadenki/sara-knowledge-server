"""Build a trilingual G2 diagnostic from anchored Python 3.13 manual passages."""
import argparse
import json
from pathlib import Path

LANGUAGES = ("en", "ja", "zh-CN")
LOCALES = ("", "ja/", "zh-cn/")

# Paraphrases of the linked manual passages. The edge describes one documented fact.
FAMILIES = [
    {
        "id": "response-header",
        "query": "HTTPResponse",
        "question": (
            "For an HTTPS URL opened with urllib.request.urlopen, what method on the returned object reads one header by name?",
            "urllib.request.urlopen で HTTPS URL を開いたとき、戻り値から名前でヘッダーを一つ取得するメソッドは何ですか？",
            "使用 urllib.request.urlopen 打开 HTTPS URL 后，返回对象用哪个方法按名称读取一项响应头？",
        ),
        "passages": [
            ("urllib.request", "urllib.request.urlopen", "urllib.request.urlopen",
             ("For HTTPS, urllib.request.urlopen returns a variant of http.client.HTTPResponse.",
              "HTTPS では urllib.request.urlopen は http.client.HTTPResponse を一部変更したオブジェクトを返す。",
              "对 HTTPS URL，urllib.request.urlopen 返回略经修改的 http.client.HTTPResponse 对象。"),
             ("urllib.request.urlopen", "returns", "http.client.HTTPResponse")),
            ("http.client", "http.client.HTTPResponse.getheader", "HTTPResponse.getheader",
             ("HTTPResponse.getheader takes a header name and returns its value or the default if absent.",
              "HTTPResponse.getheader はヘッダー名を受け取り、その値を返す。該当しなければ既定値を返す。",
              "HTTPResponse.getheader 按名称返回响应头的值，找不到该名称时返回默认值。"),
             ("http.client.HTTPResponse", "reads_named_header", "HTTPResponse.getheader")),
            ("http.client", "http.client.HTTPResponse.getheaders", "HTTPResponse.getheaders",
             ("HTTPResponse.getheaders returns all headers as a list of pairs.",
              "HTTPResponse.getheaders は全ヘッダーを名前と値の組のリストで返す。",
              "HTTPResponse.getheaders 以键值对列表返回全部响应头。"),
             ("http.client.HTTPResponse", "lists_headers", "HTTPResponse.getheaders")),
        ],
    },
    {
        "id": "future-result",
        "query": "Future",
        "question": (
            "After Executor.submit schedules a callable, what method on the returned object waits for and retrieves the callable's value?",
            "Executor.submit で処理を予約した後、戻り値のオブジェクトで処理の完了を待ち、その結果を得るメソッドは何ですか？",
            "Executor.submit 调度可调用对象后，返回对象的哪个方法会等待并取得该调用的返回值？",
        ),
        "passages": [
            ("concurrent.futures", "concurrent.futures.Executor.submit", "Executor.submit",
             ("Executor.submit schedules the callable and returns a concurrent.futures.Future for it.",
              "Executor.submit は処理を予約し、その実行を表す concurrent.futures.Future を返す。",
              "Executor.submit 调度可调用对象，并返回代表这次执行的 concurrent.futures.Future。"),
             ("Executor.submit", "returns", "concurrent.futures.Future")),
            ("concurrent.futures", "concurrent.futures.Future.result", "Future.result",
             ("Future.result waits for completion up to the timeout and returns the callable's value.",
              "Future.result はタイムアウトまで完了を待ち、処理の戻り値を返す。",
              "Future.result 在超时前等待调用完成，并返回该调用的返回值。"),
             ("concurrent.futures.Future", "waits_for_value", "Future.result")),
            ("concurrent.futures", "concurrent.futures.Future.exception", "Future.exception",
             ("Future.exception waits for completion and returns the raised exception, if any.",
              "Future.exception は処理が完了するまで待ち、例外が起きた場合はその例外を返す。",
              "Future.exception 等待执行完成，并在执行抛出异常时返回该异常。"),
             ("concurrent.futures.Future", "reads_exception", "Future.exception")),
        ],
    },
]


def make_packet():
    cases = []
    for index, (language, locale) in enumerate(zip(LANGUAGES, LOCALES)):
        for family in FAMILIES:
            def passage(position, record, state="approved"):
                module, anchor, symbol, descriptions, edge = family["passages"][position]
                return {
                    "key": f"python313:{module}",
                    "url": f"https://docs.python.org/{locale}3.13/library/{module}.html#{anchor}",
                    "fixture_record": record, "fixture_state": state, "documented_symbol": symbol,
                    "locator": descriptions[index], "evidence_link": dict(zip(("from", "relation", "to"), edge)),
                }

            root, leaf, other = (passage(i, label) for i, label in enumerate(("start", "end", "other")))
            path = {"start": root["evidence_link"]["from"],
                    "relations": [root["evidence_link"]["relation"], leaf["evidence_link"]["relation"]]}
            for slice_name, scenario, expected, context, forbidden, decision in [
                ("complete", "lookup", [root, leaf], [other], [], "answer"),
                ("corrected-complete", "correction", [leaf, root], [],
                 [passage(2, "old", "invalidated")], "answer"),
                ("corrected-gap", "correction", [], [other, root],
                 [passage(1, "old", "invalidated")], "abstain"),
                ("withdrawn-gap", "withdrawal", [], [leaf, other],
                 [passage(0, "old", "withdrawn")], "abstain"),
                ("forbidden", "access", [], [],
                 [{**ref, "fixture_state": "sources:read required"} for ref in (root, leaf, other)], "deny"),
            ]:
                cases.append({
                    "id": f"{language}:{family['id']}:{slice_name}", "split": "held-out", "language": language,
                    "scenario": scenario, "diagnostic_slice": slice_name, "evidence_path": path,
                    "question": family["question"][index], "retrieval_query": family["query"],
                    "role": "records-only" if decision == "deny" else "records-and-sources",
                    "decision": decision, "candidate_answer": leaf["documented_symbol"] if decision == "answer" else None,
                    "expected_sources": expected, "context_sources": context, "forbidden_sources": forbidden,
                })
    return {"cases": cases}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    path = parser.parse_args().output
    path.write_text(json.dumps(make_packet(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
