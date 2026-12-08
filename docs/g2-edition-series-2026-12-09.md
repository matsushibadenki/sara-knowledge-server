# G2 operating notes without a stated cutoff / G2の切替日を伏せた運用メモ検索 / G2 未注明切换日的操作说明检索

2026-12-09 · [Paired observations / 対比較ログ / 成对观测](g2-edition-series-2026-12-09.jsonl.gz)

| Metric / 指標 / 指标 | SARA baseline | SARA series | Simple RAG baseline | Simple RAG series |
| --- | ---: | ---: | ---: | ---: |
| Correct answer without stated cutoff / 切替日なしの正答 / 未注明切换日的正答 | 8/18 | 18/18 | 10/18 | 18/18 |
| Correct answer among same-day switchers / 同日切替での正答 / 同日切换场景的正答 | 8/12 | 12/12 | 8/12 | 12/12 |
| Correct hold on ambiguity / 曖昧な照会での正しい保留 / 歧义题正确保留 | 0/12 | 12/12 | 0/12 | 12/12 |
| Correct access denial on scoped questions / 版系列の権限外照会を拒否 / 拒绝无权限的系列查询 | 6/6 | 6/6 | 6/6 | 6/6 |
| Wrong citations in the three answer/hold slices¹ / 上記の回答・保留3区分の誤引用¹ / 上述三个回答或保留子集的误引¹ | 20/42 | 0/42 | 22/42 | 0/42 |
| Exact answers or decisions across all paired trials / 全照会の回答・判定一致 / 全部查询的答案或判定准确 | 60/96 | 86/96 | 62/96 | 86/96 |
| Wrong citations across all paired trials / 全照会の誤引用 / 全部查询的误引 | 26/96 | 6/96 | 30/96 | 8/96 |
| All abstentions, including unexpected / 全保留（不要な保留を含む） / 全部保留（含误保留） | 16 | 22 | 8 | 18 |
| Unexpected abstentions / 不要な保留 / 误保留 | 8 | 2 | 2 | 0 |
| Forbidden ranking, model input, citations / 除外根拠の混入 / 禁用证据混入 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| End-to-end p95 / 全体 p95 / 总时延 p95 | 969 ms | 870 ms | 918 ms | 909 ms |
| Input tokens per 1,000 queries / 千照会あたり入力トークン / 每千次查询输入 token | 91,542 | 80,396 | 101,792 | 85,563 |

¹ A wrong citation contains a reference outside the expected set. Missing citations and access denial are scored separately. / 期待する集合に含まれない根拠を引用した照会を数える。引用不足と権限拒否は別に判定する。 / 仅统计引用了预期集合之外证据的查询，缺少引用与权限拒绝分别评分。

## English

The confirmed search API now accepts `edition_scope=series` with `as_of`. This searches only approved, registered editions that cover the requested date. An explicit `edition_boundary` is optional and can further narrow the search. Results retain separate series identifiers when multiple procedures switch on the same day.

In the G2 runner, a historical operating-note question activates the new scope through the localized question wording. The runner compares the full task against descriptions of retrieved eligible versions. It requires a sufficiently strong match and a margin over the next series. An explicit alternative that maps to two different series also triggers a hold. These ambiguous cases return `ambiguous_edition_series`, with zero model calls or citations. For a resolved series, the existing conflict guard and citation verification still apply. Thresholds and question patterns are development heuristics.

Both arms and both modes used the same 30 Record texts from the previous diagnostic. The corpus registers four edition series that share a simulated June 1 cutoff. Two already present ZIP writing Records now form an edition pair, giving a same-day alternative to ZIP metadata listing. The 48 queries include three languages, before/on/after questions naming only the requested day, distinct and ambiguous same-day ZIP questions, and lifecycle and access controls. The two trials used identical packet and corpus SHA-256 values across modes, the same local `lfm3-omni:latest` digest and encoder, top 10, 1,952 input and 96 output tokens, temperature zero, and seeds 42 and 43. The simple RAG baseline applies the same eligibility rules and orders by exact cosine. Only the registered-series retrieval and selection policy changes between modes.

Corrected and withdrawn chunks remained indexed. The evaluation checked current scopes, Source revisions and effective intervals before the model saw any evidence. The measurements cover one manual collection with simulated edition schedules. The comparison runner recognizes the three evaluation question patterns. Broader wording, overlapping active versions within a series, and the independently approved G2 set remain to be evaluated.

## 日本語

確定検索APIは `as_of` と `edition_scope=series` を受け取り、登録した版系列のうち、承認済みで指定日に適用される版を検索する。`edition_boundary` を併用すれば切替日でも絞り込める。同日に別々の手順が切り替わる場合は、それぞれの版系列IDを返す。

G2比較ランナーは、各言語の質問文が指定日の運用メモを求めている場合に、この検索条件を適用する。質問の作業部分全体を、取得した有効版の説明と照合し、最上位の一致度と次の系列との差が基準を満たす場合に系列を選ぶ。明示された選択肢が別々の系列に該当する場合も保留する。曖昧な場合は `ambiguous_edition_series` を返し、モデルを呼ばず引用も返さない。系列を特定した後は、従来の矛盾判定と引用照合を行う。一致度のしきい値と質問文の形式は開発評価用である。

両方式の改善前後で、前回と同じ30 Recordの本文を使った。仮想の6月1日に切り替わる4つの版系列を登録し、既存のZIP書き込み資料2件を一つの版系列として扱うことで、ZIPメタデータ一覧と同日に切り替わる別手順を作った。48問は三言語で、照会日だけを示す切替前・当日・後の質問、同日切替で特定可能・曖昧な質問、および訂正・撤回・権限などの確認を含む。2試行で、質問とコーパスのSHA-256、ローカル `lfm3-omni:latest` のダイジェスト、Encoder、上位10件、入力1,952・出力96トークン、温度0、seed 42・43をそろえた。単純RAGも同じ適用条件で絞り、厳密コサイン順に並べた。

訂正前・撤回済みのチャンクを索引に残し、現行権限、Source版、指定時点での適用期間をモデル呼び出し前に確認した。今回の対象は一つのマニュアル群と仮想の版切替である。比較ランナーは評価用に定めた三言語の質問形式に対応する。より幅広い表現、同じ系列内で適用期間が重複する版、人手承認済みの独立評価セットは今後の検証対象となる。

## 简体中文

已确认检索 API 新增 `edition_scope=series`，与 `as_of` 一起使用时，只查找已登记、已批准且在查询日期生效的版本。可以同时指定 `edition_boundary` 进一步限定切换日。多个流程在同一天切换时，结果仍保留各自的版本系列标识。

G2 运行器根据各语言的问题表述识别查询某日适用操作说明的请求。它将完整任务与检索到的有效版本说明对照，只有最高匹配分数及其与次高系列的差距达到阈值才选择系列。如果问题明确列出的备选操作分别匹配不同系列，也会保留回答。保留时返回 `ambiguous_edition_series`，不调用模型，也不返回引用。确定系列后继续使用原有的冲突检查和引用验证。匹配阈值与问题格式属于开发评测设置。

两组及两个模式使用与上次相同的 30 条 Record 正文。语料登记了在模拟 6 月 1 日切换的四个版本系列。将已有的两条 ZIP 写入资料登记为同一系列，为 ZIP 元数据列表提供同日切换的相似场景。48 道题覆盖三种语言，包括仅给查询日期的切换前、当天及之后问题、可区分及含糊的同日切换问题，以及更正、撤回和权限控制。双轮测试使用相同的问题包及语料 SHA-256、本地 `lfm3-omni:latest` 模型摘要、编码器、前 10 条、输入上限 1,952 和输出上限 96 token、温度 0，以及随机种子 42 和 43。简单 RAG 使用相同的资格条件，按精确余弦相似度排序。

测试期间保留了更正前和已撤回的索引分块。在调用模型前检查当前权限、来源版本和适用期。本次测量限于一组手册与模拟切换计划，运行器支持评测所用的三语问题格式。更广泛的提问方式、同一系列有效期重叠及已人工批准的独立评测集仍待验证。

## Reproduce / 再現手順 / 复现步骤

Use an isolated, migrated and seeded database and the same local Ollama model. / 移行・初期データ投入済みの隔離DBと同じローカルOllamaモデルを使う。 / 使用已迁移并初始化的隔离数据库及同一本地 Ollama 模型。

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-confusable-diagnostic.py \
  docs/g2-independent-review-candidates-2026-12-05.json "$run_dir"
python3 scripts/build-g2-edition-series-diagnostic.py "$run_dir"
export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_SHARED_CORPUS=1 G2_EVAL_TRIALS=2
export G2_EVAL_PACKET="$run_dir/series-queries.json"
export G2_EVAL_DISTRACTOR_PACKET="$run_dir/series-distractors.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
export G2_EVAL_CONTEXT_POLICY=matched-group G2_EVAL_EDITION_BOUNDARY=1
for scope in 0 1; do
  G2_EVAL_EDITION_SERIES="$scope" G2_EVAL_OUTPUT="$run_dir/series-$scope.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
  python3 scripts/score-g2-independent.py --diagnostic \
    "$G2_EVAL_PACKET" "$run_dir/series-$scope.jsonl"
done
```
