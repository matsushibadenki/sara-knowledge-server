# G2 context selection with confusable documents / G2の紛らわしい文書での根拠選択 / G2 易混淆文档的证据选择

2026-12-08 · [Paired observations / 対比較ログ / 成对观测](g2-confusable-context-2026-12-08.jsonl.gz)

| Metric / 指標 / 指标 | SARA leading | SARA matched | RAG leading | RAG matched |
| --- | ---: | ---: | ---: | ---: |
| Exact answer / 正答 / 回答正确 | 30/66 | 46/66 | 28/66 | 48/66 |
| Historical answer / 時点質問の正答 / 时点题正答 | 4/18 | 8/18 | 4/18 | 10/18 |
| Exact citations / 引用一致 / 引用准确 | 30/66 | 46/66 | 28/66 | 48/66 |
| Wrong-group citation / 別ケースの誤引用 / 误引其他策略组 | 24/66 | 10/66 | 30/66 | 14/66 |
| Wrong citation when rank one is wrong / 首位が別ケースのときの誤引用 / 首位错误时的误引 | 24/28 | 10/28 | 30/36 | 14/36 |
| Forbidden ranking, input, citations / 除外根拠混入 / 禁用证据混入 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Input tokens per 1,000 queries / 千照会あたり入力トークン / 每千次查询输入 token | 86,061 | 90,091 | 102,576 | 106,636 |
| End-to-end p95 / 全体p95 / 总时延p95 | 1204 ms | 1109 ms | 1094 ms | 1025 ms |

## English

The G2 runner now offers `matched-group`. It compares the task clause against the localized descriptions of eligible top-10 results, omitting the API name at the start of each description. It uses Sørensen–Dice similarity on normalized character bigrams and trigrams. The best score per group must reach 0.24 and improve on rank one's group by at least 0.07 to switch. The runner passes all retrieved evidence from the selected group to the conflict guard, and confines generation and final citations to that group. Group membership comes from the indexed fixtures. The selector does not receive the expected group or answer.

The diagnostic added 14 corpus-only lookalikes to the original 16 Records from seven Python 3.12 manual families and paraphrased the 33 questions. Both arms ran twice with the same corpus, `char-ngram-hash/1`, local `lfm3-omni:latest` model digest, 10 retrieval slots, 1,952 input and 96 output tokens, temperature 0, and seeds 42 and 43. All 66 rankings per arm matched across policies. The new policy selected a different group on 20 SARA queries and 24 RAG queries. Historical questions cover before, on and after a simulated edition switch. With the new policy the historical score was 4/6 in English and 2/6 in Japanese for both arms, and 2/6 for SARA and 4/6 for RAG in Simplified Chinese.

The diagnostic checked six queries each for corrections, withdrawals and denied access. It verified that stale chunks remained indexed and observed zero obsolete, withdrawn, out-of-period or unauthorized evidence in the ranking, model input or citations. The scoring also distinguishes eligible evidence cited for the wrong task. With the new policy, SARA had fewer wrong-group citations and used fewer input tokens than simple RAG. Simple RAG answered two more questions correctly overall and two more historical questions. Historical accuracy and cross-group citations remain unresolved. The matcher is opt-in for the evaluation runner and uses fixture group metadata. These are development measurements on one manual collection. Formal G2 comparison still requires the independently reviewed evaluation set and operational measurements.

## 日本語

G2比較ランナーに `matched-group` を追加した。検索上位10件のうち利用可能な根拠について、質問の作業部分を各言語の出典説明と照合する。説明冒頭のAPI名を外し、正規化した文字の2-gramと3-gramでSørensen–Dice類似度を計算する。運用ケースごとの最高点を比較し、0.24以上かつ検索首位のケースを0.07以上上回った場合に切り替える。選んだケースから取得できた根拠をすべて矛盾判定に渡し、生成と最終引用もそのケース内に絞る。ケースの所属には評価データのメタデータを使う。正解のケースや回答は選択器に渡さない。

Python 3.12公式マニュアルの7系列に由来する既存16 Recordに、紛らわしい資料14件を加えた。採点する33問は質問の作業部分を言い換えた。両方式で同じコーパス、`char-ngram-hash/1`、ローカルの `lfm3-omni:latest` の同一ダイジェスト、上位10件、入力1,952・出力96トークン、温度0、seed 42・43を用いた。各方式66照会の検索順位は従来方式と一致し、モデルに渡すケースはSARAで20件、単純RAGで24件切り替わった。時点質問は仮想の版切替前・当日・後を含む。改善後の時点質問は、英語が両方式とも4/6、日本語が両方式とも2/6、簡体字中国語がSARAで2/6、単純RAGで4/6だった。

訂正・撤回・権限拒否は各6照会を検証した。失効したチャンクが索引に残ることを確認した上で、訂正前・撤回済み・指定時点に適用外・権限外の根拠の混入は、検索結果・モデル入力・最終引用とも0件だった。利用可能でも別の運用ケースの根拠を引用した場合は誤引用に数えた。改善後のSARAは単純RAGより誤引用が少なく、入力トークンも少なかった。単純RAGは全体と時点質問でそれぞれ2件多く正答した。時点質問の精度と誤引用には改善の余地が残る。評価ランナーで明示的に有効にする機能で、今回の結果は一つのマニュアル群での開発計測である。G2の正式判定には、人手承認済みの独立評価と運用測定が必要となる。

## 简体中文

G2 对照运行器新增 `matched-group`。它将问题中的任务描述与前十条合格证据的本地化说明进行比较。去掉说明开头的 API 名称后，按归一化的字符二元组和三元组计算 Sørensen–Dice 相似度。只有当某策略组的最高分达到 0.24，且至少比首位结果所属策略组高 0.07 时，才切换策略组。所选组内检索到的全部证据都参与冲突判断，生成输入和最终引用也限于该组。分组使用评测文档的元数据，选择器不会读取正确策略组或参考答案。

在来自七个 Python 3.12 手册系列的 16 条 Record 上加入了 14 条易混淆文档，并改写了 33 道计分题的任务描述。两组使用相同语料、`char-ngram-hash/1`、本地 `lfm3-omni:latest` 模型摘要，最多检索 10 条，输入和输出预算分别为 1,952 和 96 token，温度为 0，随机种子为 42 和 43。每组 66 次查询的检索排序与原方案一致。SARA 有 20 次改选策略组，简单 RAG 有 24 次。时点题覆盖模拟版本切换前、当天及之后。使用新方案后，英语时点题两组均答对 4/6，日语均答对 2/6，简体中文则是 SARA 2/6、简单 RAG 4/6。

更正、撤回和拒绝访问各验证了六次查询。测试确认过期索引分块仍然存在。检索结果、模型输入及最终引用均未混入旧版、撤回、指定时点不适用或未授权的证据。将合格证据误用于其他任务也计为误引。改进后，SARA 的误引和输入 token 均少于简单 RAG。简单 RAG 的总正答数及时点题正答数各多两次。时点准确率和跨组误引仍需改善。新方案需要在评测运行器中主动启用，此次数据仅来自一组手册。G2 正式判断仍须依赖经人工批准的独立评测及运行测量。

## Reproduce / 再現手順 / 复现步骤

Use the same isolated PostgreSQL and local Ollama setup as the [shared-corpus protocol](g2-independent-shared-2026-12-08.md#reproduction--再現手順--复现步骤). / 横断検索試験と同じ隔離DBとローカルOllamaを使う。 / 使用与跨文档测试相同的隔离数据库与本地 Ollama。

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-confusable-diagnostic.py \
  docs/g2-independent-review-candidates-2026-12-05.json "$run_dir"
export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_SHARED_CORPUS=1 G2_EVAL_TRIALS=2
export G2_EVAL_PACKET="$run_dir/confusable-queries.json"
export G2_EVAL_DISTRACTOR_PACKET="$run_dir/confusable-distractors.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
for policy in leading-group matched-group; do
  G2_EVAL_CONTEXT_POLICY="$policy" G2_EVAL_OUTPUT="$run_dir/$policy.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
  python3 scripts/score-g2-independent.py --diagnostic \
    "$G2_EVAL_PACKET" "$run_dir/$policy.jsonl"
done
```
