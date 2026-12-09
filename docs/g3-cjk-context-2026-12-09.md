# G3 CJK search context / G3 日本語・簡体字中国語の文脈検索 / G3 日语和简体中文上下文检索

2026-12-09 · PostgreSQL 16 and pgvector · `char-ngram-hash/1`

## Git misses / Gitの未命中 / Git 漏检

| Query intent / 照会の意図 / 查询意图 | Diagnosis / 原因 / 原因 |
| --- | --- |
| Japanese branch switch with pending edits / 未コミットの変更を持ったままブランチ切替 / 日语：携带未提交改动切换分支 | The target was sampled for three cues and its cosine was 0.211, but it fell below the top ten among common-term candidates. / 3語の候補に含まれ、類似度は0.211だったが、頻出語を含む候補に押し下げられた。 / 目标进入三个词项的候选，余弦为 0.211，但被常见词候选挤出前十。 |
| Chinese branch switch with pending edits / 未コミットの変更を持ったままブランチ切替 / 简体中文：携带未提交改动切换分支 | Segmentation lost `未提交` and `改动`. The whole-query cosine was 0.117. / `未提交` と `改动` を語として保持できず、照会全体の類似度は0.117だった。 / 分词丢失了“未提交”和“改动”，整句余弦为 0.117。 |
| Chinese first failing commit / 最初にテストを壊したコミット特定 / 简体中文：找出首次导致测试失败的提交 | `提交` and `测试` matched in the target. Whole-query cosine was 0.075. / 正解チャンクに `提交` と `测试` があったが、照会全体の類似度は0.075だった。 / 目标分块匹配“提交”和“测试”，但整句余弦仅为 0.075。 |
| Chinese populate directories after cloning / 複製時にサブモジュールも取得 / 简体中文：克隆后填充子模块目录 | Several Han terms split into single characters, leaving just one overlapping cue. / 複数の語が一文字に分割され、正解に重なる主題語が一つしか残らなかった。 / 多个汉字词被拆为单字，只剩一个有效重合词项。 |
| Chinese parent pins a nested revision / 親が固定する子リポジトリの版 / 简体中文：父仓库固定子仓库提交 | Segmentation lost `嵌套`. Whole-query cosine for the target was −0.047. / `嵌套` が分割で落ち、正解との照会全体の類似度は−0.047だった。 / 分词丢失了“嵌套”，目标的整句余弦为 −0.047。 |

## Design / 設計 / 设计

**English.** Retain ICU words and recover adjacent Han fragments and the `未` or `非` prefix joined to the next word. Query spans cannot overlap for the new corroboration path. A per-cue probe reads up to 17 eligible versions, with the seventeenth marking saturation. Selective cues have more weight in the shortlist. Up to four intersections of saturated cues each reserve up to 17 versions, while the shortlist for exact scoring remains 128 versions. Scope, approval and the pinned source revision are checked in the same SQL snapshot that produces the results.

**日本語。** ICUで分割した語を使い、隣り合う一文字の漢字と、次の語につながる `未`・`非` を補う。追加照合では照会中で互いに重なる語を一組にしない。主題語ごとに適格な版を最大17件調べ、17件に達した語を飽和と扱う。候補が少ない語を優先し、飽和した語の交差は最大4組、各17件まで候補を確保する。厳密に採点する候補は最大128版。権限・承認状態・固定した出典版を同じSQLスナップショットで確認する。

**简体中文。** 保留 ICU 分词，并补回相邻的单字汉字词及与下一词相连的“未”“非”前缀。新增校验只采用在查询中位置互不重叠的词对。每个词最多查找 17 个合格版本，达到第 17 个即视为饱和。候选较少的词权重更高。最多选取四组饱和词的交集，每个交集最多保留 17 个版本，精确评分的短名单仍最多为 128 个版本。权限、批准状态及绑定的来源版本在返回结果的同一 SQL 快照中校验。

**English.** The new path requires two verified terms within 32 characters in a single chunk, a selective cue or intersection, and mean cosine of at least 0.10 from the two term vectors to the stored chunk vector. That can rank a locally corroborated hit above a hit supported by common words alone. The API still reports whole-query cosine as `similarity` and identifies the new comparison order in response metadata. The English, ordinary lexical, and historical routes keep their existing comparison behavior. The stored embeddings and indexes are reused.

**日本語。** 追加経路では、同一チャンク内で32文字以内に並ぶ2語を照合する。候補が少ない語または交差があり、個別の2語ベクトルと保存チャンクとの平均コサイン類似度が0.10以上の場合に採用する。頻出語だけで命中した候補より上位になる。APIの `similarity` は照会全体のコサイン類似度を返し、応答メタデータで文脈照合を含む順位方式を示す。英語、通常の字句検索、時点検索には各経路の既存の順位方式を使う。保存済みベクトルと索引を再利用する。

**简体中文。** 新路径要求同一分块内两个实词相距不超过 32 个字符，至少有一个候选较少的词或交集，且两个词向量与存储分块向量的平均余弦不低于 0.10。具备局部证据的结果可以排在仅有常见词支撑的结果前面。API 的 `similarity` 仍为整句余弦，响应元数据会注明新的排序方式。英语、普通字词及历史时点检索沿用既有比较方式，继续使用已存向量与索引。

## Retrieval quality / 検索品質 / 检索质量

Both test corpora contain nine real-document summaries and 99,991 synthetic distractors. Each of 18 answerable and six no-answer variants ran eight times across 20 readers. A top-ten hit accepts any language edition of the intended operation. / 両コーパスは実文書9ページの要約と合成の妨害文書99,991件を含む。正解あり18種類と正解なし6種類を20並行で各8回実行した。想定操作を扱ういずれかの言語版で上位10件に入れば命中とした。 / 两个语料库均有九份真实文档摘要和 99,991 条合成干扰记录。20 个客户端执行 18 种有答案及六种无答案查询，每种重复八次。任何语种的预期操作文档进入前十即计为命中。

### Git

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After / 変更後 / 修改后 |
| --- | ---: | ---: |
| English top-ten hits / 英語の命中 / 英语命中 | 48/48 | 48/48 |
| Japanese top-ten hits / 日本語の命中 / 日语命中 | 40/48 | 48/48 |
| Simplified Chinese top-ten hits / 簡体字中国語の命中 / 简体中文命中 | 16/48 | 48/48 |
| Top-one hits, all languages / 三言語の首位命中 / 三语首位命中 | 104/144 | 136/144 |
| No-answer false hits / 正解なしの誤ヒット / 无答案误命中 | 0/48 | 0/48 |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/192 | 0/192 |

The five missed variants recovered all 40 requests. A separate regression fixture with 140 single-cue distractors returned no hit before the change and ranked the two-cue target first after it. / 未命中だった5種類の計40照会がすべて命中した。別の回帰試験では、各文書が片方の語しか含まない妨害文書140件を入れた場合、旧版は0件、変更後は2語を含む正解を首位で返した。 / 五种漏检题共 40 次均已命中。独立回归试验中加入 140 条仅含单个线索的干扰文档，旧版无结果，修改后包含两个线索的目标排在首位。

### Browser API references / ブラウザーAPI文書 / 浏览器 API 文档

The new corpus fixes the queries before the retrieval changes. Its nine URLs had no overlap with earlier development sources or G2 diagnostic logs and were not used to tune the change. / 新しいブラウザーAPI照会は検索の変更前に固定した。9ページは過去の開発出典・G2診断ログと重複せず、検索条件の調整には使用していない。 / 浏览器 API 题目在检索修改前固定。九个页面与既有开发来源及 G2 诊断记录无重叠，未用于调整检索参数。 [Source inventory / 出典一覧 / 来源清单](../apps/api/tests/support/g3-browser-api-development-sources.json) · [MDN attribution and license](https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license)

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After / 変更後 / 修改后 |
| --- | ---: | ---: |
| English top-ten hits / 英語の命中 / 英语命中 | 48/48 | 48/48 |
| Japanese top-ten hits / 日本語の命中 / 日语命中 | 48/48 | 48/48 |
| Simplified Chinese top-ten hits / 簡体字中国語の命中 / 简体中文命中 | 32/48 | 48/48 |
| Top-one hits, all languages / 三言語の首位命中 / 三语首位命中 | 128/144 | 144/144 |
| No-answer false hits / 正解なしの誤ヒット / 无答案误命中 | 0/48 | 0/48 |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/192 | 0/192 |

Both Chinese misses concerned Intersection Observer. The recovery covered image loading at viewport entry and callback invocation at the visibility threshold. The Git and browser tests use six no-answer variants each. / 中国語で未命中だったのはIntersection Observerの2種類で、画像が表示範囲に入った際の読み込みと可視率によるコールバックを取得できた。Gitとブラウザー試験の正解なし照会はそれぞれ6種類。 / 简体中文的两种漏检都涉及 Intersection Observer，修正后能检索到图像进入视口时的加载和达到可见阈值时的回调。Git 和浏览器试验分别包含六种无答案查询。

```sh
RUN_G3_GIT_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-git-vector.integration.test.js
RUN_G3_BROWSER_API_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-browser-api-vector.integration.test.js
```

## Sustained corrections / 継続訂正負荷 / 持续更正负载

**English.** Both builds use the fixed Kubernetes test, with 18 manual summaries, 99,982 distractors, 20 readers and six waves of three Source corrections spaced 12 seconds apart. Separate newly migrated databases use the same PostgreSQL, encoder, pool and GIN options. Baseline code is commit `6176b86`. Search p95 includes pool waits. Index visibility starts at the index API request. The guard counts successful queries started after the corresponding Source correction committed. The test separately verifies that each obsolete chunk still exists before indexing the replacement.

**日本語。** 固定Kubernetes試験で実文書の要約18件と合成の妨害文書99,982件を使い、20並行の読み取りと3出典ずつ6波、間隔12秒の訂正を同時に実施した。新規に移行した別々のDBで、同じPostgreSQL・エンコーダー・接続プール・GIN設定を使った。対照コードはコミット `6176b86`。検索p95は接続待ちを含み、索引追従は索引APIのリクエストから測る。該当出典の訂正コミット後に開始した成功照会を集計し、新版索引の登録前に旧チャンク18件の残存も確認した。

**简体中文。** 固定 Kubernetes 试验使用 18 份真实手册摘要及 99,982 条合成干扰记录，20 个读者并发执行查询，同时分六波每波更正三个来源，波次间隔 12 秒。在两个新迁移的独立数据库中保持 PostgreSQL、编码器、连接池和 GIN 配置相同。对照代码为提交 `6176b86`。检索 p95 含连接等待，索引可见性从发起索引 API 请求开始计算。旧版排除统计对应来源的更正提交后发起的成功查询，同时在索引替代版本前单独验证旧分块仍存在。

| Metric / 指標 / 指标 | Control / 対照 / 对照 | Context scoring / 文脈採点 / 上下文评分 |
| --- | ---: | ---: |
| Per-language top-ten hits at steady state / 平常時の各言語の命中 / 稳态各语种前十命中 | 96/96 | 96/96 |
| Steady search p95 / 平常時の検索p95 / 稳态检索 p95 | 195.3 ms | 419.9 ms |
| Steady no-answer false hits / 平常時の誤ヒット / 稳态无答案误命中 | 0/72 | 0/72 |
| Correction load duration / 訂正負荷の測定時間 / 更正负载持续时间 | 65.3 s | 68.4 s |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 173.4 ms | 367.9 ms |
| Completed searches per second / 毎秒の照会完了数 / 每秒完成查询数 | 181.1 | 111.7 |
| Top-ten hits during corrections / 訂正中の上位10件命中 / 更正期间前十命中 | 4,709/4,751 | 3,058/3,093 |
| No-answer false hits during corrections / 訂正中の誤ヒット / 更正期间无答案误命中 | 0/1,160 | 0/727 |
| Index request p95 / 索引APIのp95 / 索引 API p95 | 67.6 ms | 138.2 ms |
| Index request to visibility p95 / 索引登録から新版取得までのp95 / 索引请求到新版可见 p95 | 192.2 ms | 581.3 ms |
| Source commit to visibility p95 / 出典訂正から新版取得までのp95 / 来源更正提交到新版可见 p95 | 1141.8 ms | 1707.1 ms |
| Replacements retrieved / 新版取得 / 检索到新版 | 18/18 | 18/18 |
| Obsolete returns after commit / コミット後の旧版返却 / 更正提交后返回旧版 | 0/11,797 | 0/7,615 |
| HTTP errors during corrections / 訂正中のHTTPエラー / 更正期间 HTTP 错误 | 0/11,822 | 0/7,640 |

**English.** The added context checks increased retrieval p95 and index visibility time in the same-workload comparison. The new trial stayed within the local G3 initial retrieval target of 500 ms p95, with zero HTTP errors and zero obsolete returns. These are two sequential local trials with synthetic distractors, so they do not characterize production variance. The next performance work is to reduce context query planning and bounded candidate scoring overhead. [G3 launch criteria](success-criteria.md)

**日本語。** 同じ負荷を使った対照試験では、追加の文脈照合により検索p95と索引追従が悪化した。変更後もローカルのG3初期目標である検索p95 500 ms以内で、HTTPエラーと旧版返却はいずれも0件だった。合成の妨害文書を含むローカルの順次各1試行であり、本番のばらつきは未測定。次の性能課題は文脈検索の実行計画と候補の採点コストを下げること。 [G3の成功基準](success-criteria.md)

**简体中文。** 同负载对照显示，新增上下文校验提高了检索 p95 和索引追赶时间。修改后的检索 p95 仍低于本地 G3 的 500 毫秒初始目标，HTTP 错误和旧版返回均为零。两种配置是在本地顺序各执行一次，并包含合成干扰记录，生产环境波动仍待测量。下一步降低上下文查询规划和候选评分的成本。 [G3 成功标准](success-criteria.md)

```sh
RUN_G3_KUBERNETES_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 G3_WAVE_PAUSE_MS=12000 \
  bun test apps/api/tests/g3-kubernetes-vector-overlap.integration.test.js
```

Local verification included 55 default Bun tests, 13 database integration tests including G2 lifecycle and historical retrieval, and 28 G2 review and scoring tests. / 既定のBun試験55件、G2のライフサイクルと時点検索を含むDB統合試験13件、G2のレビューと採点試験28件を確認した。 / 本地通过 55 项默认 Bun 测试、13 项数据库集成测试及 28 项 G2 审核和评分测试，集成测试包含 G2 生命周期和历史检索。
