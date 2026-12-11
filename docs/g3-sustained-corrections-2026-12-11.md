# G3 sustained corrections / G3 継続訂正負荷 / G3 持续更正负载

2026-12-11 · 100,000 Records · 20 concurrent readers · PostgreSQL 16 · pgvector 0.8.7 · Bun 1.4.5

## Changes / 変更 / 变更

**English.** Corrections already enqueue Source revalidation in PostgreSQL. An insert now sends an empty notification on commit. The Worker wakes immediately when idle and still polls every 500 ms when no notification arrives. The actual check still claims the durable row under `FOR UPDATE SKIP LOCKED`. The notification uses one dedicated PostgreSQL connection per Worker. JWT authentication checks current user and workspace rows in one statement. When all new chunks were inserted, the index API returns the inserted count directly. It still reads the stored count for a replay or concurrent conflict. [PostgreSQL notifications](https://www.postgresql.org/docs/16/sql-notify.html)

**日本語。** 出典訂正でPostgreSQLの再検証キューにジョブを登録すると、コミット時に空の通知を送る。待機中のWorkerは通知で起床し、通知が届かなくても500 ms間隔でポーリングする。ジョブ本体は引き続き `FOR UPDATE SKIP LOCKED` で取得する。通知にはWorkerごとに専用DB接続を1本使う。JWT認証は現行ユーザーとワークスペースの参加資格を1クエリで確認する。全チャンクを新規挿入した索引APIは挿入件数を直接返す。再試行や並行更新で衝突したときは保存済み件数を確認する。 [PostgreSQLの通知](https://www.postgresql.org/docs/16/sql-notify.html)

**简体中文。** 来源更正会将任务写入 PostgreSQL 的重新验证队列。插入提交时发出空通知，空闲 Worker 收到后立即唤醒，未收到通知时仍每 500 毫秒轮询。实际任务继续使用 `FOR UPDATE SKIP LOCKED` 获取持久队列行。每个 Worker 为通知使用一条专用数据库连接。JWT 认证在一条查询中校验当前用户与工作区成员资格。所有新分块均成功插入时，索引 API 直接返回插入数，重试或并发冲突时仍查询已保存的数量。 [PostgreSQL 通知](https://www.postgresql.org/docs/16/sql-notify.html)

## Workload / 負荷条件 / 负载条件

**English.** Each run starts with a fresh database and loads 100,000 Records with the same mixed long-document corpus from the phased search test. The 24 fixed queries cover English, Japanese and Simplified Chinese. After the first and warm-up passes and three measured search trials, 20 readers continue while 36 waves revise nine Sources in rotation. Each wave changes three across the three languages, with 3.5 seconds between scheduled starts. There are 108 corrections per run. The API, test client and real Worker share 2 CPUs and 1 GiB. PostgreSQL has 3 CPUs, 2 GiB, 256 MiB shared buffers and an API pool limit of ten. Redis has 0.5 CPU and 256 MiB. Runs alternate control `e2b7217` and the revision against the same instrumentation. [Phased search corpus](g3-search-phases-2026-12-11.md)

**日本語。** 各試行は新規DBに長文混在コーパス10万Recordを投入する。固定24照会は英語・日本語・簡体字中国語。初回・ウォームアップ・検索試行3回の後、20並行の検索を続け、9出典を順に36波で訂正する。1波で三言語の3出典を訂正し、開始予定の間隔は3.5秒。1試行108訂正。API・試験クライアント・実Workerで2 CPUと1 GiBを共用する。PostgreSQLは3 CPU・2 GiB・共有バッファ256 MiB、APIの接続プール上限は10。Redisは0.5 CPU・256 MiB。計測方法を共通にして、対照 `e2b7217` と変更後を交互に実行する。 [長文混在コーパス](g3-search-phases-2026-12-11.md)

**简体中文。** 每次试验均在全新数据库中加载与分阶段搜索测试相同的十万条混合长文记录。固定的 24 条查询覆盖英语、日语及简体中文。完成首轮、预热和三轮检索测量后，20 个读取客户端继续检索，同时轮流对九个来源执行 36 波更正。每波更正三种语言各一个来源，计划启动间隔为 3.5 秒，每次试验共 108 次更正。API、测试客户端和真实 Worker 共用 2 CPU 与 1 GiB。PostgreSQL 使用 3 CPU、2 GiB 及 256 MiB 共享缓冲，API 连接池上限为十。Redis 使用 0.5 CPU 和 256 MiB。在相同测量工具下交替运行对照 `e2b7217` 和修改版。 [混合长文语料](g3-search-phases-2026-12-11.md)

| Interval / 区間 / 区间 | Start → end / 開始と終了 / 起止 |
| --- | --- |
| Revalidation wait / 再検証ジョブ待ち / 重新验证等待 | DB `queued_at` → Worker statement start recorded in `checked_at` / DB登録 → Worker文開始 / 数据库入队 → Worker 语句开始 |
| Index update / 索引更新 / 索引更新 | Index API call → success response after the writes commit / 索引API呼び出し → 書き込みコミット後の成功応答 / 调用索引 API → 写入提交后的成功响应 |
| After index update / 索引更新後 / 索引更新后 | Success response → first hybrid search returning the replacement / 成功応答 → 併用検索で新版を初取得 / 成功响应 → 混合检索首次返回新版 |
| Index catch-up / 索引追従 / 索引追赶 | Index API call → first hybrid search returning the replacement / 索引API呼び出し → 併用検索で新版を初取得 / 调用索引 API → 混合检索首次返回新版 |
| Correction to visibility / 訂正から新版取得 / 更正至新版可见 | Successful Source correction → first hybrid search returning the approved indexed replacement / 出典訂正成功 → 承認・索引済みの新版を初取得 / 来源更正成功 → 首次检索到已批准与建立索引的新版 |

**English.** The revalidation job and the synchronous index API run independently. The job metric measures time to the Worker statement, including the Source transaction tail and the waiting or polling interval. The index API interval includes authorization, reading, encoding and writing. The concurrent-read guard counts requests started after a correction response. Each correction also checks the old version after the Source update and again before indexing the replacement, while confirming the old chunks remain.

**日本語。** 再検証ジョブと同期の索引APIは独立して動く。ジョブ待ちには出典トランザクションの残り時間とWorkerの待機・ポーリングを含む。索引APIには権限照合、本文取得、符号化、書き込みを含む。旧版監視の集計対象は出典訂正の応答後に開始した照会。各訂正で、出典変更直後と新版索引登録前に旧版の除外を確認し、旧チャンクが残っていることも調べる。

**简体中文。** 重新验证任务和同步索引 API 独立执行。任务等待包含来源事务的尾段及 Worker 等待或轮询。索引 API 用时包含权限检查、读取、编码和写入。旧版本监测统计更正响应后发起的检索。每次更正后以及写入新索引前均检查旧版本已排除，并确认旧分块仍存在。

**English.** Source revisions rotate over the same nine documents and keep the replacement Record's search text fixed. This lets the test compare the same answers across Source and Record versions. Readers submit the next query after the previous response. Search rate can therefore differ between runs. Revalidation jobs in this workload check the Source queue without a large Relation corpus. The separate Memory test exercises stale Relation evidence.

**日本語。** 同じ9文書で出典を繰り返し改版し、新版Recordの検索本文は固定する。これにより、出典とRecordの版を切り替えても同じ照会で新版取得を比較できる。各クライアントは応答後に次の照会を送るため、照会レートは試行によって変わる。この負荷試験は出典ジョブの待ちを測り、大規模なRelationコーパスは用いない。失効したRelation根拠は別のMemory試験で検証する。

**简体中文。** 九份文档轮流更新来源版本，并保持新版记录的搜索正文一致，以便跨不同来源与记录版本比较查询结果。客户端收到响应后发送下一次请求，因此各轮请求速率可不同。此负载测试侧重来源任务排队，未使用大规模关系语料。失效的关系证据在单独的 Memory 测试中验证。

Use these benchmark test files for both arms, with the corresponding API and Worker source for each. Start a real Worker against each migrated test database and point the test at the same database. / 計測用のテストファイルは両版で共通にし、APIとWorkerのソースを比較対象の版に切り替える。それぞれ移行済みの試験専用DBに実Workerを接続し、テストも同じDBを使う。 / 两组使用本次基准测试文件，分别切换到对应版本的 API 和 Worker 源码。真实 Worker 和测试均连接同一个已迁移的独立测试库。

```sh
RUN_G3_LONG_MANUAL_LOAD=1 G3_LOAD_SCALE=100000 G3_MIXED_CONTENT=1 \
  G3_MEASURE_SEARCH_PHASES=1 G3_SUSTAINED_CORRECTION_CYCLES=12 G3_WAVE_PAUSE_MS=3500 \
  bun test apps/api/tests/g3-long-manual-load.integration.test.js
```

## Alternating results / 交互比較の結果 / 交替对照结果

**English.** A1 and A2 use the control. B1 and B2 use all three changes. The execution order was A1 → B1 → A2 → B2. Each run completed 108 corrections and 108 revalidation jobs. All guarded reads that started after a successful correction excluded the obsolete versions, including the explicit probes before indexing each replacement.

**日本語。** A1・A2は対照、B1・B2は3件の変更を適用した版で、A1 → B1 → A2 → B2の順に実行した。各試行で108訂正と108ジョブの再検証を完了した。訂正成功後に開始した監視照会は全件で旧版を除外し、各新版の索引登録前に個別に再確認した。

**简体中文。** A1、A2 使用对照版本，B1、B2 应用全部三项变更，执行顺序为 A1 → B1 → A2 → B2。每次均完成 108 次更正和 108 项重新验证任务。更正成功后发起的所有监测检索均排除了旧版本，并在每次写入新版索引前逐一复核。

| Metric / 指標 / 指标 | A1 | B1 | A2 | B2 |
| --- | ---: | ---: | ---: | ---: |
| Correction load duration / 訂正負荷時間 / 更正负载时长 | 122.7 s | 123.2 s | 122.9 s | 122.8 s |
| Search requests / 検索数 / 检索请求数 | 59,420 | 49,176 | 43,515 | 51,735 |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 53.1 ms | 74.9 ms | 80.4 ms | 66.6 ms |
| Revalidation wait p95 / 再検証ジョブ待ちp95 / 重新验证等待 p95 | 496.4 ms | 24.8 ms | 495.8 ms | 42.1 ms |
| Index update p95 / 索引更新p95 / 索引更新 p95 | 73.7 ms | 43.8 ms | 58.8 ms | 44.9 ms |
| After index response p95 / 索引応答後p95 / 索引响应后 p95 | 68.0 ms | 83.1 ms | 82.9 ms | 70.0 ms |
| Index catch-up p95 / 索引追従p95 / 索引追赶 p95 | 153.1 ms | 109.4 ms | 130.0 ms | 111.8 ms |
| Correction to visibility p95 / 訂正から新版取得までのp95 / 更正至新版可见 p95 | 288.2 ms | 368.0 ms | 327.7 ms | 310.7 ms |
| Obsolete returns on guarded reads / 訂正後の旧版返却 / 更正后返回旧版 | 0/59,341 | 0/49,071 | 0/43,490 | 0/51,567 |
| Old chunks checked before each update / 索引更新前に旧チャンクを確認 / 更新索引前确认旧分块 | 108/108 | 108/108 | 108/108 | 108/108 |
| Replacement visible / 新版を取得 / 检索到新版 | 108/108 | 108/108 | 108/108 | 108/108 |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/59,420 | 0/49,176 | 0/43,515 | 0/51,735 |
| No-answer false hits under load / 負荷中の誤ヒット / 负载期间无答案误命中 | 0/7,423 | 0/6,144 | 0/5,443 | 0/6,466 |
| Discovery in top ten under load / 負荷中の上位10件命中 / 负载期间前十命中 | 21,999/22,285 | 18,180/18,444 | 16,021/16,315 | 19,123/19,402 |
| Warm first-place hits per trial / 各ウォーム試行の首位命中 / 每轮预热后首位命中 | 144/144 | 144/144 | 144/144 | 144/144 |
| Warm search p95, three trials / ウォームアップ後のp95・3試行 / 预热后三次检索 p95 | 49.1 / 45.0 / 42.4 ms | 43.4 / 45.0 / 43.6 ms | 46.2 / 42.4 / 43.3 ms | 53.7 / 148.5 / 206.2 ms |
| Initial HNSW allocation / 初期HNSW容量 / 初始 HNSW 索引容量 | 595.98 MiB | 668.27 MiB | 652.94 MiB | 609.07 MiB |

**English.** Both pairs shortened the revalidation wait, index API time and index catch-up p95. Search p95 improved in the second pair and rose in the first. Its range across the two control runs was 53.1–80.4 ms. The correction-to-visibility interval also differed by pair and includes approval and the pre-index validation reads. Overall search acceleration remains unconfirmed in this comparison. There were zero obsolete versions across 203,469 guarded reads and zero HTTP errors.

**日本語。** 2組とも再検証ジョブ待ち、索引API、索引追従のp95は短くなった。検索p95は2組目で下がり、1組目で上がった。対照2回でも53.1〜80.4 msと差が出た。承認と索引前の検証照会を含む「訂正から新版取得」も組により結果が異なる。この比較では検索全体の高速化は未確認。203,469件の監視照会で旧版返却は0件、HTTPエラーも0件だった。

**简体中文。** 两组对照的重新验证排队、索引 API 和索引追赶 p95 均下降。第二组检索 p95 下降，第一组上升，两次对照结果在 53.1 至 80.4 毫秒之间。从更正到新版本可见的时间包含审批和索引前的验证查询，两组结果也有差异。本次交替对照尚未确认整体检索加速。203,469 次监测检索中没有返回旧版本，也没有 HTTP 错误。

## Shared initial index / 同じ初期索引での比較 / 共用初始索引对照

**English.** To reduce variation from HNSW construction, seed the 99,991 synthetic distractors once in a disposable PostgreSQL database. Close that database's sessions and create two database copies with `CREATE DATABASE ... TEMPLATE`. The test adds the same nine manual Records to each copy through the API. The copied distractor pages and indexes are identical at the start. Insertion of the nine manuals and the 108 corrections can alter the two indexes independently.

**日本語。** HNSW構築差を抑えるため、試験専用PostgreSQLに合成の妨害Record 99,991件を一度だけ投入する。そのDBへの接続を閉じ、`CREATE DATABASE ... TEMPLATE` で2つに複製する。それぞれのAPIから同じ実文書9件を追加する。妨害Recordのデータと索引は複製時点で一致する。実文書9件の追加や108訂正の際には、各索引が独立して更新される。

**简体中文。** 为减少 HNSW 构建差异，先在一次性 PostgreSQL 测试库中写入 99,991 条合成干扰记录，再关闭该库的连接并通过 `CREATE DATABASE ... TEMPLATE` 创建两份副本。测试通过 API 在两份副本分别加入相同的九条手册记录。复制时干扰记录的数据页与索引一致，新增九条手册与执行 108 次更正时索引会独立更新。

Seed a migrated disposable database with the control code. For each copy, use the corresponding code and migrate the revised copy before starting its Worker. / 対照コードで移行済みの試験専用DBへ投入する。複製先では比較する版のコードを使い、変更後側はWorker起動前に移行する。 / 使用对照代码为已迁移的一次性数据库导入语料。对每份副本使用相应版本，修改版副本在启动 Worker 前执行迁移。

```sh
RUN_G3_LONG_MANUAL_LOAD=1 G3_LOAD_SCALE=100000 G3_MIXED_CONTENT=1 \
  G3_FIXED_CORPUS=sara-fixed-corpus G3_SEED_FIXED_CORPUS=1 \
  bun test apps/api/tests/g3-long-manual-load.integration.test.js

# Against each migrated database copy, with its real Worker running
RUN_G3_LONG_MANUAL_LOAD=1 G3_LOAD_SCALE=100000 G3_MIXED_CONTENT=1 \
  G3_FIXED_CORPUS=sara-fixed-corpus G3_MEASURE_SEARCH_PHASES=1 \
  G3_SUSTAINED_CORRECTION_CYCLES=12 G3_WAVE_PAUSE_MS=3500 \
  bun test apps/api/tests/g3-long-manual-load.integration.test.js
```

The fixed corpus mode retains distractors in the disposable database for cloning. / 固定コーパスは複製用に試験専用DBに保持する。 / 固定语料保留在一次性数据库中供复制。

| Metric / 指標 / 指标 | A fixed / 対照 / 对照 | B fixed / 変更後 / 修改后 |
| --- | ---: | ---: |
| Correction load duration / 訂正負荷時間 / 更正负载时长 | 122.9 s | 122.8 s |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 71.0 ms | 76.3 ms |
| Revalidation wait p95 / 再検証ジョブ待ちp95 / 重新验证等待 p95 | 496.9 ms | 19.2 ms |
| Index update p95 / 索引更新p95 / 索引更新 p95 | 29.4 ms | 29.0 ms |
| After index response p95 / 索引応答後p95 / 索引响应后 p95 | 75.2 ms | 87.3 ms |
| Index catch-up p95 / 索引追従p95 / 索引追赶 p95 | 101.6 ms | 119.4 ms |
| Correction to visibility p95 / 訂正から新版取得までのp95 / 更正至新版可见 p95 | 307.3 ms | 417.6 ms |
| Guarded obsolete returns / 監視中の旧版返却 / 监测中返回旧版 | 0/45,659 | 0/41,733 |
| Old chunks checked and replacements retrieved / 旧チャンク確認と新版取得 / 确认旧分块及检索到新版 | 108/108 | 108/108 |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/45,686 | 0/41,756 |
| No-answer false hits under load / 負荷中の誤ヒット / 负载期间无答案误命中 | 0/5,710 | 0/5,220 |
| Warm first-place hits per trial / 各ウォーム試行の首位命中 / 每轮预热后首位命中 | 144/144 | 144/144 |
| HNSW allocation before corrections / 訂正開始前のHNSW容量 / 更正前的 HNSW 索引容量 | 884.20 MiB | 884.20 MiB |

**English.** The shared-index pair reproduced the job-wait reduction. Search p95 and catch-up p95 rose, while index API p95 was similar. The post-index search interval increased, so a shorter index write or revalidation wait alone cannot explain end-to-end catch-up. Across all six runs, no obsolete version returned in 290,861 guarded reads, and each of the 648 corrections finished with its approved replacement available.

**日本語。** 初期索引をそろえた比較でも再検証ジョブ待ちは短縮した。索引API単体は同程度だったが、検索p95と索引追従p95は上がった。索引応答から新版確認までが延びたため、索引書き込みや再検証待ちだけで追従時間は説明できない。全6試行の監視対象290,861照会で旧版返却は0件、648訂正すべてで承認済み新版を取得できた。

**简体中文。** 使用相同初始索引仍缩短了重新验证排队时间。单独的索引 API 用时相近，检索 p95 与索引追赶 p95 上升。索引响应后到检索到新版的时间增加，单看索引写入或重新验证等待无法解释整体追赶时延。六轮试验的 290,861 次监测检索均未返回旧版本，648 次更正均成功检索到已批准的新版。

## Search concurrency check / 検索の同時実行上限の確認 / 检索并发上限检查

**English.** A short diagnostic used the revised runtime, the shared initial index, 20 readers and 27 corrections over about 28 seconds. The API pool stayed at ten connections. The only tested setting was the number of current hybrid search transactions admitted at once. The existing limit of five gave the lowest search and index catch-up p95 in these samples.

**日本語。** 変更後のコード・同じ初期索引・20並行で、約28秒に27訂正をかける短い診断を行った。APIプールは10接続で固定し、現在時点の併用検索を同時に実行する上限だけを変えた。測定した範囲では、既存の上限5が検索p95と索引追従p95の両方で最も低かった。採用する設定は上限5のままとした。

**简体中文。** 使用修改版运行环境、相同初始索引及 20 个读取客户端，在约 28 秒内执行 27 次更正。API 连接池固定为十，只调整当前混合检索事务的执行上限。在本次样本中，现有上限五的检索和索引追赶 p95 最低，继续使用该上限。

| Limit / 上限 / 执行上限 | Search p95 / 検索p95 / 检索 p95 | Catch-up p95 / 索引追従p95 / 索引追赶 p95 | Completed searches/s / 毎秒の検索完了数 / 每秒完成检索数 |
| ---: | ---: | ---: | ---: |
| 5 | 51.4 ms | 65.6 ms | 495 |
| 3 | 54.3 ms | 106.1 ms | 447 |
| 4 | 55.2 ms | 71.8 ms | 448 |
| 2 | 69.9 ms | 82.8 ms | 339 |

**English.** A second short diagnostic built the search SQL before taking a transaction connection. In the sequence changed → control → changed, search p95 was 71.5 → 54.7 → 61.4 ms and catch-up p95 was 90.4 → 75.0 → 99.8 ms. This candidate was left out. Both short diagnostics excluded obsolete versions. The next measurement should separate connection acquisition from SQL execution and correlate those timings with correction and index writes.

**日本語。** 別の短い診断では、トランザクションの接続を取得する前に検索SQLを組み立てた。変更後 → 対照 → 変更後の順で、検索p95は71.5 → 54.7 → 61.4 ms、索引追従p95は90.4 → 75.0 → 99.8 msだったため採用を見送った。短い診断でも旧版返却は0件。次の計測では接続取得とSQL実行を分け、訂正や索引の書き込みと対応づける。

**简体中文。** 另一项短时测试在获取事务连接前组装检索 SQL，依次执行修改版 → 对照 → 修改版。检索 p95 为 71.5 → 54.7 → 61.4 毫秒，索引追赶 p95 为 90.4 → 75.0 → 99.8 毫秒，因此未采用此方案。两项短时测试均排除了旧版本。下一轮将分别计量获取连接与执行 SQL 的用时，并与更正和索引写入对应。

## Regression checks / 回帰試験 / 回归测试

The standard Bun suite passed 60 tests. The 21 focused database tests covered concurrent index requests, revocation with an existing JWT, Search and Memory evidence, and the G2 timestamp and withdrawal comparisons. All 30 G2 review and scoring tests passed. / Bunの既定試験60件に加え、並行索引更新、発行済みJWTの権限失効、検索・Memoryの根拠、G2の時点・撤回比較を含むDB試験21件が通過した。G2のレビュー・採点試験も30件通過した。 / 默认 Bun 测试通过 60 项，覆盖并发写索引、撤销已签发 JWT 的访问权限、检索与 Memory 证据以及 G2 时点和撤回对照的专项数据库测试通过 21 项。G2 审核与评分测试通过 30 项。
