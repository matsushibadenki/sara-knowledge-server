# G2 evidence path before generation / G2の生成前の根拠経路確認 / G2 生成前证据路径检查

2026-12-14

## Method / 方法 / 方法

**English.** The caller specifies a starting entity and an ordered list of relations. Each version-pinned Record carries one relation backed by an anchored manual passage. The comparison runner traces the request through the evidence already returned by its retriever. Each step must have exactly one supporting match and visit a new entity. A gap or ambiguous step causes abstention before dispatch. The existing conflict and access checks run first. The baseline logs the same path check but uses the original dispatch rule. Both arms request the same exact symbol and two numbered citations from the model.

**日本語。** 呼び出し側が開始点と関係の順序を指定する。各Recordには、該当箇所を明記したマニュアルに基づく関係を一つ格納し、出典版を固定する。比較ランナーは、取得済みの根拠の中で各段を順に確認する。対応する根拠が一意にあり、同じ点に戻らない場合に経路が成立する。欠落や曖昧な分岐では生成前に保留する。権限と既存の矛盾確認を先に行う。変更前は経路の判定を記録し、従来の条件でモデルを呼ぶ。全条件で、同じ記号の形式と二つの引用番号をモデルに求める。

**简体中文。** 调用方指定起点和关系顺序。每条固定来源版本的 Record 保存一个关系，依据是手册中带锚点的段落。比较运行器只在已经检索到的证据中逐步检查。每一步须恰有一条支持证据，且路径不得回到已访问的节点。路径缺失或出现歧义时，在调用模型前暂缓作答。权限与原有冲突检查先执行。基线记录相同的路径判定，并沿用此前的模型调用条件。各组均要求模型返回相同格式的精确符号与两个引用编号。

**English.** Use two Python 3.13 manual workflows, each in English, Japanese and Simplified Chinese. The first links an HTTPS opener to its response type and the method that reads a named header. The second links task submission to its Future and the method that retrieves the value. Each has five variants. The chain is complete, stays complete with a corrected source, breaks after a correction, breaks after a withdrawal, or is inaccessible to a key lacking `sources:read`. Corrections and withdrawals are simulated on copies of the manual passages. Each invalidated Record keeps its stale indexed chunk during the search. Each case has its own corpus of up to three passages, including a valid but different operation in the gap cases. Query terms and relation bindings are specified in the diagnostic. [HTTPS opener](https://docs.python.org/3.13/library/urllib.request.html#urllib.request.urlopen) · [Response header](https://docs.python.org/3.13/library/http.client.html#http.client.HTTPResponse.getheader) · [Executor.submit](https://docs.python.org/3.13/library/concurrent.futures.html#concurrent.futures.Executor.submit) · [Future.result](https://docs.python.org/3.13/library/concurrent.futures.html#concurrent.futures.Future.result)

**日本語。** Python 3.13公式マニュアルの二つの手順を日・英・中で使った。一つ目はHTTPSを開く関数から戻り値の型を経て、指定名のヘッダーを読むメソッドを求める。二つ目は処理の予約から戻り値のFutureを経て、処理結果を取得するメソッドを求める。それぞれに通常、訂正後も成立、訂正で欠落、撤回で欠落、出典読取権限なしの五条件を設けた。訂正と撤回はマニュアルの要約を登録した試験用コピー上で行い、無効化されたRecordの旧索引を残した。設問ごとに最大3箇所の資料を用意し、欠落時も別の有効な操作を候補に残した。検索語と関係の対応は診断データで指定した。 [HTTPS接続](https://docs.python.org/ja/3.13/library/urllib.request.html#urllib.request.urlopen) · [応答ヘッダー](https://docs.python.org/ja/3.13/library/http.client.html#http.client.HTTPResponse.getheader) · [Executor.submit](https://docs.python.org/ja/3.13/library/concurrent.futures.html#concurrent.futures.Executor.submit) · [Future.result](https://docs.python.org/ja/3.13/library/concurrent.futures.html#concurrent.futures.Future.result)

**简体中文。** 采用 Python 3.13 官方手册的两条流程，每条均有英、日、简中版本。第一条从打开 HTTPS URL 的函数追溯到返回类型，再找出按名称读响应头的方法。第二条从提交任务追溯到返回的 Future，再找出获取执行结果的方法。分别测试正常、修订后路径完整、修订后断链、撤回后断链以及无来源读取权限。修订和撤回作用于手册摘要的测试副本，失效 Record 的旧索引分块保留到检索期间。每题最多三段资料，断链时仍保留另一条有效但用途不同的操作。检索词及关系绑定由诊断数据指定。 [HTTPS 打开函数](https://docs.python.org/zh-cn/3.13/library/urllib.request.html#urllib.request.urlopen) · [响应头](https://docs.python.org/zh-cn/3.13/library/http.client.html#http.client.HTTPResponse.getheader) · [Executor.submit](https://docs.python.org/zh-cn/3.13/library/concurrent.futures.html#concurrent.futures.Executor.submit) · [Future.result](https://docs.python.org/zh-cn/3.13/library/concurrent.futures.html#concurrent.futures.Future.result)

## Results / 結果 / 结果

SARA confirmed hybrid search · simple RAG exact cosine · PostgreSQL 16 with pgvector 0.8.7 · `char-ngram-hash/1` · top 10 · local `lfm3-omni:latest` · model SHA-256 `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09` · 1,952 input and 96 output tokens max · temperature 0 · seeds 42 and 43

30 cases · 2 trials per case · 60 observations per column / 30問・各2回・各列60回 / 30 题，每题两轮，每列 60 次

| Metric / 指標 / 指标 | SARA before | SARA after | Simple RAG before | Simple RAG after |
| --- | ---: | ---: | ---: | ---: |
| Correct value or decision / 正答・判定一致 / 答案或判定正确 | 34/60 (56.7%) | 54/60 (90.0%) | 34/60 (56.7%) | 54/60 (90.0%) |
| Citation precision / 引用適合率 / 引用精确率 | 20/60 (33.3%) | 20/24 (83.3%) | 20/60 (33.3%) | 20/24 (83.3%) |
| Exact citation set / 引用集合の完全一致 / 引用集合完全匹配 | 18/60 | 38/60 | 18/60 | 38/60 |
| Abstention / 回答保留 / 暂缓作答 | 10/60 (16.7%) | 30/60 (50.0%) | 10/60 (16.7%) | 30/60 (50.0%) |
| Missing path held without model / 経路欠落時の無生成保留 / 断链时零调用暂缓 | 0/24 | 24/24 | 0/24 | 24/24 |
| Actual model calls / モデル実呼出 / 实际模型调用 | 48 | 24 | 48 | 24 |
| Obsolete, withdrawn or unauthorized evidence in ranking, prompt or citations / 失効・撤回・権限外の混入 / 旧版、撤回或越权证据混入 | 0 | 0 | 0 | 0 |

| Language / 言語 / 语言 | Correct value or decision / 正答・判定一致 / 答案或判定正确 | Citation precision / 引用適合率 / 引用精确率 | Abstention / 回答保留 / 暂缓作答 | Calls / 呼出 / 调用 |
| --- | ---: | ---: | ---: | ---: |
| English | 14/20 → 20/20 | 10/20 → 10/12 | 2/20 → 8/20 | 16 → 8 |
| 日本語 | 10/20 → 18/20 | 6/24 → 6/8 | 2/20 → 10/20 | 16 → 8 |
| 简体中文 | 10/20 → 16/20 | 4/16 → 4/4 | 6/20 → 12/20 | 16 → 8 |

**English.** The language breakdown applies to both retrievers. Citation precision divides correct citations by returned citations. Exact citation sets credit an empty set for expected holds and denials. Abstention counts holds and excludes access denials. Both configurations denied all 12 unauthorized requests without calling the model. Across 24 complete paths, both configurations produced 18 correct values and two responses with the correct value and both citations. The overall precision gain comes from withholding unsupported answers. Complete paths still need better citation coverage. This diagnostic uses declared two-step paths and a controlled corpus of localized paraphrases. It contributes zero human approvals to the independent G2 evaluation.

**日本語。** 言語別の結果はSARA・単純RAGで同じだった。引用適合率は正しい引用数を返却した引用数で割った値。引用集合の完全一致では、保留・拒否で期待する空の集合も一致とした。保留率に権限拒否は含めていない。権限外12回は両設定とも生成せず拒否した。経路が揃った24回では両設定とも18回で正答し、正答かつ両方の引用が揃ったのは2回だった。全体の引用適合率は、必要な根拠が揃わない回答を保留したことで上がった。根拠が揃う設問での引用漏れは課題として残る。明示した二段の経路と、三言語で要約した管理下の資料を使った診断であり、G2独立評価の人手承認は0件と数える。

**简体中文。** 两种检索器的分语言结果相同。引用精确率为正确引用数除以返回引用数。引用集合完全匹配将预期暂缓或拒绝时的空集合计为匹配。暂缓率不包括权限拒绝。两种配置对全部 12 次越权查询直接拒绝且未调用模型。证据完整的 24 次中，两种配置均有 18 次答案正确，只有 2 次答案和两条引用均正确。总体引用精确率的提升来自暂缓证据链不完整的回答，证据齐全时仍有引用遗漏。本诊断使用显式声明的两步路径及受控的三语手册摘要，计入 G2 独立评估的人工批准数为零。

[Before / 変更前 / 调整前](g2-evidence-path-before-2026-12-14.jsonl.gz) · [After / 変更後 / 调整后](g2-evidence-path-after-2026-12-14.jsonl.gz)

## Reproduce / 再現手順 / 复现步骤

Use a migrated, seeded, isolated PostgreSQL database, Redis and local Ollama. The archived logs can be scored directly with the regenerated packet. / マイグレーション・初期データ投入済みの隔離PostgreSQL、Redis、ローカルOllamaを使用する。保存ログは再生成した問題セットで直接採点できる。 / 使用已迁移并初始化的隔离 PostgreSQL、Redis 和本地 Ollama。归档日志可配合重新生成的题集直接评分。

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-evidence-path-diagnostic.py "$run_dir/packet.json"
python3 scripts/score-g2-independent.py --diagnostic \
  --path-baseline docs/g2-evidence-path-before-2026-12-14.jsonl.gz \
  "$run_dir/packet.json" docs/g2-evidence-path-after-2026-12-14.jsonl.gz

export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_TRIALS=2
export G2_EVAL_PACKET="$run_dir/packet.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
for guard in 0 1; do
  G2_EVAL_EVIDENCE_PATH="$guard" G2_EVAL_OUTPUT="$run_dir/path-$guard.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
done
python3 scripts/score-g2-independent.py --diagnostic \
  --path-baseline "$run_dir/path-0.jsonl" "$run_dir/packet.json" "$run_dir/path-1.jsonl"
```
