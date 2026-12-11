# G3 mixed long-document indexing / G3 長文と構造化JSONの混在索引 / G3 长文与结构化 JSON 混合索引

2026-12-11 · PostgreSQL 16 · pgvector 0.8.7 · Bun 1.4.5 · control `53243c1`

## Indexing / 索引登録 / 建立索引

**English.** When the top-level JSON `text` exactly repeats the plain text and the object also contains structured fields, detect the serialized value using the exact JSON field. A unique match permits skipping only windows wholly inside the repeated value. The windows that cross its boundaries retain fields on both sides. A distinct text value or an ambiguous match, such as an identical nested field, uses the full layout. Window and paragraph ordinals stay compatible, so retries add any missing selected chunks to earlier versions. The existing all-mirror optimization still applies to objects containing only `text`.

**日本語。** JSONの最上位の `text` がプレーンテキストと完全に一致し、他の構造化フィールドもある場合に、シリアライズ後の完全なフィールドから複製値の位置を探す。位置が一意に定まる場合だけ、複製値の内部に収まるチャンクを省く。境界をまたぐチャンクは両側のフィールドを保持する。本文が異なる場合や、入れ子にも同一のフィールドがあるなど位置が曖昧な場合は、全体を索引する。従来のチャンク・段落番号を使うため、再登録で足りないチャンクを追加できる。 `text` だけのJSONには従来の最適化を使う。

**简体中文。** 顶层 JSON 的 `text` 与纯文本完全一致，且对象还包含其他结构化字段时，通过完全匹配序列化字段确定重复值的位置。位置唯一时，只省略完整落在重复值内的分块。跨越边界的分块保留两侧字段。正文不同或嵌套对象含有相同字段而无法唯一定位时，为整份内容建立索引。继续使用原有分块及段落编号，可在重试时补充既有版本缺少的分块。仅含 `text` 的 JSON 沿用已有优化。

## Benchmark / 負荷試験 / 负载试验

**English.** The mixed corpus uses the previous nine MDN manual summaries with surrounding common passages and 96 synthetic long-document templates. Records are assigned one of three layouts. These are an exact JSON copy of the body, an exact copy with additional settings, or a distinct JSON text and settings next to the body. The test indexes the manual targets through the API and uses the same encoder to bulk-load the synthetic chunks. Twenty readers run the 18 answerable and six no-answer variants eight times and continue through nine Source corrections in three waves, with ten seconds between waves. [Source inventory](../apps/api/tests/support/g3-long-manual-development-sources.json)

**日本語。** 前回のMDN 9ページの要約に共通段落を加えた文書と、96種類の合成長文を使う。JSONが本文の完全な複製、複製と固有設定の組み合わせ、本文とは異なるテキストと固有設定の3種類を混ぜる。マニュアルはAPIで索引登録し、合成データのチャンクは同じエンコーダーを使って一括投入する。20並行で正解あり18種類と正解なし6種類を各8回照会し、検索を継続しながら3出典ずつ3波で訂正する。波の間隔は10秒。 [出典一覧](../apps/api/tests/support/g3-long-manual-development-sources.json)

**简体中文。** 延用九个 MDN 页面摘要及周围的通用段落，另使用 96 个合成长文模板。三种记录结构分别为 JSON 与正文完全相同、JSON 含正文副本与独立设置，以及 JSON 含不同文字与独立设置。手册通过 API 建立索引，合成分块用相同编码器批量导入。20 个并发读者将 18 种有答案和六种无答案的查询各执行八次，并在三波共九次来源更正期间持续检索，波间隔十秒。 [来源清单](../apps/api/tests/support/g3-long-manual-development-sources.json)

PostgreSQL is pinned to Docker VM CPUs 0–2 and limited to 3 CPUs and 2 GiB. Bun and its in-process client use CPUs 3–4 with 2 CPUs and 1 GiB. Redis uses CPU 5 with 0.5 CPU and 256 MiB. The shared buffer is 256 MiB and the connection pool has ten connections. / PostgreSQLはDocker VMのCPU 0〜2と3 CPU・2 GiB、Bunと同一プロセスの負荷発生側はCPU 3〜4と2 CPU・1 GiB、RedisはCPU 5と0.5 CPU・256 MiBに固定する。共有バッファは256 MiB、接続プールは10。 / PostgreSQL 固定于 Docker 虚拟机 CPU 0–2，上限为 3 CPU、2 GiB。Bun 及进程内客户端固定于 CPU 3–4，上限为 2 CPU、1 GiB。Redis 固定于 CPU 5，上限为 0.5 CPU、256 MiB。共享缓冲为 256 MiB，连接池大小为 10。

Run each arm on a fresh, migrated and seeded development database. The 100,000-Record pair runs control then revised. The 10,000-Record pair reverses that order. / 各条件で新規の開発用DBを作成・移行・seedする。10万件は旧版から新版の順、1万件は新版から旧版の順で実行する。 / 每组使用独立、已迁移并初始化的开发数据库。十万条记录先测旧版再测新版，一万条记录按相反顺序执行。

```sh
RUN_G3_LONG_MANUAL_LOAD=1 G3_MIXED_CONTENT=1 G3_LOAD_SCALE=100000 G3_WAVE_PAUSE_MS=10000 \
  bun test apps/api/tests/g3-long-manual-load.integration.test.js
```

## Results / 測定結果 / 测量结果

| Metric / 指標 / 指标 | 100K control / 10万件・旧版 / 十万・旧版 | 100K revised / 10万件・新版 / 十万・新版 | 10K control / 1万件・旧版 / 一万・旧版 | 10K revised / 1万件・新版 / 一万・新版 |
| --- | ---: | ---: | ---: | ---: |
| Stored chunks / 保存チャンク / 保存分块 | 777,076 | 765,617 | 77,703 | 76,556 |
| Chunk table and indexes / チャンク表と索引 / 分块表及索引 | 1,886.4 MiB | 1,892.2 MiB | 165.0 MiB | 162.8 MiB |
| HNSW index / HNSW索引 / HNSW 索引 | 603.7 MiB | 640.1 MiB | 41.0 MiB | 41.2 MiB |
| First place hits / 首位命中 / 首位命中 | 144/144 | 144/144 | 144/144 | 144/144 |
| No-answer false hits / 正解なしの誤ヒット / 无答案误命中 | 0/48 | 0/48 | 0/48 | 0/48 |
| Search p95 after loading / 投入後の検索p95 / 导入后的检索 p95 | 97.5 ms | 339.3 ms | 51.6 ms | 54.5 ms |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 63.6 ms | 52.9 ms | 51.8 ms | 70.8 ms |
| Index API p95 / 索引APIのp95 / 索引 API p95 | 149.1 ms | 90.4 ms | 29.8 ms | 28.3 ms |
| Index request to visibility p95 / 索引要求から新版取得までのp95 / 索引请求至新版可查 p95 | 197.7 ms | 163.1 ms | 98.1 ms | 83.1 ms |
| Replacements retrieved / 新版取得 / 可检索新版 | 9/9 | 9/9 | 9/9 | 9/9 |
| Stale returns / 旧版返却 / 返回旧版 | 0/8,925 | 0/10,560 | 0/9,870 | 0/9,678 |
| No-answer false hits during corrections / 訂正中の誤ヒット / 更正期间无答案误命中 | 0/1,122 | 0/1,320 | 0/1,240 | 0/1,212 |
| HTTP errors during corrections / 訂正中のHTTPエラー / 更正期间 HTTP 错误 | 0/8,951 | 0/10,580 | 0/9,890 | 0/9,698 |

**English.** The revised 100K run stored 11,459 fewer chunks (1.5%). The 10K run also stored 1.5% fewer. Total allocated storage rose 0.3% at 100K and fell about 1.3% at 10K. The HNSW index grew by 36.4 MiB at 100K. Both revised runs shortened index catch-up p95, measured from the index request through the first confirmed read of the new version. Search p95 moved in different directions by phase and scale. Each size has one pair of runs, and the post-load phase had no separate warm-up. Repeat 100K with fixed warm-up and track HNSW allocation to establish the size and latency effects. Every correction excluded its old version with old chunks still present, before indexing the replacement.

**日本語。** 10万件では11,459チャンク（1.5%）を削減し、1万件でも1.5%減った。合計容量は10万件で0.3%増、1万件で約1.3%減。10万件のHNSW索引は36.4 MiB増えた。索引登録要求から確定検索で新版を初めて取得するまでのp95は両規模で短くなった。検索p95の変化の向きは、規模や計測区間で異なった。各規模で変更前後各1回の比較で、投入後の検索は別途ウォームアップせず測定した。次は10万件でウォームアップ条件とHNSWの容量を記録して反復し、容量と遅延への効果を切り分ける。すべての訂正で、新版の索引登録前に旧チャンクが残っていても旧版は返らなかった。

**简体中文。** 十万条记录减少 11,459 个分块（1.5%），一万条也减少 1.5%。总分配空间在十万条时增加 0.3%，在一万条时下降约 1.3%。十万条试验的 HNSW 索引增加 36.4 MiB。两个规模的索引追赶 p95 均缩短，计时从索引请求到首次确认检索到新版。检索 p95 的变化方向因规模和测量阶段而异。每个规模的新旧版本各运行一次，导入后的检索未单独预热。下一步在十万条记录上固定预热条件并记录 HNSW 容量，重复试验以区分容量与时延的影响。每次更正都在新版建立索引前排除旧版，此时旧分块仍存在。

## Regression and G2 / 回帰試験とG2 / 回归测试和 G2

**English.** A new database test confirms vector retrieval of a value found only in an adjacent structured JSON field after compaction. The existing Observer API, Pro Git and browser API regressions each kept 144/144 first-place hits and zero false hits at 10,000 Records. The standard Bun suite passed 60 tests, targeted database integration passed 15, and G2 review and scoring passed 28. The independent evaluation remains at 324 eligible questions and eight eligible approvals in Japanese. [G2 review status](g2-independent-review-supplement-2026-12-09.md)

**日本語。** 新しいDB統合試験ではチャンク削減後も、隣接する固有のJSONフィールドだけに含まれる根拠をベクトル検索で取得できた。既存のオブザーバーAPI、Pro Git、ブラウザーAPIは1万件で各首位命中144/144、誤ヒット0件。既定Bun試験60件、対象のDB統合試験15件、G2レビュー・採点28件が通過した。G2独立候補は324問、有効な承認は日本語8問。 [G2レビューの状況](g2-independent-review-supplement-2026-12-09.md)

**简体中文。** 新数据库测试确认，压缩后仍可通过向量检索获取仅存在于相邻独立 JSON 字段中的证据。在一万条记录的回归测试中，现有观察器 API、Pro Git 和浏览器 API 的首位命中均保持 144/144，误命中为零。默认 Bun 测试通过 60 项，专项数据库集成通过 15 项，G2 审核与评分通过 28 项。独立评估有 324 道合格候选，符合条件的日语批准为八道。 [G2 审核进展](g2-independent-review-supplement-2026-12-09.md)
