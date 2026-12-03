# G3 100k search retest / G3 10万件検索の再計測 / G3 十万条搜索复测

2026-12-04 · [Raw data / 計測値 / 测量数据](g3-search-retest-2026-12-04.json)

| Path / 経路 / 路径 | Previous p95 / 前回 p95 / 上次 p95 | Updated p95 / 改修後 p95 / 改修后 p95 | Timeouts / タイムアウト / 超时 |
| --- | ---: | ---: | ---: |
| Lexical / 字句 / 字面 | 718.67 ms | 330.88 ms | 0/100 → 0/100 |
| Exact-match hybrid / 字句一致ありの併用 / 含字面命中的混合 | 1,274.04 ms | 318.70 ms | 0/100 → 0/100 |
| Vector fallback / ベクトル補完 / 向量补充 | — | 3,901.70 ms | 20/20 → 0/20 |

**English.** Matched the previous 100,000-Record fixture, 20 clients, 512 MiB Docker shared memory, exact queries and typo-only queries. PostgreSQL materializes the versions matched by the literal predicate before joining Record and Source metadata. Vector fallback aggregates chunk scores by version and ranks by the best cosine score after eligibility filtering. Literal results retain precedence. Latency is end-to-end, including connection-pool time. Vector-only requests may exceed the three-second SQL deadline end to end because acquisition and other work are also included.

The two exact-query paths met the development latency and error thresholds in this run. The vector fallback returned HTTP 200 for 20/20 requests, with 0/20 intended titles in the top ten. Its latency and retrieval quality remain G3 gaps. The correction check returned zero forbidden versions while one obsolete chunk was still indexed. The old version was confirmed absent after 10.84 ms, and the replacement vector after 41.71 ms. The revalidation Worker started after 272.64 ms. These are single-run local observations.

**日本語。** 前回と同じ合成Record10万件、20並行、Docker共有メモリ512 MiB、字句一致照会と1文字欠落の照会で再計測した。字句検索では一致した版を先に絞ってからRecord・Sourceに結合する。ベクトル補完は適格なチャンクを版ごとにまとめ、最高コサイン類似度で順位を決める。字句一致を優先する順位規則は維持した。遅延は接続プール待ちを含むため、併用検索のSQL上限3秒と応答時間全体は異なる。

字句一致がある両経路は今回の開発目標を満たした。ベクトル補完は20/20件がHTTP 200だったが、期待文書の上位10件命中は0/20で、遅延と検索品質はG3の残課題。旧チャンク1件が索引に残った状態で旧版の返却は0件。訂正から旧版の除外確認まで10.84 ms、新版ベクトルの確認まで41.71 ms、再検証Workerの開始待ちは272.64 msだった。各値はローカルの1試行。

**简体中文。** 使用与上次相同的十万条合成记录、20并发、512 MiB Docker共享内存、精确查询和删除一个字符的查询。先物化字面命中的版本，再关联记录及来源。向量补充按合格版本聚合分块的最高余弦分数，保留字面匹配优先规则。端到端时延包含连接池等待，因此可能超过三秒的 SQL 超时。

本轮两条精确查询路径达到开发环境的时延与错误率目标。向量补充20/20次返回HTTP 200，目标文档进入前十的次数为0/20，时延与质量仍待改善。旧索引块仍有1条时，未返还旧版。确认旧版排除耗时10.84 ms，新向量可见耗时41.71 ms，复核Worker开始等待为272.64 ms。均为本地单轮测量。

[Protocol / 実行手順 / 执行步骤](g3-search-load-2026-12-04.md#reproduce--再実行--复现)
