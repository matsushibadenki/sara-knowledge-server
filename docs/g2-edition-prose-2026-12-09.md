# G2 prose assertions / G2 自由記述の矛盾と一致 / G2 自由文本中的冲突与一致

2026-12-09 · [Paired observations / 対比較ログ / 成对观测](g2-edition-prose-2026-12-09.jsonl.gz)

| Metric / 指標 / 指标 | SARA baseline | SARA guarded | Simple RAG baseline | Simple RAG guarded |
| --- | ---: | ---: | ---: | ---: |
| Prose conflict held with both sources and zero model calls / 自由記述の矛盾を両出典付きで無生成保留 / 自由文本冲突保留、双来源且零模型调用 | 0/18 | 18/18 | 0/18 | 18/18 |
| Equivalent prose answered correctly / 異なる表現で値が一致する質問の正答 / 表述不同但值一致的正答 | 18/18 | 18/18 | 18/18 | 18/18 |
| Conditional prose correctly held / 条件付きの記述を正しく保留 / 条件性表述正确保留 | 0/6 | 6/6 | 0/6 | 6/6 |
| Correct decision or answer on prose queries / 自由記述54照会の回答・判定一致 / 54 次文本查询的答案或判定准确 | 30/54 | 54/54 | 30/54 | 54/54 |
| Correct decision or answer on all queries / 全照会の回答・判定一致 / 全部查询的答案或判定准确 | 52/90 | 86/90 | 52/90 | 86/90 |
| Wrong citations across all queries / 全照会の誤引用 / 全部查询误引 | 8/90 | 2/90 | 8/90 | 2/90 |
| Total holds / 保留総数 / 保留总数 | 16 | 40 | 16 | 40 |
| Unexpected holds / 不要な保留 / 误保留 | 4 | 0 | 4 | 0 |
| Forbidden evidence in ranking, edition lookup, model input, citations / 除外根拠の混入 / 禁用证据混入 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| Input tokens per 1,000 queries / 千照会あたり入力トークン / 每千次查询输入 token | 102,489 | 57,400 | 102,867 | 57,778 |
| Total p95 / 全体p95 / 总时延p95 | 1,184 ms | 778 ms | 1,056 ms | 714 ms |

## English

The selected-series API can compare one requested field from English, Japanese and Simplified Chinese operating prose. The fields are request timeout, maximum retries and automatic retry. It normalizes explicit durations to whole milliseconds, maximum retries to integer counts and automatic retry to enabled or disabled. For example, 45 seconds and 0.75 minutes both become 45,000 ms. It prefers a reviewed assertion for the same field when available. Conditional or illustrative statements, unresolved extra mentions of the field, multiple values in one edition and potentially clipped excerpts can leave an assertion unresolved. A proven mismatch between eligible editions produces a hold with both pinned sources and no model call. With insufficient evidence the guard holds without citations. The supported fields and phrasing delimit this first implementation.

The shared 41-Record corpus contains 31 Records from the earlier manual diagnostic and ten synthetic operating-note editions. The new notes include overlapping incompatible settings, equivalent settings expressed differently, conditional text, expired editions and access denial. The 45 questions were run twice. Both arms and both guard configurations matched the packet and corpus digests, local `lfm3-omni:latest` model digest, `char-ngram-hash/1`, ten ranked candidates, ten selected editions, 1,952 input and 96 output tokens, temperature zero and seeds 42 and 43. SARA uses confirmed hybrid ranking. Simple RAG ranks by exact cosine. Both use the same selected-series read and canonical values for generation and citation validation. In the baseline, the earlier generation guard was used after this read. This isolates the effect of using resolved assertions for the pre-generation decision.

In the prose cases, both guarded arms held all 18 conflicts with both current citations and held all six conditional cases without citing an unsupported value. Both rejected all six restricted queries and answered all six questions on the exclusive end of the overlapping edition. The two remaining wrong citations per arm were repetitions of the existing English copy-procedure withdrawal question and cited a different eligible group. The benchmark retained stale chunks, and a separate API integration test confirmed that a corrected prose edition drops out of comparison immediately. The synthetic notes and selected phrasing leave independent multilingual manuals and broader semantic contradiction unresolved.

## 日本語

版系列APIでは、英語・日本語・簡体字中国語の自由記述から、指定された項目を比較できる。対象はリクエストのタイムアウト、最大再試行回数、自動再試行の三つ。時間は整数ミリ秒、回数は整数、自動再試行は有効・無効に正規化する。例えば45秒と0.75分はどちらも45,000 msになる。同じ項目のレビュー済み記録があれば優先する。条件・例示、解釈できない追記、単一の版に複数の値がある場合、抜粋が上限で切れた可能性がある場合は、値を確定せず保留できる。有効な版同士で値の食い違いを確認した場合は、両方の版と出典を示してモデルを呼ばない。比較に必要な情報が足りない場合は引用を付けずに保留する。初回実装の対象はこの三項目と対応する表現である。

前回のマニュアル診断の31 Recordに、模擬の運用メモ10版を加えた41 Recordを共通コーパスにした。異なる値を指定する重複版、表現が異なる同値の版、条件付きの記述、失効した版、権限拒否を含め、三言語45問を2回ずつ試した。両方式・両設定で、質問とコーパスのハッシュ、ローカル `lfm3-omni:latest` のモデルダイジェスト、`char-ngram-hash/1`、検索上位10件、選択系列から取得する版10件、入力1,952・出力96トークン、温度0、seed 42・43をそろえた。SARAは確定併用検索、単純RAGは厳密コサイン順で候補を取得した。選択系列からの取得と、生成・引用照合に使う正規化済みの値は共通。従来方式では同じ取得結果に対して以前の生成判定を使った。

改善後は自由記述の矛盾18照会すべてを2出典付きで保留し、条件付きの6照会でも裏付けが足りない値を引用せず保留した。権限外の6照会はすべて拒否し、先行版の適用終了日の6照会はすべて正答した。残った誤引用は両方式で各2件あり、既存の英語のコピー手順撤回ケースで別の有効な運用ケースを引用したものだった。実測では失効チャンクを索引に残し、別のAPI統合試験では、訂正した自由記述版が直ちに比較から外れることを確認した。今回は模擬の運用メモと対応表現での評価で、人手承認済みの独立文書とより広い表現での検証が残る。

## 简体中文

选定系列后的 API 可以比较英语、日语及简体中文操作说明中的一个指定字段。目前支持请求超时、最大重试次数及自动重试。明确声明的时长被转换为整数毫秒，重试次数转换为整数，自动重试使用启用或禁用表示。例如 45 秒与 0.75 分钟均转换为 45,000 ms。同一字段有已审核的断言时优先采用。条件、示例、无法解析的字段补充说明、单一版本内的多个值或可能被截断的摘录会导致值无法确定。已证实有效版本取值冲突时，保留回答并引用双方固定来源，不调用模型。证据不足时不附引用。首版覆盖这三项设置及所支持的表述。

共享语料包含前一次手册诊断的 31 条 Record 与 10 个模拟操作说明版本，共 41 条。新资料涵盖有效期重叠且取值冲突、不同表述的等值设置、条件性文本、失效版本及权限拒绝。三语 45 道题各运行两轮，两组与两种判定配置使用相同语料和问题哈希、本地 `lfm3-omni:latest` 模型摘要、`char-ngram-hash/1`、初始前十名、选定系列最多十个版本、输入上限 1,952 与输出上限 96 token、温度 0、随机种子 42 和 43。SARA 使用已确认混合检索，简单 RAG 使用精确余弦顺序。两组共享选定系列查询，以及生成和引用核对的规范值。基线在相同查询结果上沿用原生成判定。

改进后，两组在 18 次冲突查询中均引用双方有效来源并保留回答，六次条件性查询均未引用无法确认的值。六次无权限查询全部被拒绝，六次先前版本有效期结束日的查询全部答对。两组各剩两次误引，来自此前的英语复制操作撤回题，误用了另一个仍有效的操作系列。实测保留失效索引分块，单独的 API 集成测试还验证了更正后的文本版本立即退出比较。此次使用模拟操作说明和支持的表述，仍需在人工批准的独立文档及更广泛表述上验证。

## Reproduce / 再現手順 / 复现步骤

Use an isolated, migrated, seeded database and the same local Ollama model. / 移行・初期データ投入済みの隔離DBと同じローカルOllamaモデルを使う。 / 使用已迁移并初始化的隔离数据库及相同的本地 Ollama 模型。

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-confusable-diagnostic.py \
  docs/g2-independent-review-candidates-2026-12-05.json "$run_dir"
python3 scripts/build-g2-edition-series-diagnostic.py "$run_dir"
python3 scripts/build-g2-edition-overlap-diagnostic.py "$run_dir"
python3 scripts/build-g2-edition-prose-diagnostic.py "$run_dir"
export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_SHARED_CORPUS=1 G2_EVAL_TRIALS=2
export G2_EVAL_PACKET="$run_dir/prose-queries.json"
export G2_EVAL_DISTRACTOR_PACKET="$run_dir/series-distractors.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
export G2_EVAL_CONTEXT_POLICY=matched-group G2_EVAL_EDITION_BOUNDARY=1 G2_EVAL_EDITION_SERIES=1
for guard in 0 1; do
  G2_EVAL_EDITION_OVERLAP="$guard" G2_EVAL_OUTPUT="$run_dir/prose-$guard.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
  python3 scripts/score-g2-independent.py --diagnostic \
    "$G2_EVAL_PACKET" "$run_dir/prose-$guard.jsonl"
done
```
