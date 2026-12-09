# G3 same-chunk ranking / G3 同一チャンクの根拠による順位付け / G3 按同一分块的证据排序

2026-12-09 · PostgreSQL 16 with pgvector · control `6e9b2ee`

## Ranking decision / 順位の決め方 / 排序依据

**English.** In the Chinese Git question about which nested-repository commit the parent pins, the submodule document had two qualifying nearby term pairs. The bisect document had one pair and a higher whole-query cosine (0.075 versus 0.006). The old rank treated the presence of any qualifying pair as a boolean. It also aggregated a Record's context flag and maximum cosine separately, so one chunk could contribute the context flag and another could contribute the score.

**日本語。** 親リポジトリが子リポジトリのどのコミットを固定するかを問う中国語の照会では、正解のサブモジュール文書に条件を満たす近接語の組が2つ、別手順のbisect文書には1つあった。照会全体のコサイン類似度はbisect文書が0.075、正解が0.006だった。従来は1組でもあれば同じ扱いとし、Record内で局所根拠の有無と最大類似度を別々に集約していた。この集約では、異なるチャンクの根拠とスコアが組み合わさる場合があった。

**简体中文。** 对于父仓库固定子模块哪次提交的中文查询，正确子模块文档有两组符合条件的邻近词对，二分排查文档只有一组。整句余弦相似度分别为 0.006 和 0.075。原排序只判断是否存在合格词对，并分别聚合记录的上下文标记及最高余弦，因此可能把不同分块的证据和分数合在一起。

**English.** For CJK context queries, count up to four qualifying term pairs per chunk and rank eligible chunks by that count, then by whole-query cosine. Each Record uses both values from its best chunk. Literal and typo matches retain priority. Candidate bounds, pair eligibility thresholds, historical search and the final Record and Source checks are unchanged. The API continues to return cosine as `similarity`, now from the same chunk as the contextual evidence.

**日本語。** CJKの文脈照会では、条件を満たす語の組をチャンクごとに最大4組まで数える。候補チャンクは同一チャンク内の組数、次に照会全体のコサイン類似度で並べる。Recordの採点には最上位チャンクから両方の値を採る。字句・誤記一致の優先、候補上限、語の組のしきい値、時点検索、最後のRecord・Source照合は従来の条件を使う。APIの `similarity` は局所根拠と同じチャンクのコサイン類似度を返す。

**简体中文。** CJK 上下文查询对每个分块最多计四组有效词对，按词对数及整句余弦依次选择最佳分块。每条记录的两个值来自同一分块。字面及拼写纠正匹配优先，沿用候选上限、词对阈值、历史检索及最终的记录和来源校验。API 中的 `similarity` 返回与局部证据来自同一分块的余弦值。

## Evaluation / 評価 / 评估

**English.** The Git and observer tests use 10,000 Records and 20 readers. Each includes nine real manual summaries, 9,991 synthetic distractors, 18 answerable query variants and six no-answer variants. Each query runs eight times. In the observer test, the Indexed Records also contain common synthetic troubleshooting sections and each has at least two chunks. The nine observer URLs do not overlap the earlier G3 development or G2 diagnostic source inventories. The observer fixture was fixed before the ranking change. [Git sources](../apps/api/tests/support/g3-git-development-sources.json) · [Observer API sources](../apps/api/tests/support/g3-observers-development-sources.json) · [MDN licensing](https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license)

**日本語。** GitとオブザーバーAPIは10,000件・20並行で比較した。それぞれ実文書9ページの要約、合成の妨害文書9,991件、正解あり18種類と正解なし6種類を使い、各照会を8回実行した。オブザーバーAPIのRecordには共通の合成トラブルシューティング節を追加し、全件で2チャンク以上を確認した。この9ページは過去のG3開発・G2診断の出典と重複せず、照会は順位変更前に固定した。 [Gitの出典](../apps/api/tests/support/g3-git-development-sources.json) · [オブザーバーAPIの出典](../apps/api/tests/support/g3-observers-development-sources.json) · [MDNのライセンス](https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license)

**简体中文。** Git 和观察器 API 的对照均使用一万条记录及 20 个并发读者。每个语料含九份真实手册摘要、9,991 条合成干扰记录、18 种有答案和六种无答案查询，每种执行八次。观察器记录还加入通用的合成故障排查段落，并验证每条至少有两个分块。九个页面与此前 G3 开发和 G2 诊断来源无重叠，查询在修改排序前固定。 [Git 来源](../apps/api/tests/support/g3-git-development-sources.json) · [观察器 API 来源](../apps/api/tests/support/g3-observers-development-sources.json) · [MDN 许可](https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license)

| Corpus / コーパス / 语料 | Top-ten hits / 上位10件命中 / 前十命中 | First hits / 首位命中 / 首位命中 | No-answer false hits / 正解なしの誤ヒット / 无答案误命中 |
| --- | ---: | ---: | ---: |
| Pro Git | 144/144 → 144/144 | 136/144 → 144/144 | 0/48 → 0/48 |
| Observer API / オブザーバーAPI / 观察器 API | 112/144 → 112/144 | 112/144 → 112/144 | 0/48 → 0/48 |
| Existing browser API regression / 既存ブラウザーAPI回帰 / 既有浏览器 API 回归 | 144/144 | 144/144 | 0/48 |

**English.** The Chinese submodule question ranked first in all eight repetitions after the change. A separate integration test injected a cosine of 1.0 into a chunk that had no qualifying nearby pair. The original implementation returned the inflated cosine alongside another chunk's evidence. The revised implementation returned the appropriate lower cosine and ranked the submodule first. All four persistent observer misses were absent from the top ten, including English buffered performance entries, Japanese child-node removal notifications and two Chinese border-box/size queries.

**日本語。** 親リポジトリが固定するコミットを問う中国語の照会は、変更後に8回すべて首位だった。別の統合試験では、近接語がないチャンクの類似度を1.0に固定した。旧版は別チャンクの根拠とこの類似度を組み合わせたが、変更後は同一チャンクの低い値を返し、サブモジュール文書を首位にした。オブザーバーAPIで残った4種類は上位10件にもなかった。対象は記録済みパフォーマンスエントリー、子ノード削除の通知、境界ボックスと寸法に関する中国語2種類。

**简体中文。** 修改后，关于父仓库固定提交的中文查询连续八次将子模块排在首位。另一项集成测试将无合格邻近词对的分块的余弦固定为 1.0。旧版将该分数与另一分块的证据组合，修改后返回同一分块的较低余弦，子模块仍居首位。观察器 API 剩余四种问题均未进入前十，分别涉及已缓存性能条目、子节点删除通知及两个中文边框盒和尺寸查询。

**English.** A follow-up kept the observer queries, distractors and ranking fixed and removed only the common synthetic sections. The shorter documents recovered three of the four missed variants, raising hits and first hits from 112/144 to 136/144 while false hits stayed at 0/48. The English performance-entry query still missed. The result points to chunk preparation and candidate recall as the next work for long documents with shared text.

**日本語。** オブザーバーAPIの照会・妨害文書・順位付けを保ち、合成の共通説明だけを外すと、未命中4種類のうち3種類が回復した。上位10件と首位の命中は112/144から136/144に上がり、誤ヒットは0/48だった。英語の記録済みパフォーマンスエントリー照会は引き続き未命中。共通テキストが多い長文では、次にチャンクの作り方と候補に入る段階を改善する。

**简体中文。** 固定观察器的查询、干扰记录和排序，仅移除通用合成段落后，四种漏检中恢复了三种。前十和首位命中均从 112/144 增至 136/144，误命中仍为 0/48。英语已缓存性能条目查询仍未命中。对共享正文较多的长文档，下一步改善分块及候选召回。

## Sustained corrections / 継続訂正負荷 / 持续更正负载

The control and revised code each ran once in a fresh local database on the fixed Kubernetes workload. It contains 18 manual summaries, 99,982 synthetic distractors, 20 readers and six waves of three Source corrections. Waves are 12 seconds apart. Search p95 includes the connection wait. Index catch-up starts at the index API request. / 固定のKubernetes試験をローカルの新規DBで変更前後各1回実行した。実文書の要約18件、合成妨害文書99,982件を使い、20並行で検索しながら3出典ずつ6波、12秒間隔で訂正した。検索p95は接続待ちを含み、索引追従は索引APIのリクエストから計測した。 / 在新建的本地数据库中，修改前后各执行一次固定 Kubernetes 试验。语料含 18 份手册摘要及 99,982 条合成干扰记录，20 个读者在六波来源更正期间持续检索，每波三个，相隔 12 秒。检索 p95 含连接等待，索引追赶从索引 API 请求开始计算。

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After / 変更後 / 修改后 |
| --- | ---: | ---: |
| Steady top-one hits / 平常時の首位命中 / 稳态首位命中 | 288/288 | 288/288 |
| Steady false hits / 平常時の誤ヒット / 稳态误命中 | 0/72 | 0/72 |
| Steady search p95 / 平常時のp95 / 稳态检索 p95 | 711.6 ms | 723.0 ms |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 526.8 ms | 613.4 ms |
| Index request to new version visibility p95 / 索引登録から新版取得までのp95 / 索引请求至新版可查 p95 | 584.1 ms | 663.2 ms |
| No-answer false hits during corrections / 訂正中の誤ヒット / 更正期间无答案误命中 | 0/440 | 0/440 |
| New versions retrieved / 新版取得 / 检索到新版 | 18/18 | 18/18 |
| Stale returns after commit / コミット後の旧版返却 / 提交更正后返回旧版 | 0/4,854 | 0/4,533 |
| HTTP errors during corrections / 訂正中のHTTPエラー / 更正期间 HTTP 错误 | 0/4,877 | 0/4,557 |

**English.** Old chunks were present before indexing each of the 18 replacements in both runs. Search p95 exceeded the G3 initial 500 ms target in both runs and rose after the ranking change in this comparison. Retest under a fixed resource allocation before approving pilot performance. [G3 success criteria](success-criteria.md)

**日本語。** 両試行で新版18件を取得し、新版の索引登録前に旧チャンクの残存を確認した。検索p95は新旧ともG3初期目標の500 msを超え、今回の比較では変更後に上がった。pilotの性能判定には、資源配分を固定した環境での再測定が必要。 [G3成功基準](success-criteria.md)

**简体中文。** 两次试验均检索到 18 个新版，并确认新版建立索引前旧分块仍在。两个版本的检索 p95 均超过 G3 的 500 毫秒初始目标，本次对照中修改后的值上升。试点性能验收前须在资源固定的环境复测。 [G3 成功标准](success-criteria.md)

## Verification / 検証 / 验证

The default Bun suite passed 55 tests. The targeted integration run passed 14 tests, including G2 source lifecycle and historical manual retrieval. The Python G2 review and scoring suite passed 28 tests. / 既定Bun試験55件、G2の出典ライフサイクルと実文書の時点検索を含む統合試験14件、G2のレビューと採点28件が通過した。 / 默认 Bun 的 55 项测试、包括 G2 来源生命周期及实际手册历史检索的 14 项集成测试，以及 28 项 G2 审核和评分测试均通过。 [G2 independent review record / G2独立評価の記録 / G2 独立评估记录](g2-independent-review-supplement-2026-12-09.md)

```sh
RUN_G3_OBSERVERS_VECTOR_LOAD=1 G3_LOAD_SCALE=10000 \
  bun test apps/api/tests/g3-observers-vector.integration.test.js
RUN_G3_KUBERNETES_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 G3_WAVE_PAUSE_MS=12000 \
  bun test apps/api/tests/g3-kubernetes-vector-overlap.integration.test.js
```
