# G3 first and warmed search / G3 初回とウォームアップ後の検索 / G3 首次与预热后检索

2026-12-11 · PostgreSQL 16 · pgvector 0.8.7 · Bun 1.4.5 · control `a0fbcf3`

## Query changes / 検索の変更 / 检索变更

**English.** Hybrid search reads only version and ordinal keys when testing whether there are more than 128 chunks. The small-index path then reads the payload by primary key. On a large index, exact scoring already reads every chunk of each shortlisted version. The union drops duplicate HNSW chunks for these versions after choosing the nearest candidates, so HNSW keeps the same selection and limit. Confirmed eligibility is checked against the current Record, approval and Source revision as before.

**日本語。** 併用検索でチャンクが128件を超えるか確認する段階では、版IDとチャンク番号だけを読む。小規模時の採点では主キーから本文・ベクトルを取得する。大規模時は語句から絞った候補版の全チャンクを厳密に採点する。HNSWは同じ条件と上限で候補を選び、その後、厳密採点と重複する候補だけを採点対象から除く。確定検索は現行Record版・承認・Sourceの現行リビジョンを照合する。

**简体中文。** 混合检索在判断分块是否超过 128 个时只读取版本和序号键。小规模索引评分时通过主键读取正文与向量。大规模索引会对按词项筛出的候选版本的所有分块进行精确评分。HNSW 沿用相同条件及上限选取候选，并在合并评分时剔除与精确评分重复的候选。已确认检索继续校验当前记录版本、批准状态和当前来源版本。

## Measurement / 計測方法 / 测量方法

**English.** Reuse the mixed long-document workload with 100,000 Records, 20 readers and three waves of three Source corrections. Measure the first pass of 24 requests after seeding and ANALYZE, then run two warm-up passes. Measure three warmed trials, each with eight passes, before starting corrections. Each pass has 18 answerable and six no-answer queries. First-pass latency includes application and database start-up effects after seeding. Data loading and ANALYZE can leave cached pages. PostgreSQL has 3 CPUs, 2 GiB and 256 MiB shared buffers. The Bun runner shares its 2 CPUs and 1 GiB with the in-process API and uses a pool of ten connections. Redis has 0.5 CPU and 256 MiB. [Mixed workload](g3-mixed-prose-2026-12-11.md)

**日本語。** 長文混在10万件・20並行・3出典ずつ3波の訂正という前回の条件を使う。データ投入とANALYZE後の最初の24照会を測定し、次の2周をウォームアップとする。続いて8周ずつ3回測定し、その後に訂正負荷を開始する。1周は正解あり18問と正解なし6問。初回には投入後のアプリ・DBの初期動作を含み、投入やANALYZEで読み込まれたページはキャッシュに残り得る。PostgreSQLは3 CPU・2 GiB・共有バッファ256 MiB。Bunと同一プロセス内のAPIは2 CPU・1 GiBを共用し、DB接続プールは10。Redisは0.5 CPU・256 MiB。 [前回の負荷条件](g3-mixed-prose-2026-12-11.md)

**简体中文。** 沿用十万条混合长文记录、20 并发、三波各更正三个来源的负载。导入数据并执行 ANALYZE 后，测量首轮 24 次请求，随后执行两轮预热。更正负载前测量三次预热后检索，每次八轮。每轮含 18 道有答案题和六道无答案题。首轮包含导入后的应用及数据库初始开销，导入和 ANALYZE 可能留下缓存页。PostgreSQL 使用 3 CPU、2 GiB、256 MiB 共享缓冲。Bun 和进程内 API 共用 2 CPU、1 GiB，数据库连接池为 10。Redis 使用 0.5 CPU、256 MiB。 [混合负载](g3-mixed-prose-2026-12-11.md)

**English.** Report chunk heap and TOAST, HNSW allocation, and the total including other indexes separately. After the timed queries, an optional temporary-table probe takes the same 12,000 vectors and rebuilds HNSW twice in each of two opposite input orders. This measures build variation on an unchanged sample under the default HNSW settings.

**日本語。** チャンク表本体とTOAST、HNSW索引、他の索引を含む合計を別々に記録する。照会の計測後に、同じ12,000ベクトルを一時表に入れ、正順・逆順で各2回HNSWを構築する。既定のHNSW設定を使い、入力集合を固定したときの構築結果のばらつきを測る。

**简体中文。** 分别记录分块堆表与 TOAST、HNSW 索引以及含其他索引的总容量。计时结束后使用临时表中的同一组 12,000 个向量，按正序和逆序各构建两次 HNSW。保持默认 HNSW 参数，测量向量集合相同情况下的构建波动。

pgvector assigns a random layer to each new graph element and can combine duplicate vectors found among its neighbors. Both behaviors can change how the index is allocated even with a fixed input count. / pgvectorは要素の階層を乱数で決め、近傍候補に同一ベクトルを見つけた場合は同じ要素にまとめる。投入件数が同じでも、これらの構築過程が索引容量に影響し得る。 / pgvector 为图元素随机选择层级，并可合并邻居候选中的重复向量。即使输入数固定，这些构建行为也可能影响索引容量。 [Layer selection](https://github.com/pgvector/pgvector/blob/v0.8.7/src/hnswutils.c#L235-L253) · [Duplicate handling](https://github.com/pgvector/pgvector/blob/v0.8.7/src/hnswbuild.c#L322-L343)

```sh
RUN_G3_LONG_MANUAL_LOAD=1 G3_MIXED_CONTENT=1 G3_LOAD_SCALE=100000 \
  G3_MEASURE_SEARCH_PHASES=1 G3_PROBE_HNSW_ALLOCATION=1 \
  bun test apps/api/tests/g3-long-manual-load.integration.test.js
```

## HNSW build variation / HNSWの構築差 / HNSW 构建波动

| Build / 構築順 / 构建顺序 | Index allocation / 索引容量 / 索引容量 |
| --- | ---: |
| Forward 1 / 正順1 / 正序1 | 5,914,624 bytes |
| Reverse 1 / 逆順1 / 逆序1 | 6,119,424 bytes |
| Reverse 2 / 逆順2 / 逆序2 | 5,308,416 bytes |
| Forward 2 / 正順2 / 正序2 | 6,553,600 bytes |

**English.** The index ranged from 5.06 to 6.25 MiB for exactly the same 12,000 rows. Repeating an order also changed the allocation. These four builds show variation from the graph construction process. Both input orders span overlapping sizes. This sample has repeated vectors and uses fresh bulk builds on temporary tables. The workload's full table uses incremental insertion.

**日本語。** 同じ12,000行で索引容量は5.06〜6.25 MiBだった。同じ順序でも再構築すると容量が変わり、正順・逆順の範囲は重なった。データ件数を固定しても索引構築の過程で容量差が出ることを確認した。この標本は重複ベクトルを含み、一時表への一括索引構築を使う。負荷試験本体では、一括INSERT時に既存のHNSW索引へ行ごとに追加する。

**简体中文。** 相同 12,000 行的索引容量为 5.06 至 6.25 MiB。按相同顺序重复构建也会改变容量，正序与逆序的区间互有重叠。固定数据行数后，索引构建过程仍会产生容量波动。样本含重复向量，并在临时表上批量创建索引。整体负载试验使用一次批量 INSERT，逐行更新已有的 HNSW 索引。

## 100,000-Record results / 10万件の結果 / 十万条记录的结果

| Metric / 指標 / 指标 | Control / 変更前 / 修改前 | Revised 1 / 変更後1 / 修改后1 | Revised 2 / 変更後2 / 修改后2 |
| --- | ---: | ---: | ---: |
| First pass p95 / 初回24照会のp95 / 首轮 24 次检索 p95 | 119.8 ms | 91.7 ms | 76.6 ms |
| Warm-up p95 / ウォームアップ中のp95 / 预热 p95 | 61.6 ms | 66.0 ms | 52.7 ms |
| Warmed p95, three trials / ウォームアップ後のp95・3試行 / 预热后三次检索 p95 | 46.2 / 113.2 / 122.1 ms | 47.9 / 46.4 / 52.9 ms | 54.2 / 42.5 / 51.2 ms |
| Warmed first-place hits per trial / 各試行の首位命中 / 每次首位命中 | 144/144 | 144/144 | 144/144 |
| Warmed false hits per trial / 各試行の誤ヒット / 每次无答案误命中 | 0/48 | 0/48 | 0/48 |
| p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 47.1 ms | 58.8 ms | 54.2 ms |
| Index request to visibility p95 / 索引追従p95 / 索引追赶 p95 | 102.9 ms | 268.6 ms | 117.8 ms |
| Replacements retrieved / 新版取得 / 可检索新版 | 9/9 | 9/9 | 9/9 |
| Stale returns after correction / 訂正後の旧版返却 / 更正后返回旧版 | 0/11,122 | 0/9,718 | 0/9,636 |
| HTTP errors during corrections / 訂正中のHTTPエラー / 更正期间 HTTP 错误 | 0/11,215 | 0/9,746 | 0/9,726 |
| Stored chunks / 保存チャンク / 保存分块 | 765,617 | 765,617 | 765,617 |
| Chunk table including TOAST / チャンク表・TOAST込み / 分块表含 TOAST | 1,195.92 MiB | 1,195.92 MiB | 1,195.92 MiB |
| HNSW / HNSW索引 / HNSW 索引 | 528.29 MiB | 534.42 MiB | 572.72 MiB |
| Total allocated storage / 合計容量 / 总分配容量 | 1,780.30 MiB | 1,786.48 MiB | 1,824.82 MiB |

**English.** Both revised runs lowered first-pass p95, and their warmed trials stayed within 42.5–54.2 ms. Both had higher correction-overlap p95 and catch-up p95. The comparison uses one fresh control database and two fresh revised databases on fixed local resources. Host load and the layout of each index can affect elapsed time, so a longer test with balanced run order is needed to attribute the changes during corrections. All three runs excluded corrected revisions before the replacement was indexed, with the old chunks still present.

**日本語。** 変更後の2回はどちらも初回のp95が下がり、ウォームアップ後は42.5〜54.2 msに収まった。訂正負荷中の検索p95と索引追従p95は2回とも上がった。資源を固定したローカル環境で、旧版1回と新版2回をそれぞれ新規DBで実行した比較。ホスト負荷や構築された索引の配置も時間に影響するため、訂正中の差を切り分けるには、実行順を交互にした長時間の再計測が必要。全試行で、新版の索引を作る前に旧チャンクが残っていても、訂正済みの旧版を除外した。

**简体中文。** 两次修改后的首轮检索 p95 均下降，预热后的 p95 均在 42.5 至 54.2 毫秒之间。带更正负载时，两次检索 p95 及索引追赶 p95 均上升。对照使用一个新数据库，修改后使用两个新数据库，并固定本地资源。宿主机负载和索引布局也可能影响时延，需要交替运行顺序并延长更正负载，以区分更正期间时延差异。三次试验均在新版建立索引前排除已更正的旧版，此时旧分块仍存在。

## Regression and G2 / 回帰試験とG2 / 回归测试和 G2

The default Bun suite passed 60 tests, targeted database integration passed 15, and G2 review and scoring passed 30. Observer API, Pro Git and browser API regressions at 10,000 Records each held 144/144 first-place hits and zero false hits. G2 retains 324 eligible questions and eight eligible Japanese approvals. / 既定Bun試験60件、対象のDB統合試験15件、G2レビュー・採点30件が通過した。オブザーバーAPI・Pro Git・ブラウザーAPIの1万件試験では首位命中各144/144、誤ヒット0件。G2の独立候補は324問、有効な承認は日本語8問。 / 默认 Bun 测试通过 60 项，专项数据库集成通过 15 项，G2 审核与评分通过 30 项。观察器 API、Pro Git 和浏览器 API 的一万条记录回归试验分别保持 144/144 的首位命中，误命中为零。G2 仍有 324 道合格候选及八道有效日语人工批准。
