# G3 CJK search performance / G3 日本語・簡体字中国語の検索性能 / G3 日语和简体中文检索性能

2026-12-09 · PostgreSQL 16 with pgvector · 100,000 Records · 20 concurrent readers

## Candidate selection and scoring / 候補抽出と採点 / 候选选取和评分

**English.** The previous query expanded hit IDs into rows, grouped them to count hits, and joined those counts back to the candidate and scoring branches. Each indexed cue probe now keeps its bounded ID list next to the cue. The same list determines saturation and candidate weights. A saturated pair keeps its own bounded list for both corroboration and ranking. During scoring, the database checks for both literal terms before running the proximity expression. These changes preserve the 17-hit saturation check, the four-pair limit, the 128-version shortlist and the cosine thresholds.

**日本語。** 従来は索引で得たIDを行に展開し、件数を集計してから、候補抽出と採点の各経路に再結合していた。変更後は上限付きのID一覧を語ごとに保持し、候補枠が埋まったかの判定と順位付けで共有する。頻出語の組の候補一覧も、根拠の照合と順位付けで使う。採点では両方の語が含まれるチャンクだけに近接条件の正規表現を評価する。17件の飽和判定、最大4組の交差、128版の候補上限、コサイン類似度のしきい値を維持する。

**简体中文。** 旧查询将索引命中的 ID 展开成行，再分组计数并与候选选取及评分分支连接。现在每个词项保留一个有上限的 ID 列表，同一列表用于判断饱和及候选排序。对饱和词对也复用有上限的交集列表。评分时先确认分块包含两个词，再计算正则邻近条件。17 条饱和判定、最多四组词对、128 个版本的候选上限以及余弦阈值保持一致。

**English.** Each request reads the candidate IDs and checks Record approval, the current version and the pinned Source revision in the database. The optimization reuses the existing indexes and stored vectors. [Previous contextual scoring design](g3-cjk-context-2026-12-09.md)

**日本語。** リクエストごとにDBから候補を読み、Recordの承認、現行版、固定した出典の版を照合する。既存の索引と保存ベクトルを使う。 [文脈採点の設計](g3-cjk-context-2026-12-09.md)

**简体中文。** 每次请求都从数据库读取候选，并检查记录批准状态、当前版本及绑定的来源修订版。沿用现有索引及存储向量。 [上下文评分设计](g3-cjk-context-2026-12-09.md)

## Workload / 試験条件 / 试验条件

**English.** The control is commit `21463cc`. Each trial starts with a fresh, migrated database and the same 18 Kubernetes manual summaries, 99,982 synthetic distractors, encoder and connection settings. Twenty readers continue across six waves of three corrections with a 12-second pause between waves. The latency for each language during corrections uses its answerable natural queries. The overall metric also includes the no-answer queries and index-refresh probes.

**日本語。** 対照はコミット `21463cc`。各試行は移行済みの新規DBで始め、Kubernetesの実文書要約18件、合成の妨害文書99,982件、エンコーダーと接続設定をそろえた。20並行で読み続けながら、3出典ずつ6波、12秒間隔で訂正した。訂正中の言語別p95は正解ありの自然照会で集計し、全体の値には正解なし照会と索引更新の確認照会も含めた。

**简体中文。** 对照版本为提交 `21463cc`。每次试验从新迁移的数据库开始，使用相同的 18 份 Kubernetes 真实文档摘要、99,982 条合成干扰记录及编码器和连接配置。20 个读者在六波更正期间持续检索，每波三个来源，间隔 12 秒。更正期间的各语种时延使用有答案的自然查询计算。整体指标还包含无答案查询和索引更新探测。

**English.** Index catch-up is measured from the index API request to the first retrieval of the replacement. The test checks that old chunks still exist before indexing each replacement. Guarded requests begin after the corresponding Source correction commits.

**日本語。** 索引追従は索引APIの呼び出しから新版の初回取得まで。各新版の索引登録前に対応する旧チャンクが残存することを確認する。旧版返却の集計には該当する出典の訂正コミット後に開始した照会を使う。

**简体中文。** 索引追赶时间从发起索引 API 请求起算，至首次查到新版本为止。测试在为每个新版本建立索引前确认旧分块仍在。旧版返回统计对应来源的更正提交后发起的查询。

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After / 変更後 / 修改后 |
| --- | ---: | ---: |
| Top-ten hits per language / 言語別の上位10件命中 / 各语种前十命中 | 96/96 | 96/96 |
| Steady search p95 / 平常時の検索p95 / 稳态检索 p95 | 70.3 ms | 66.0 ms |
| Steady false hits / 平常時の誤ヒット / 稳态误命中 | 0/72 | 0/72 |
| Correction load duration / 訂正負荷時間 / 更正负载时长 | 62.3 s | 62.1 s |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 76.4 ms | 71.3 ms |
| Japanese natural queries p95 / 日本語の自然照会p95 / 日语自然查询 p95 | 77.8 ms | 68.3 ms |
| Simplified Chinese natural queries p95 / 簡体字中国語の自然照会p95 / 简体中文自然查询 p95 | 76.4 ms | 73.4 ms |
| Queries per second / 毎秒の照会完了数 / 每秒完成查询数 | 347.0 | 358.0 |
| Top-ten hits during corrections / 訂正中の上位10件命中 / 更正期间前十命中 | 8,613/8,653 | 8,887/8,910 |
| No-answer false hits during corrections / 訂正中の誤ヒット / 更正期间无答案误命中 | 0/2,160 | 0/2,203 |
| Index request p95 / 索引APIのp95 / 索引 API p95 | 31.0 ms | 20.3 ms |
| Index request to visibility p95 / 索引登録から新版取得までのp95 / 索引请求至新版可检索 p95 | 108.0 ms | 92.5 ms |
| Replacements retrieved / 新版取得 / 检索到新版 | 18/18 | 18/18 |
| Obsolete returns / コミット後の旧版返却 / 更正提交后返回旧版 | 0/21,607 | 0/22,207 |
| HTTP errors during corrections / 訂正中のHTTPエラー / 更正期间 HTTP 错误 | 0/21,628 | 0/22,228 |

**English.** Both runs found all 18 replacements and verified all 18 old chunks before reindexing. In a separate trial with the query planner forced to follow the written join order, correction-overlap search p95 was 89.9 ms and index catch-up p95 was 114.5 ms. The published version uses bounded ID reuse and the scoring prefilter. These local sequential trials establish the observed comparison on this workload. [PostgreSQL join planning](https://www.postgresql.org/docs/16/explicit-joins.html)

**日本語。** 両試行で新版18件をすべて取得し、索引更新前に旧チャンク18件の残存を確認した。SQLに書いた結合順を固定する別試行では訂正中の検索p95が89.9 ms、索引追従p95が114.5 msだった。公開版は候補一覧の再利用と文字列による採点の絞り込みを採用した。比較はローカルで順次実施した、この負荷に対する観測値。 [PostgreSQLの結合計画](https://www.postgresql.org/docs/16/explicit-joins.html)

**简体中文。** 两次试验均检索到 18 个新版本，并在为新版建立索引前确认全部 18 个旧分块仍在。另一次强制按 SQL 写出的连接顺序规划，更正期间检索 p95 为 89.9 毫秒，索引追赶 p95 为 114.5 毫秒。发布版本采用候选列表复用和评分前的字面筛选。该比较为本地顺序执行的负载观测。 [PostgreSQL 连接规划](https://www.postgresql.org/docs/16/explicit-joins.html)

**English.** In an additional read-only run, the two implementations alternated over the same corpus and queries under 20 readers. Each returned a top-ten hit for all 576 Japanese and Simplified Chinese requests. Combined natural-query p95 was 48.3 ms before and 47.4 ms after. Both shared the same request queue during this check.

**日本語。** 追加の読み取り試験では、同じコーパスと照会を使い、20並行で変更前後の実装に交互に照会した。日本語・簡体字中国語は両方式とも576/576で上位10件に命中した。自然照会全体のp95は48.3 msから47.4 ms。両方式のリクエストは同じ待ち行列を共有した。

**简体中文。** 另行执行只读试验，在同一语料库、同一批查询和 20 个并发读者下交替运行两个版本。两个版本的 576 次日语和简体中文查询均在前十命中。自然查询整体 p95 从 48.3 毫秒变为 47.4 毫秒。本次检查的两个版本共享同一个请求队列。

## Retrieval quality and G2 / 検索品質とG2 / 检索质量与 G2

| Corpus / コーパス / 语料库 | Top-ten hits per language / 言語別の上位10件命中 / 各语种前十命中 | Top-one hits / 首位命中 / 首位命中 | No-answer false hits / 正解なしの誤ヒット / 无答案误命中 |
| --- | ---: | ---: | ---: |
| Pro Git | 48/48 | 136/144 | 0/48 |
| MDN browser APIs / ブラウザーAPI / 浏览器 API | 48/48 | 144/144 | 0/48 |

Each quality test contains 100,000 Records. The results match the preceding contextual-scoring comparison. / 各品質試験は10万件で行い、前回の文脈採点版と同じ命中・誤ヒット結果を得た。 / 两个检索质量试验均使用 10 万条记录，命中及误命中结果与上一版上下文评分一致。 [Control quality / 対照の品質 / 对照质量](g3-cjk-context-2026-12-09.md#retrieval-quality--検索品質--检索质量)

The G2 live lifecycle and manual historical comparison tests and all 28 review and scoring tests passed. The ledger has 324 eligible cases and 8 eligible Japanese approvals. Priority Japanese review batches still start with conflict, effective date and access. / G2のライフサイクル・実文書の時点検索比較と、レビュー・採点28件の試験が通過した。独立候補は324問、有効な承認は日本語8件。日本語の優先レビュー票は矛盾・時点・権限の順に確認できる。 / G2 生命周期及实际手册历史检索对照测试通过，28 项审核和评分测试全部通过。有效候选为 324 道，日语有效批准为 8 道。日语优先审核批次先安排冲突、生效时点及权限。 [G2 review / G2レビュー / G2 审核](g2-independent-review-supplement-2026-12-09.md)

```sh
RUN_G3_KUBERNETES_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 G3_WAVE_PAUSE_MS=12000 \
  bun test apps/api/tests/g3-kubernetes-vector-overlap.integration.test.js
RUN_G3_GIT_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-git-vector.integration.test.js
RUN_G3_BROWSER_API_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-browser-api-vector.integration.test.js
```
