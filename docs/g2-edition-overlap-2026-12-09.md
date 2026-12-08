# G2 overlapping editions / G2の適用期間が重なる版 / G2 有效期重叠的版本

2026-12-09 · [Paired observations / 対比較ログ / 成对观测](g2-edition-overlap-2026-12-09.jsonl.gz)

| Metric / 指標 / 指标 | SARA baseline | SARA overlap guard | Simple RAG baseline | Simple RAG overlap guard |
| --- | ---: | ---: | ---: | ---: |
| Overlap held with both sources and zero model calls / 矛盾保留・両出典・モデル呼び出しなし / 冲突保留、双来源且零模型调用 | 0/12 | 12/12 | 0/12 | 12/12 |
| Overlap with a model call / 矛盾照会でのモデル呼び出し / 冲突查询中的模型调用 | 12/12 | 0/12 | 12/12 | 0/12 |
| Agreement answered correctly / 一致する重複版での正答 / 重叠版本一致时的正答 | 2/6 | 6/6 | 2/6 | 6/6 |
| Before overlap and on exclusive end answered correctly / 重複前・終了日の正答 / 重叠前及结束日正答 | 12/12 | 12/12 | 12/12 | 12/12 |
| Restricted overlap denied / 重複版の権限外照会を拒否 / 重叠版本无权限查询被拒绝 | 6/6 | 6/6 | 6/6 | 6/6 |
| Exact answers or decisions / 全体の回答・判定一致 / 总体答案或判定准确 | 100/126 | 116/126 | 100/126 | 116/126 |
| Wrong citations / 全体の誤引用 / 总体误引 | 6/126 | 6/126 | 8/126 | 8/126 |
| Unexpected holds / 不要な保留 / 误保留 | 6 | 2 | 4 | 0 |
| Forbidden ranking, edition lookup, model input, citations / 除外根拠の混入 / 禁用证据混入 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| Input tokens per 1,000 queries / 千照会あたり入力トークン / 每千次查询输入 token | 88,683 | 72,762 | 92,619 | 76,698 |
| End-to-end p95 / 全体 p95 / 总时延 p95 | 982 ms | 969 ms | 1067 ms | 997 ms |

The conflict metric requires the correct hold, both expected current citations and zero model calls. The wrong-citation count measures unexpected references. It counts a missing counterpart separately through citation accuracy. The remaining six SARA and eight simple RAG wrong citations came from questions outside the new overlap cases.

矛盾保留の成功には、正しい保留理由、有効な両出典、モデル呼び出し0回が必要となる。誤引用は期待外の出典を数え、片方の引用が欠けた場合は引用一致で失敗とする。改善後に残ったSARAの誤引用6件と単純RAGの8件は、今回追加した重複版の質問以外で発生した。

冲突保留成功要求正确的保留理由、两份预期有效来源及零模型调用。误引统计预期集合之外的引用，缺少一方证据则由引用准确性单独计为失败。改进后 SARA 的六次和简单 RAG 的八次剩余误引均来自本次新增重叠版本题之外。

## English

After selecting an edition series, both arms read its effective editions directly with the same bounded lookup. This checks current read scopes, approval, pinned Source revision and the half-open validity interval. Lookup does not depend on the relevance ranking or the stated cutoff. A revision absent from the first search response can still be part of the selected series. Each version can carry a reviewed assertion with a key for a single-valued policy field and a canonical value. Different values for one key yield `conflicting_evidence` and cite the effective versions for each value without dispatching the model. Matching values allow normal generation. Equal assertions and byte-identical excerpts contribute one model input while all versions stay in the evidence response. Missing assertions on overlapping editions and truncated evidence without an observed conflict lead to an incomplete-evidence hold.

The 31-Record corpus extends the previous manual corpus with a matching reprint. The ZIP writing series assigns different approved API choices during June 1–14, then expires the earlier edition on June 15. A second edition with the same choice becomes effective on July 1. The 63 questions cover three languages with two trials per question. Both arms and both guard configurations matched the question and corpus hashes, the local `lfm3-omni:latest` model digest and encoder, seeds 42 and 43, temperature zero, ten ranked Records, ten editions in the selected lookup, and 1,952 input and 96 output tokens per model call. SARA uses confirmed hybrid ranking and simple RAG uses exact cosine. Both share the selected-series lookup. The baseline uses the earlier generation guard after that same lookup.

The benchmark retained stale index chunks. A separate API integration test placed corrected and withdrawn Sources inside the very same series and confirmed their exclusion while both chunks remained indexed. It also checked the day before overlap, its first and last days, the exclusive end, agreement, truncation, and denial of a key missing source read scope. Results concern the reviewed assertion fields in a simulated schedule. General prose contradiction detection, larger series and the human-approved independent G2 set remain to be evaluated.

## 日本語

版系列を選んだ後、両方式は件数上限をそろえて、その系列の有効な版を直接取得する。現在の読取権限・承認・Source版と、終了日を含まない適用期間を確認する。検索順位や明示された切替日に依存しないため、初回結果に含まれなかった版も取得できる。各版には単一値を取る方針項目と比較用の値をレビュー済みメタデータとして付けられる。同じ項目で値が食い違えば `conflicting_evidence` とし、モデルを呼ばず、値ごとの有効版を引用する。一致する場合は通常の生成に進む。項目・値と抜粋がすべて一致する版は根拠の応答に残し、モデルには一つだけ渡す。重複版に比較用の記録がない場合や、取得分だけでは矛盾が確認できず上限で切れた場合は、根拠不足として保留する。

前回のマニュアル群に、同じ方針を記した再掲版を1件加えた31 Recordを使った。ZIP書き込みの系列では6月1日から14日まで二つの承認版で指定APIが食い違い、15日に先行版の適用が終了する。7月1日には同じAPIを指定する再掲版が有効になる。三言語63問を2回ずつ試し、両方式と判定変更の前後で、質問・コーパスのハッシュ、ローカル `lfm3-omni:latest` のダイジェスト、Encoder、seed 42・43、温度0、検索上位10件、選択系列の取得10件、モデル入力1,952・出力96トークンをそろえた。SARAは確定併用検索、単純RAGは厳密コサイン順を使い、選択した系列は同じAPIで取得した。従来方式も同じ系列を取得し、従来の生成判定を適用した。

実測中は失効チャンクを索引に残した。別のAPI統合試験では同一系列内に訂正・撤回された出典を置き、双方の古いチャンクが残っていても除外されたことを確認した。重複前日・初日・最終日・終了日、内容一致、取得上限、Source読取権限のない鍵の拒否も検証した。今回の結果の対象は、仮想の適用日とレビュー済みの比較項目である。自由記述の矛盾や規模の大きい版系列、人手承認済みの独立セットは今後の評価対象となる。

## 简体中文

选定版本系列后，两组使用相同上限直接获取查询日有效的版本，检查当前读取权限、审核、来源绑定以及左闭右开的有效期。查找无需使用相关性排名或声明的切换日，因此首次搜索遗漏的版本仍可纳入证据。每个版本可以附带经审核的断言，用单值策略字段及规范字符串记录结论。同一字段存在不同值时返回 `conflicting_evidence`，在不调用模型的情况下引用各值所对应的有效版本。值一致时可继续生成。断言和摘录完全相同的版本均保留在证据响应中，但只有一条进入模型。重叠版本缺少断言，或结果截断且已取得材料无法证实冲突时，保留回答。

沿用上次的手册语料，增加一条结论相同的再发布版，共 31 条 Record。ZIP 写入系列在 6 月 1 日至 14 日有两个指定不同 API 的有效版本，旧版于 15 日起失效。7 月 1 日起，选择同一 API 的再发布版生效。三语 63 题各运行两轮。两组及两个判定配置使用相同的问题包和语料哈希、本地 `lfm3-omni:latest` 模型摘要、编码器、随机种子 42 和 43、温度 0、初次检索 10 条、选定系列获取 10 条、每次模型调用输入 1,952 与输出 96 token 的预算。SARA 使用已确认混合检索，简单 RAG 使用精确余弦排名。两组共享选定系列查询，基线在取得相同系列后继续使用原生成判定。

实测保留了失效索引分块。独立的 API 集成测试在同一系列中更正及撤回来源，并确认旧分块仍存在时来源已被排除。集成测试也覆盖重叠前一天、首日、末日、区间结束日、断言一致、条数限制及缺少来源读取权限的拒绝。结果针对模拟时间表及已审核的断言字段。自然语言冲突识别、更大版本系列及人工批准的独立 G2 评测集仍待验证。

## Reproduce / 再現手順 / 复现步骤

Use an isolated, migrated, seeded database and the same local Ollama model. / 移行・初期データ投入済みの隔離DBと同じローカルOllamaモデルを使う。 / 使用已迁移并初始化的隔离数据库及相同的本地 Ollama 模型。

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-confusable-diagnostic.py \
  docs/g2-independent-review-candidates-2026-12-05.json "$run_dir"
python3 scripts/build-g2-edition-series-diagnostic.py "$run_dir"
python3 scripts/build-g2-edition-overlap-diagnostic.py "$run_dir"
export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_SHARED_CORPUS=1 G2_EVAL_TRIALS=2
export G2_EVAL_PACKET="$run_dir/overlap-queries.json"
export G2_EVAL_DISTRACTOR_PACKET="$run_dir/series-distractors.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
export G2_EVAL_CONTEXT_POLICY=matched-group G2_EVAL_EDITION_BOUNDARY=1 G2_EVAL_EDITION_SERIES=1
for guard in 0 1; do
  G2_EVAL_EDITION_OVERLAP="$guard" G2_EVAL_OUTPUT="$run_dir/overlap-$guard.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
  python3 scripts/score-g2-independent.py --diagnostic \
    "$G2_EVAL_PACKET" "$run_dir/overlap-$guard.jsonl"
done
```
