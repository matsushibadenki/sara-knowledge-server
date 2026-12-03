# 固定コーパス検索比較 / Fixed-corpus search comparison / 固定语料检索对比

2026-12-03

🟢 [Done] 隔離PostgreSQLでRecord 6件、日本語・英語・簡体字中国語の照会6件を比較した。各言語で完全一致と誤字を1件ずつ評価。正解が上位5件に入った照会は字句単独が3/6、併用が5/6。併用は日本語・英語の誤字を拾い、中国語の誤字は両方式で取りこぼした。

| 方式 / Method / 方法 | Hit@5 | p50 | p95 |
| --- | ---: | ---: | ---: |
| 字句単独 / Lexical / 字面 | 3/6 | 0.96 ms | 2.01 ms |
| 併用 / Hybrid / 混合 | 5/6 | 1.36 ms | 2.77 ms |

ウォームアップ後に各方式60回。APIのインプロセス呼び出しとDB処理を計測した。小規模合成データによる一回の測定で、ネットワークや本番規模での性能は未評価。隔離DBを準備し、`RUN_SEARCH_BENCHMARK=1 bun test tests/search-benchmark.integration.test.js` を `apps/api` から実行する。

確定Relation検索では出典行・有効性・固定版を一つの条件で照合する。固定版の欠けたEvidence、出典の訂正・撤回の除外をWorkerなしの統合試験で確認した。

English. Hybrid found 5/6 targets versus 3/6 for lexical on the synthetic corpus. Both missed the Chinese typo. Timings cover in-process API and database work only. Confirmed Relations reject missing source revisions.

简体中文。合成语料上的前五命中数为混合检索 5/6、字面检索 3/6。两者均漏掉中文错字。延迟只包含进程内 API 与数据库处理。已确认关系会排除缺少固定来源版本的证据。
