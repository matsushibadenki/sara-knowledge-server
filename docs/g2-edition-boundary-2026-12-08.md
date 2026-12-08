# G2 edition-boundary questions / G2の版切替時点の質問 / G2 版本切换时点题

2026-12-08 · [Paired observations / 対比較ログ / 成对观测](g2-edition-boundary-2026-12-08.jsonl.gz)

| Metric / 指標 / 指标 | SARA baseline | SARA scoped | Simple RAG baseline | Simple RAG scoped |
| --- | ---: | ---: | ---: | ---: |
| Before / 切替前 / 切换前 | 4/6 | 6/6 | 6/6 | 6/6 |
| On / 切替当日 / 切换当天 | 0/6 | 6/6 | 0/6 | 6/6 |
| After / 切替後 / 切换后 | 4/6 | 6/6 | 4/6 | 6/6 |
| Historical exact answers and exact citations¹ / 時点質問の正答・引用一致¹ / 时点题正答及引用准确¹ | 8/18 | 18/18 | 10/18 | 18/18 |
| Historical wrong-group citations / 時点質問での別ケース誤引用 / 时点题误引其他场景 | 4/18 | 0/18 | 6/18 | 0/18 |
| All exact answers / 全体正答 / 总正答 | 46/66 | 56/66 | 48/66 | 56/66 |
| Forbidden ranking, model input, citations / 除外根拠の混入 / 禁用证据混入 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Input / output tokens per 1,000 queries / 千照会あたり入出力トークン / 每千次查询输入和输出 token | 90,091 / 10,227 | 99,727 / 11,455 | 106,636 / 12,152 | 107,242 / 12,333 |
| End-to-end p95 / 全体 p95 / 总时延 p95 | 820 ms | 973 ms | 892 ms | 961 ms |

¹ Exact answer and exact citation counts were identical. / 正答と引用一致は別集計で同数。 / 正答与引用准确分别计数，结果一致。

| Baseline failure stage / 改善前に失敗した段階 / 改进前失败阶段 | SARA before / on / after | RAG before / on / after |
| --- | ---: | ---: |
| Expected edition missing from top 10 / 上位10件に該当版なし / 前十缺少正确版本 | 2 / 4 / 0 | 0 / 2 / 0 |
| Expected edition retrieved but omitted from model input / 取得後に入力から脱落 / 找到但未进入模型输入 | 0 / 2 / 2 | 0 / 4 / 2 |
| Wrong answer or citation with expected evidence in model input / 根拠入力後の誤答・誤引用 / 输入证据后答错或误引 | 0 / 0 / 0 | 0 / 0 / 0 |

## English

On the cutoff date, the ZIP metadata question retrieved no correct edition in four SARA trials and two RAG trials. In the remaining cutoff-day failures, retrieval found the expected edition and the next stage selected another policy group. Before the cutoff, SARA missed the expected edition on the Chinese configuration question. After the cutoff, both systems retrieved the edition for the Japanese subprocess question and instead passed the signal-sending case to the model. Every baseline failure occurred before the expected evidence reached generation.

Both arms now support an explicit cutoff scope for this evaluation. The runner reads the stated cutoff from the localized question and passes it separately from the requested day. The server accepts `edition_boundary` with confirmed `as_of` and searches editions whose start or end equals the cutoff and whose effective interval contains that day. It scores eligible indexed editions up to ten even if a vector score is negative. Simple RAG applies the same scope and retains exact cosine ranking. Both keep the same policy-group selection, model prompt, conflict guard and citation validation. A boundary with no eligible edition returns no candidates. Current read scopes, approval and Source revision checks still apply, and the old and withdrawn index chunks were present during the benchmark.

The rerun used the previous 30-Record corpus, 33 questions, model digest for local `lfm3-omni:latest`, `char-ngram-hash/1`, 1,952 input and 96 output tokens, temperature zero, and seeds 42 and 43. The hashes of the corpus and question packet matched the previous report. Every nonhistorical ranking remained identical between the two policies in this rerun. Three underlying questions, one per phase, were translated into three languages and repeated twice. The on-date result covers one underlying ZIP task. Ambiguous or unstated cutoffs, many editions sharing a date, and the independently approved G2 set remain to be evaluated.

## 日本語

切替当日のZIPメタデータの質問では、SARAの4試行と単純RAGの2試行で正しい版が上位10件に入らなかった。残りの当日の失敗は、正しい版を取得できた後で別の運用ケースを選んでいた。切替前は簡体字中国語の設定読み込みの質問でSARAが該当版を取得できなかった。切替後は日本語の子プロセス終了待ちの質問で、両方式とも該当版を取得したものの、シグナル送信のケースをモデルに渡していた。改善前の失敗はすべて、正しい根拠がモデルに届く前に起きていた。

評価ランナーは質問に明記された切替日を読み取り、照会日と別に渡す。SARAの確定検索では `as_of` と `edition_boundary` を受け取り、切替日に開始または終了し、照会日に有効な版を検索する。対象の索引済み版はコサイン類似度が負でも順位付けし、上位10件に収める。単純RAGも同じ絞り込みを行い、厳密コサイン順を使う。両方式の運用ケース選択、モデルへの指示、矛盾判定、引用照合は従来と同じ。該当する版がなければ空を返す。現在の読取権限・承認・Sourceの版を確認し、比較中は訂正前と撤回済みのチャンクを索引に残した。

前回と同じ30 Record・33問を使い、ローカルの `lfm3-omni:latest` のモデルダイジェスト、`char-ngram-hash/1`、入力1,952・出力96トークン、温度0、seed 42・43をそろえた。コーパスと質問のハッシュも前回と一致した。時点以外の48照会は改善前後で両方式とも検索順位が一致した。時点質問の内訳は、切替前・当日・後に各1種類の質問を三言語に訳して2回ずつ試したもので、当日はZIPの1種類に限られる。切替日が曖昧な場合、同日に切り替わる文書が多い場合、人手承認済みの独立セットでの精度は今後の評価対象となる。

## 简体中文

换版当天的 ZIP 元数据题中，SARA 有四次、简单 RAG 有两次未在前十条中找到正确版本。当天其余失败在检索到正确版本后选错了策略组。切换前，SARA 在简体中文的配置读取题中未找到正确版本。切换后，日语子进程退出等待题中两组均检索到正确版本，但将发送信号的策略组交给了模型。基线失败均发生在正确证据到达生成模型之前。

评测运行器从各语言问题中读取明确写出的切换日，并与查询日期分开传入。SARA 已确认检索接收 `as_of` 与 `edition_boundary`，只检索在切换日开始或结束且在查询日有效的版本。合格版本的索引分块即使余弦分数为负也会参与排序，结果最多十条。简单 RAG 使用同样的过滤范围和精确余弦排序。两组沿用相同的策略组选择、模型提示、冲突判断及引用验证。无合格版本时返回空结果。查询仍检查当前权限、审核与来源版本，测试期间保留了更正前和已撤回的索引分块。

复测沿用 30 条 Record 和 33 道题，使用本地 `lfm3-omni:latest` 的同一模型摘要、`char-ngram-hash/1`、输入上限 1,952 与输出上限 96 token、温度 0、随机种子 42 和 43。语料和问答包的哈希均与上次一致，两组的 48 次非时点查询排序在改进前后保持一致。三个时段各有一道不同的原题，译为三种语言并重复两轮。当天结果仅包含一个 ZIP 任务。切换日不明确、多个版本同日切换以及已人工批准的独立评测集仍待验证。

## Reproduce / 再現手順 / 复现步骤

Use an isolated, migrated and seeded database and the same local model. / 移行・初期データ投入済みの隔離DBと同じローカルモデルを使う。 / 使用已迁移、初始化的隔离数据库和相同的本地模型。

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-confusable-diagnostic.py \
  docs/g2-independent-review-candidates-2026-12-05.json "$run_dir"
export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_SHARED_CORPUS=1 G2_EVAL_TRIALS=2
export G2_EVAL_PACKET="$run_dir/confusable-queries.json"
export G2_EVAL_DISTRACTOR_PACKET="$run_dir/confusable-distractors.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
export G2_EVAL_CONTEXT_POLICY=matched-group
for scope in 0 1; do
  G2_EVAL_EDITION_BOUNDARY="$scope" G2_EVAL_OUTPUT="$run_dir/scope-$scope.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
  python3 scripts/score-g2-independent.py --diagnostic \
    "$G2_EVAL_PACKET" "$run_dir/scope-$scope.jsonl"
done
```
