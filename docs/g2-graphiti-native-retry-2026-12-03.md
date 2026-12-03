# Graphiti native extraction retry / Graphiti標準抽出の再検証 / Graphiti 原生抽取重试

2026-12-03 · [Telemetry and results / 計測と結果 / 遥测与结果](g2-graphiti-native-retry-2026-12-03.json)

| Metric / 指標 / 指标 | SARA (reference / 前回 / 参考) | Flat RAG / 単純RAG / 简单 RAG (reference) | Graphiti native / 標準抽出 / 原生抽取 |
| --- | ---: | ---: | ---: |
| Recall@10 | 1.000 | 1.000 | 0.833 |
| nDCG@10 | 0.917 | 0.917 | 0.743 |
| Exact answer with citation / 回答と出典が正解 / 答案与引用完全匹配 | 18/36 | 18/36 | 19/36 |
| Forbidden served evidence / 失効・権限外根拠 / 失效或越权证据 | 0 | 0 | 0 |
| Answer tokens / 回答用トークン / 回答词元 | 5,599 | 5,599 | 5,406 |
| End-to-end p50 / 全体遅延p50 / 端到端p50 | 1,169.96 ms | 1,140.12 ms | 1789.83 ms |

## English

The earlier 60-second deadline expired while Graphiti was waiting for the first entity extraction. The same model and source, tested through timed Ollama requests without the new bounds, consumed the 512-token output budget on all 4 attempts and returned incomplete JSON. Model request time alone totalled 67.89 seconds. The bounded request limited the output to six entities and fixed each single-episode index array to `[0]`. It produced 75 entity tokens and the first episode completed with two edges in 16.33 seconds. Graphiti still performs entity/edge extraction and resolution. The full run ingested all 15 documents in 323.34 seconds, with 2 documents producing no edges, and evaluated all 36 questions.

The run reused the frozen official-manual corpus and 36 questions, exact encoder family, local model digest and answer generation settings from the SARA and flat RAG reference. Extraction is a Graphiti-only stage with an 8,192-token context, a 512-token output cap, a 60-second request timeout and a 180-second episode deadline. The per-episode entity bound can affect recall. Access and effective-date filtering is applied by the benchmark adapter before model input. Timing comparisons use separate executions.

## 日本語

前回は、最初のエンティティ抽出を待つ間に文書全体の60秒制限に達した。制約追加前の再現試験では、同じ文書・モデルをOllamaに送った4回すべてで512出力トークンを使い切り、JSONが途中で切れた。モデルへの要求時間の合計だけで67.89秒だった。単一エピソードのインデックス配列を `[0]` に固定し、エンティティを最大6件にすると、エンティティ抽出は75トークンで終了し、先頭文書は16.33秒で2本のエッジを抽出した。エンティティとエッジの抽出・解決はGraphitiが実行している。全15文書の取り込みを323.34秒で完了し、36問を評価した。2文書からはエッジを抽出できなかった。

SARAと単純RAGの評価と同じ固定コーパス・36問・エンコーダ系列・モデルのダイジェスト・回答生成設定を使った。Graphiti固有の抽出処理はコンテキスト8,192、出力上限512、要求上限60秒、文書全体の上限180秒。エンティティ数の制約は再現率に影響しうる。権限と適用日は、モデルに渡す前に評価用アダプターで検査した。遅延は別実行間の比較。

## 简体中文

上次在等待首次实体抽取时达到整份文档的 60 秒上限。添加约束之前，用同一文档和模型复现时，4 次请求均用尽 512 个输出词元，JSON 被截断。仅模型请求总耗时 67.89 秒。将单个 episode 的索引数组固定为 `[0]`，限制每次最多六个实体后，实体抽取输出 75 个词元，首篇文档在 16.33 秒内完成并生成两条边。实体和边的抽取及消解仍由 Graphiti 执行。完整运行导入全部 15 份文档，耗时 323.34 秒，其中 2 份未生成边，并评估全部 36 道题。

复用 SARA 和简单 RAG 的固定手册语料、36 道题、编码器系列、模型摘要及回答参数。Graphiti 的抽取阶段使用 8,192 词元上下文、512 词元输出上限、60 秒请求超时及 180 秒文档超时。实体数量限制可能影响召回。评估适配器在输入模型前检查权限及适用日期。延迟来自分开的运行。

## Reproduce / 再実行 / 复现

Use local Neo4j 5.26, Ollama and `graphiti-core==0.32.1`. Start each run with an unused Graphiti group.

```sh
# First-document diagnostic / 先頭文書の診断 / 首篇诊断
SARA_EVAL_GRAPH_GROUP=g2-smoke-local SARA_EVAL_GRAPH_PROBE=1 python experiments/g2-graphiti.py
# Full paired corpus / 固定コーパス全体 / 固定语料全量
SARA_EVAL_GRAPH_GROUP=g2-full-local python experiments/g2-graphiti.py
```

For the failure probe, also set `SARA_EVAL_GRAPH_BOUNDED_ENTITIES=0`. / 未制約の診断は同変数を0にする。 / 无约束复现将该变量设为 0。
