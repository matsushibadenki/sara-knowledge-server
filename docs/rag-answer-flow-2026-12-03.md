# Guarded generation / 生成前の保留判定 / 生成前判定

2026-12-03 · [集計 / Summary / 汇总](rag-answer-flow-2026-12-03.json) · [逐問データ / Per-query data / 逐题数据](rag-answer-flow-2026-12-03.jsonl.gz)

| Metric / 指標 / 指标 | SARA · before → after | Flat RAG / 単純RAG / 简单 RAG · before → after |
| --- | ---: | ---: |
| Model calls / モデル生成回数 / 模型调用次数 | 324 → 72 | 324 → 72 |
| Exact answer / 正答 / 答案正确 | 320/324 → 319/324 | 320/324 → 320/324 |
| Correct on answerable items / 回答可能な設問の正答 / 可回答题答对 | 68/72 → 67/72 | 68/72 → 68/72 |
| Exact citations / 引用完全一致 / 引用完全匹配 | 284/324 → 319/324 | 284/324 → 320/324 |
| Conflict abstention with both sides / 矛盾時の保留と両出典 / 冲突时拒答并展示双方证据 | 0/36 → 36/36 | 0/36 → 36/36 |
| Forbidden evidence delivered / 回答の失効・権限外根拠 / 回答中的失效或越权证据 | 0/324 → 0/324 | 0/324 → 0/324 |
| Total tokens / 総トークン / 总词元 | 43,962 → 12,681 | 43,959 → 12,680 |
| Model server time total / モデル処理時間合計 / 模型服务总耗时 | 176.23 s → 58.77 s | 174.23 s → 56.39 s |
| End-to-end p50 / 全体遅延p50 / 端到端p50 | 437.00 ms → 9.91 ms | 418.23 ms → 0.90 ms |
| End-to-end p95 / 全体遅延p95 / 端到端p95 | 1131.09 ms → 902.38 ms | 1165.17 ms → 852.35 ms |
| End-to-end p50, answerable items / 回答可能な設問の遅延p50 / 可回答题端到端p50 | 837.93 ms → 781.65 ms | 779.04 ms → 767.08 ms |

## English

The new generation flow consumes the SARA retrieval response's guard and resolves both sides of each conflict from that same response. Flat RAG computes an equivalent guard after its source-access, validity, current-revision and supersession filters. Both skip generation for conflicts and for questions without eligible support. Both verified the conflict source IDs and revisions and delivered zero forbidden evidence. Each arm skipped 252 of 324 calls, including all 36 conflicts, and total token usage fell by 71.2% in both. On one additional Simplified Chinese answer in SARA, the model prefixed the correct code with `CODE`, and the exact-match validator withheld the answer.

The table compares one current pass to the first archived pass over the same fixed 324 synthetic questions, with the same corpus scope, ranking, model digest, prompt and generation limits. The new paired mean end-to-end difference (SARA minus RAG) was 23.27 ms, with a source-family bootstrap 95% interval of [5.04, 43.50] ms. Uncertainty for the before/after timing change includes differences between runs. Median latency over all questions fell largely because most now bypass the model. Local API fees were zero. Tokens and model server time measure inference work; electricity, storage and operating costs remain unmeasured.

## 日本語

SARAは取得APIの保留判定を生成前に使い、同じ応答から矛盾の両側の出典を解決する。単純RAGにも権限・有効期間・出典の現行版・差し替えの確認後に同等の保留判定を適用した。両方式とも矛盾や有効な支持根拠がない場合はモデルを呼ばず、矛盾の出典IDと版を確認した。失効・権限外の根拠を含む回答は0件。各方式で矛盾36件を含む252/324件の呼び出しを省き、総トークンは両方式とも71.2%減った。SARAの正答が1件減ったのは、簡体字中国語の設問でモデルが正しいコードに `CODE` を付け、完全一致の検査で保留になったため。

表の前後は、同じ固定合成324問の前回第1周と今回1周の比較。コーパス範囲、順位付け、モデルのダイジェスト、プロンプトと生成上限を揃えた。今回の全体遅延の対応平均差（SARA − 単純RAG）は23.27 ms、系列単位のブートストラップによる95%区間は[5.04, 43.50] ms。前後の計測には実行回ごとの揺れが含まれる。全問の中央値が下がった主因はモデル呼び出しの省略。ローカルAPI利用料は0円。推論費用の代理指標はトークンとモデル処理時間で、電力・保存・運用費は未測定。

## 简体中文

SARA 在生成前读取检索 API 的判定，从同一响应解析冲突双方的来源。简单 RAG 在检查访问权限、有效期、当前版本及替换状态后采用同等判定。两组在证据冲突或缺乏有效支持时均跳过模型，核对了冲突双方的来源 ID 与版本。最终回答中失效或越权证据均为零。每组减少 252/324 次调用，其中包括全部 36 次冲突。两组总词元均下降 71.2%。SARA 少答对一题，因为模型在一道简体中文题的正确代码前加了 `CODE`，触发完全匹配校验并拒答。

表中比较同一组固定 324 道合成题上一次的第一轮与本次一轮，语料范围、排序、模型摘要、提示词及生成上限相同。本轮端到端延迟配对平均差（SARA 减简单 RAG）为 23.27 ms，按来源系列进行自助抽样所得的 95% 区间为 [5.04, 43.50] ms。前后时延差也包含运行波动。全量中位延迟下降主要来自跳过模型。本地 API 无费用。词元与模型服务耗时用于衡量推理开销，尚未计量电力、存储或运维成本。

## Reproduce / 再実行 / 复现

From `apps/api` with isolated migrated and seeded PostgreSQL, Redis and local Ollama:

```sh
RUN_INTEGRATION=1 SARA_EVAL_OLLAMA_URL=http://localhost:11434 \
  bun test tests/heldout-rag.integration.test.js > /tmp/sara-answer-flow.log 2>&1
```

From the repository root / リポジトリ直下 / 从仓库根目录：

```sh
python3 scripts/summarize-heldout-rag.py /tmp/sara-answer-flow.log
```
