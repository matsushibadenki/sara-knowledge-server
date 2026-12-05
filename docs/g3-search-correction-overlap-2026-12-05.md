# G3 concurrent search and correction / G3 検索と訂正の同時負荷 / G3 检索与更正并发

2026-12-05 · [Measurements / 計測データ / 测量数据](g3-search-correction-overlap-2026-12-05.json)

| Records / レコード数 / 记录数 | Lexical / 字句 / 字面 | Hybrid / 併用 / 混合 | Typo / 欠字 / 缺字 | Successful guarded reads / 訂正後の監視成功 / 更正后监测成功 | Sampled backlog peak / 観測最大滞留 / 采样积压峰值 | Job wait p95 / 開始待ち / 任务等待 | Replacement p95 / 新版確認 / 新版可见 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 81/81 (5009 ms) | 80/81 (2532 ms) | 81/81 (7141 ms) | 148 | 0 | 422 ms | 20533 ms |
| 100,000 | 46/46 (560 ms) | 46/46 (549 ms) | 50/50 (1016 ms) | 78 | 4 | 188 ms | 3712 ms |

**English.** Each scale used 20 concurrent readers during 12 Source corrections, Worker revalidation, and the explicit republish and index phase. The synthetic mix rotated canary lexical/hybrid probes, standard lexical/hybrid queries, and missing-character identifier queries. Search columns show HTTP 200 counts and successful-response p95. Correlated canary reads started after the correction API returned success. All guarded successes excluded the old version, including the per-Source checks that verified an obsolete index chunk remained. The Worker returned all 12 verified Relations to candidate status in both runs. Job wait and replacement p95 are maxima over 12 observations. Replacement time includes the barrier before approval and indexing. The backlog is a sampled peak with a nominal 50 ms interval. These runs provide a reproducible overlap fixture. Traffic distribution and repeated measurements for a production SLO remain open.

**日本語。** 各規模で12出典の訂正、Worker再検証、新版の再承認・索引登録を進める間、20並行で検索した。監視用の字句・併用検索、通常の字句・併用検索、識別子の欠字照会を順番に混ぜた。表の検索列にはHTTP 200件数と成功応答のp95を示す。監視照会は訂正APIの成功後に開始した場合を集計し、成功した全件で旧版返却は0件だった。出典ごとの検査でも、旧チャンクが残ったまま旧版を除外した。両規模でWorkerが検証済みRelationを12件すべて候補に戻した。開始待ちと新版確認のp95は12標本の最大値。新版確認には全件の旧版除外とWorker処理を待つ時間を含む。滞留のピークは公称50 ms間隔で観測した最大値。実運用の照会分布とSLO判定のための反復計測は継続課題。

**简体中文。** 每个规模使用 20 个并发读请求执行方，同时更正 12 个来源，运行 Worker 重新验证，并显式重新批准与建立索引。合成流量轮换监测用字面和混合查询、普通字面和混合查询以及标识符缺字查询。表中检索列列出 HTTP 200 次数及成功响应的 p95。监测统计只包含更正 API 成功之后开始的查询，成功响应均排除了旧版。逐来源检查也确认旧分块仍在时已排除旧版。两轮 Worker 均将全部 12 个已验证关系恢复为候选。任务等待和新版可见 p95 是 12 个观测值中的最大值。确认新版包含等待全部旧版排除及 Worker 检查的时间。积压峰值按名义 50 毫秒间隔采样。真实流量分布以及用于生产 SLO 的重复测量仍待完成。

Use the isolated PostgreSQL, Redis, and Worker setup from the [search load protocol](g3-search-load-2026-12-04.md#reproduce--再実行--复现).

```sh
RUN_G3_SEARCH_LOAD=1 G3_OVERLAP_SEARCH=1 bun test apps/api/tests/g3-search-load.integration.test.js
RUN_G3_SEARCH_LOAD=1 G3_OVERLAP_SEARCH=1 G3_LOAD_SCALE=100000 bun test apps/api/tests/g3-search-load.integration.test.js
```
