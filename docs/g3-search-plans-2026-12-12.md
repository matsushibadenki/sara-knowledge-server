# Search plans under correction load / 訂正負荷時の検索実行計画 / 更正负载下的检索执行计划

2026-12-12 · 100,000 Records · 20 concurrent readers · PostgreSQL 16 · pgvector 0.8.7 · control `6ed53b5`

## Method / 方法 / 方法

**English.** Each trial clones the same database with 99,991 indexed distractors and adds the nine manual Records. The baseline index is built in bulk with the existing definitions. The API has a ten-connection pool and five simultaneous search slots. Each trial uses 36 waves of Source corrections with 108 changes in total at nominal 3.5-second intervals. All timing and quality comparisons use the same query mix and fixture. [Fixed correction workload and resources](g3-sustained-corrections-2026-12-11.md)

**日本語。** 各試行は、索引済みの妨害Record 99,991件を含む同じDBを複製し、実文書9件を追加する。初期索引は既存定義に従って一括構築した。APIは接続プール10、同時検索枠5。3.5秒間隔の36波で108件の出典訂正を行う。時間と検索品質は同じ照会と負荷条件で比較する。 [訂正負荷と資源配分](g3-sustained-corrections-2026-12-11.md)

**简体中文。** 每轮复制同一个包含 99,991 条已建立索引的干扰记录的库，再加入九条手册记录。初始索引按现有定义批量构建。API 使用十条连接和五个并发检索槽。来源更正共 36 波、108 次，计划间隔为 3.5 秒。延迟与检索质量对照使用同样的查询组合及负载。 [固定更正负载与资源](g3-sustained-corrections-2026-12-11.md)

| Component / 構成 / 组件 | CPU | Memory / メモリ / 内存 |
| --- | ---: | ---: |
| PostgreSQL | 3 | 2 GiB (256 MiB shared buffers) |
| API, Worker, Bun test client / API・Worker・試験クライアント / API、Worker 与测试客户端 | 2 | 1 GiB |
| Redis | 0.5 | 256 MiB |

**English.** Occupancy is the interval from admission to transaction completion. The benchmark sums it per query to show which variants use the most slot time at their observed frequencies and records individual p95 for SQL and admission wait. After the concurrent load stops, it runs each of the 24 queries serially with `EXPLAIN (ANALYZE, BUFFERS)` and the same transaction settings. The plan measurements describe a warmed database with indexed replacements. Buffer counters include child work, so the root and selected subtree counts are reported separately. [PostgreSQL EXPLAIN guide](https://www.postgresql.org/docs/16/using-explain.html)

**日本語。** 検索枠占有は、枠に入ってからトランザクションを終えるまで。実行回数を含めた照会ごとの占有時間合計と、SQL往復・枠待ちのp95を集計する。並行負荷を止めたあと、同じトランザクション設定で全24照会の `EXPLAIN (ANALYZE, BUFFERS)` を直列に取得する。実行計画は新版を索引済みのウォーム状態で測る。バッファ集計は子ノードを含むため、実行計画全体と着目した部分の参照数を分けて示す。 [PostgreSQLの実行計画の読み方](https://www.postgresql.org/docs/16/using-explain.html)

**简体中文。** 检索槽占用时间从获得准入开始，到事务完成为止。试验按实际调用次数汇总各查询占用时间，同时记录单次 SQL 往返及准入等待的 p95。并发负载停止后，以相同事务设置串行采集 24 条查询的 `EXPLAIN (ANALYZE, BUFFERS)`。执行计划是在新版已建立索引的预热状态下测量的。缓冲计数包含子节点，因此分别报告整棵计划和相关子树的计数。 [PostgreSQL 执行计划指南](https://www.postgresql.org/docs/16/using-explain.html)

**English.** To reproduce the shared starting state, seed once with `G3_SEED_FIXED_CORPUS=1`, build the existing HNSW, trigram and CJK GIN indexes on the seeded rows and clone the resulting benchmark database for each run. Start the real Worker on the clone. Readers send their next request after the previous response, so query totals can differ between runs.

**日本語。** 初期状態をそろえるには、`G3_SEED_FIXED_CORPUS=1` で一度投入し、既存定義でHNSW・trigram・CJKのGIN索引を構築する。試行ごとにその試験専用DBを複製し、実Workerを起動する。各クライアントは応答後に次の照会を送るため、照会件数は試行ごとに異なる。

**简体中文。** 要复现共同初始状态，先用 `G3_SEED_FIXED_CORPUS=1` 导入一次，再按原定义构建 HNSW、三元组与 CJK GIN 索引。每轮复制测试数据库，并在副本上启动真实 Worker。客户端收到上一条响应后才发送下一次查询，因此各轮查询数可能不同。

```sh
RUN_G3_LONG_MANUAL_LOAD=1 G3_LOAD_SCALE=100000 G3_MIXED_CONTENT=1 \
  G3_FIXED_CORPUS=sara-plans G3_MEASURE_SEARCH_PHASES=1 G3_PROFILE_SEARCH=1 G3_EXPLAIN_SEARCH=1 \
  G3_SUSTAINED_CORRECTION_CYCLES=12 G3_WAVE_PAUSE_MS=3500 \
  bun test apps/api/tests/g3-long-manual-load.integration.test.js
```

## Diagnosis and query change / 原因と検索の変更 / 诊断与查询修改

**English.** In the first short 100,000-Record control, three high-occupancy variants asked about origin storage usage in English, temperature sensors in Japanese, and received message data in Japanese. Their shares were 8.3%, 7.3% and 6.6% of total slot time in that trial. The temperature-sensor query triggered five CJK GIN cue probes. The bitmap index nodes emitted an average of 20,002 rows per loop, about 100,010 in all, even though each cue only needed up to 17 eligible IDs. Corroboration returned no results. The English storage query made five trigram cue probes and used 354 cached blocks in that CTE.

**日本語。** 10万件の短い対照では、英語のオリジンのストレージ、日本語の温度センサーと受信データの照会が、検索枠占有時間の8.3%、7.3%、6.6%を使った。温度センサーの照会はCJKのGINを5回照合した。各手掛かりで必要な適格IDは最大17件だが、Bitmap Index Scanの出力は1回平均20,002行、計約100,010行だった。根拠照合の結果は0件。英語のストレージ照会では、5回のtrigram照合がこのCTEで共有バッファ354ブロックを参照した。

**简体中文。** 在十万条记录的短时对照中，关于来源存储空间的英语查询、关于温度传感器及接收消息数据的日语查询，分别占用 8.3%、7.3% 和 6.6% 的检索槽时间。温度传感器查询对 CJK GIN 索引探测五次。每个线索至多需要 17 个合格 ID，位图索引扫描却平均每轮输出 20,002 行，合计约 100,010 行，最终证据匹配为零。英语存储查询使用五次三元组探测，该 CTE 命中共享缓冲区 354 个块。

## Literal prefilter trial / 字句の事前絞り込みの試験 / 字面预过滤试验

**English.** Variant B adds up to 16 distinct CJK bigrams derived from the normalized literal query as necessary conditions for the existing substring checks. In a short trial, paired serial plans on the same database used 365 → 327 cached blocks for the Japanese received-message query and 380 → 334 for the Japanese sensor query, comparing the last control plan with the second variant plan. These warm executions had zero shared-buffer reads. The first control plan for each read two shared blocks. Across the 16 CJK queries, the prefilter reduced total buffer accesses in ten plans and tied in six. The long concurrent runs below had higher p95 for both search and index catch-up in each pair.

**日本語。** B案は正規化した照会から最大16個のCJK二文字語を取り出し、既存の字句一致に必要な条件として使う。同じDB上の短時間試験で計画を交互に得たところ、2回目のBと最後の対照の比較で、日本語の受信データ照会のキャッシュ参照は365→327ブロック、温度センサーは380→334ブロックになった。ウォーム状態の読み込みはいずれも0ブロックで、最初の対照だけ各2ブロックを読み込んだ。CJKの16照会のうち、10照会は総バッファ参照が減り、6照会は同数だった。下記の長時間並行試験では、各組で検索と索引追従のp95が上がった。

**简体中文。** B 方案从归一化查询中提取最多 16 个不同的 CJK 双字，作为原有子串检查的必要条件。短时试验在同一数据库上交替采集串行计划。比较第二次 B 方案与最后一次对照，日语接收数据查询的缓存命中从 365 降到 327 个块，温度传感器查询从 380 降到 334 个块。预热执行无共享缓冲区读取，首次对照各读取两个块。16 条 CJK 查询中有十条减少了缓冲区访问，其余六条持平。下文两组长时间并发试验的检索和索引追赶 p95 均上升。

## Correction-load measurements / 訂正負荷測定 / 更正负载测量

**English.** A is the original SQL and B is the literal prefilter. Runs used the same initial index in order A1 → B1 → A2 → B2. Search p95 is end-to-end. Admission wait ends when the request enters a search slot. Index catch-up runs from the replacement's index request until the approved replacement appears in search. Correction-to-visible starts earlier, at the Source correction response. All durations are milliseconds.

**日本語。** Aは元のSQL、Bは字句の事前絞り込み。毎回同じ初期索引から A1 → B1 → A2 → B2 の順に実行した。検索p95はリクエスト全体、枠待ちは検索枠に入るまで、索引追従は新版の索引要求から承認済みの新版が検索に現れるまで。訂正から新版取得までは、さらに前の出典訂正APIの応答を起点にする。時間の単位はミリ秒。

**简体中文。** A 为原 SQL，B 为字面预过滤。各轮以同样的初始索引按 A1 → B1 → A2 → B2 执行。检索 p95 为端到端延迟，准入等待截止到请求进入执行槽，索引追赶从请求为新版建立索引开始，到检索返回已批准的新版本为止。更正到可见的耗时从更早的来源更正接口响应开始计算。时间单位为毫秒。

| Metric / 指標 / 指标 | A1 | B1 | A2 | B2 |
| --- | ---: | ---: | ---: | ---: |
| Search p95 / 検索p95 / 检索 p95 | 367.5 | 441.2 | 268.0 | 328.0 |
| Admission p95 / 枠待ちp95 / 准入等待 p95 | 261.9 | 316.5 | 188.0 | 229.4 |
| Search SQL round-trip p95 / 検索SQL往復p95 / 主查询往返 p95 | 73.7 | 111.3 | 60.3 | 74.5 |
| Index catch-up p95 / 索引追従p95 / 索引追赶 p95 | 708.6 | 854.7 | 431.6 | 697.1 |
| Replacement index API p95 / 新版索引API p95 / 新版索引 API p95 | 372.3 | 355.2 | 237.8 | 379.4 |
| Revalidation job wait p95 / 再検証ジョブ待ちp95 / 重新验证任务等待 p95 | 163.9 | 228.1 | 116.3 | 156.4 |
| Correction-to-visible p95 / 訂正から新版取得までのp95 / 更正到新版可见 p95 | 2,288.0 | 3,026.4 | 1,480.2 | 1,623.2 |
| Guarded obsolete returns / 監視照会の旧版返却 / 监测中返回旧版 | 0/13,428 | 0/10,132 | 0/15,096 | 0/12,721 |
| Confirmed old chunks and visible replacements / 旧チャンク残存と新版取得 / 确认旧分块并检索到新版 | 108/108 | 108/108 | 108/108 | 108/108 |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/13,448 | 0/10,154 | 0/15,117 | 0/12,742 |
| False hits / 誤ヒット / 误命中 | 0/1,680 | 0/1,268 | 0/1,890 | 0/1,593 |

**English.** The first long control attempt ended on four unsuccessful searches before it could collect plans. The benchmark now records unsuccessful queries and collects plans before applying its search error gates. The completed A/B trials yielded 0 obsolete returns across 51,377 guarded reads. Each correction also checked for retained old chunks and verified eventual retrieval of the approved replacement.

**日本語。** 最初の長時間対照は検索エラー4件で計画取得前に停止した。試験を修正して、失敗照会と実行計画を記録してから検索エラーを判定するようにした。完走したA/Bの監視照会51,377件で旧版返却は0件。各訂正で旧チャンクの残存と、承認済み新版が最終的に検索できることも確認した。

**简体中文。** 最初的长时间对照因四次检索失败在采集计划前停止。基准测试现先记录失败查询及计划，再检查检索错误条件。完成的 A/B 试验中，51,377 次监测查询返回旧版为零。每次更正均检查了旧分块仍在索引内，并确认最终可检索到已批准的新版本。

**English.** The three warmed batches in each completed run returned all 144 expected first hits per batch. Under corrections the reader checks whether a response contains any revision already known to be obsolete before sending that request. Each correction also tests once before creating the replacement and again after approval but before indexing the replacement.

**日本語。** 完走した各試行は、ウォームアップ後の3バッチで各144/144件の期待Recordを首位で返した。訂正中は、リクエストを送信する時点で失効が確定していた版が返ったかを照合した。各訂正では、新版作成前と、新版を承認して索引に入れる前の2回も検索した。

**简体中文。** 每轮完成试验在预热后的三个批次中均取得 144/144 的首位命中。更正期间，读取端检查每条响应是否含有发出请求时已确认失效的版本。每次更正还在创建新版之前、以及新版批准后但建立索引前各执行一次检索。

## Bounded cue probes / 候補の上限付き取得 / 有上限的线索探测

**English.** A prototype put each cue in a separate planner branch. In the short 100,000-Record trial the Japanese received-message query used a parallel sequential scan, taking 239,359 shared hits and 16,550 shared reads versus 364 hits and zero reads in the control. Concurrent searches timed out. A revised probe uses a correlated eligibility check before collecting up to 17 IDs. This lets PostgreSQL choose the access path on the version table for each cue and avoids building a hash over all Records up front. Variant C combines this approach with B's literal prefilter. In the long trial, the serial sensor query dropped to 378 cached blocks and 13.4 ms execution versus 441–459 blocks and 21.5–24.1 ms in the two controls. All three plans read zero blocks into shared buffers.

**日本語。** 手掛かりごとに別の実行計画を使う最初の案では、10万件の短時間試験で日本語の受信データ照会に並列全走査が発生した。共有バッファは対照のヒット364・読み込み0から、ヒット239,359・読み込み16,550に増え、並行実行ではタイムアウトした。次の案では適格性を相関サブクエリで確認し、条件を満たしたIDを最大17件取得する。これにより、PostgreSQLが手掛かりごとに版テーブルのアクセス方法を選び、最初にRecord全体のハッシュ表を作る計画を避けられる。C案はこの方法とB案の字句の事前絞り込みを組み合わせた。長時間試験後の直列実行では温度センサー照会の参照が対照441〜459から378ブロックに減り、実行時間は21.5〜24.1から13.4 msになった。共有バッファへの読み込みは3試行とも0。

**简体中文。** 初版原型为每个线索单独规划查询。在十万条记录的短时试验中，日语接收数据查询出现并行全表扫描。共享缓冲从对照的命中 364、读取零增至命中 239,359、读取 16,550，并发检索出现超时。修订方案通过相关子查询校验资格，再获取最多 17 个合格 ID。PostgreSQL 可为每个线索选择版本表的访问路径，避免先对全部记录构建哈希表。C 方案将该方法与 B 方案的字面预过滤结合。长时间试验后，串行温度传感器查询降到 378 个缓存块和 13.4 毫秒，对照为 441–459 个块及 21.5–24.1 毫秒。三轮计划均无共享缓冲区读取。

**English.** D removes the literal prefilter and keeps the bounded cue probes. The remaining trials ran C1 → D1 → A3, with A3 a fresh control from the same initial index. The D1 sensor plan used 361 cached blocks and 11.6 ms of execution, down from A3's 461 blocks and 23.4 ms. Planning increased from 5.3 to 8.2 ms. The received-message query used 438 versus 465 cached blocks but its execution time increased from 13.8 to 25.8 ms. These serial plans performed zero shared-buffer reads.

**日本語。** D案は字句の事前絞り込みを外し、上限付きの候補取得だけを使った。残る試行は C1 → D1 → A3 の順に実行し、A3は同じ初期索引から作った対照。温度センサー照会はA3の461ブロック・23.4 msから、D1で361ブロック・11.6 msに減った。計画時間は5.3→8.2 msに上がった。受信データ照会では、バッファ参照が465→438ブロックに減った一方、実行時間は13.8→25.8 msになった。これらの直列実行の共有バッファ読み込みは0ブロックだった。

**简体中文。** D 方案去掉字面预过滤，只保留有上限的线索探测。后续按 C1 → D1 → A3 执行，A3 是从相同初始索引创建的对照。温度传感器查询从 A3 的 461 个缓存块、23.4 毫秒降到 D1 的 361 个块、11.6 毫秒，规划时间从 5.3 升到 8.2 毫秒。接收数据查询的缓存命中从 465 降到 438 个块，执行时间从 13.8 升到 25.8 毫秒。这些串行计划的共享缓冲区读取均为零。

| Metric / 指標 / 指标 | C1 | D1 | A3 |
| --- | ---: | ---: | ---: |
| Search p95 / 検索p95 / 检索 p95 | 548.2 | 784.5 | 205.0 |
| Admission p95 / 枠待ちp95 / 准入等待 p95 | 402.2 | 570.2 | 144.9 |
| Search SQL round-trip p95 / 検索SQL往復p95 / 主查询往返 p95 | 119.9 | 166.6 | 49.1 |
| Index catch-up p95 / 索引追従p95 / 索引追赶 p95 | 857.6 | 1,635.1 | 340.6 |
| Replacement index API p95 / 新版索引API p95 / 新版索引 API p95 | 373.3 | 748.9 | 87.9 |
| Guarded obsolete returns / 監視照会の旧版返却 / 监测中返回旧版 | 0/9,230 | 0/7,018 | 0/20,229 |
| Confirmed old chunks and visible replacements / 旧チャンク残存と新版取得 / 确认旧分块并检索到新版 | 108/108 | 108/108 | 108/108 |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/9,251 | 0/7,038 | 0/20,252 |
| False hits / 誤ヒット / 误命中 | 0/1,155 | 0/881 | 0/2,528 |

## Decision / 採用判断 / 采用结论

**English.** Keep the query-level occupancy report and the opt-in execution-plan capture. Retain the control SQL because all three candidates had higher concurrent search, wait and index catch-up p95 in this comparison. The three controls themselves varied substantially. Serial buffer counts establish which stages did less work, but the load tests do not isolate the cause of every latency difference. Across seven completed runs, 87,854 guarded searches returned zero obsolete versions and all 756 corrections passed the pre-index checks. The next performance test should measure planning and execution separately while the common-term probes run under the concurrent correction load.

**日本語。** 照会別の枠占有レポートと、明示的に有効化する実行計画の取得を採用する。3案とも今回の並行比較では検索・枠待ち・索引追従のp95が上がったため、検索SQLは対照を維持する。対照3試行にも大きなばらつきがあり、直列実行で減ったバッファ参照は特定できたが、並行負荷での遅延差の原因は一つに絞れていない。完走した7試行の監視照会87,854件で旧版返却は0件で、756訂正すべてが索引更新前の照合に合格した。次は訂正負荷をかけたまま、頻出語による候補取得の計画時間と実行時間を分けて測る。

**简体中文。** 采用按查询统计的检索槽占用报告，以及按需启用的执行计划采集。三种候选方案在本次并发对照中均提高了检索、准入等待和索引追赶 p95，因此保留对照 SQL。三个对照轮次本身也有较大波动。串行缓冲区计数说明了哪些阶段的开销下降，并发负载中延迟差异的具体成因尚未完全分离。七轮共 87,854 次监测检索均未返回旧版本，756 次更正均通过了建立新版索引前的检查。下一轮应在并发更正时，分别测量常见词候选提取的规划与执行时间。
