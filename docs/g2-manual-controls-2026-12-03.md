# G2 controls and concurrent reindex / G2対照と並行再索引 / G2 对照与并发重建

2026-12-03 · [逐問結果 / Per-query results / 逐题结果](g2-manual-controls-2026-12-03.json) · [前回の評価 / Prior evaluation / 上次评估](g2-manual-evaluation-2026-12-03.md)

| Metric / 指標 / 指标 | SARA | Flat RAG / 単純RAG / 简单 RAG | LLM only / LLM単体 / 纯模型 |
| --- | ---: | ---: | ---: |
| Exact answer / 正答 / 答案准确 | 12/30 | 12/30 | 0/30 |
| Exact answer and citation / 回答と出典が正解 / 答案与引用均正确 | 12/30 | 12/30 | — |
| Total tokens / 総トークン / 总词元 | 5599 | 5599 | 1595 |
| Model server time / モデル処理時間 / 模型服务耗时 (s) | 33.02 | 37.53 | 16.18 |
| End-to-end p50 / 全体遅延p50 / 端到端p50 (ms) | 1390.96 | 1272.28 | 513.80 |

## English

The paired rerun reused the 36-question official-manual fixture. The table uses only the same 30 authorized, answerable questions for all three arms. LLM-only is an offline answer-value control with no retrieved context or citation. Its uncited outputs were excluded from served answers. All arms used the same local model, 96-token generation limit, temperature 0 and seed 42. The control ran after the two retrieval arms for each case. Tokens and server duration are inference cost indicators. Local API charges were zero.

On isolated PostgreSQL, a held read snapshot kept `REINDEX TABLE CONCURRENTLY` waiting for old snapshots. While PostgreSQL reported that phase, the historical API returned eligible documents and excluded withdrawn and corrected records in two authorized lookups. Two additional restricted lookups returned 403 and no evidence. No ineligible evidence appeared in the full 36-question paired run. The rebuild completed in 185.19 ms including the artificial wait and test reads. That elapsed time is a regression observation, not a production cost estimate.

## 日本語

公式マニュアルの固定36問を再実行した。表は3方式に共通する、権限内で回答可能な30問の集計。LLM単体は根拠を渡さずに回答値を測るオフライン対照で、出典を伴わない出力はユーザー向け回答に含めない。全方式で同じローカルモデル、生成上限96トークン、温度0、seed 42を使った。対照群は各問の検索2方式の後に実行した。トークン数とモデル処理時間を推論費用の指標とし、ローカルAPI利用料は0円だった。

隔離PostgreSQLで読取スナップショットを維持し、`REINDEX TABLE CONCURRENTLY` が既存スナップショットの終了を待つ段階を確認した。その間の許可された時点検索2件では、有効な文書が返り、訂正・撤回済み文書は含まれなかった。権限外の時点検索2件は403で根拠0件。固定36問の再比較でも無効な根拠は0件だった。再索引は意図的な待機と照会を含めて 185.19 msで完了した。本番のコスト推計には別の計測が必要。

## 简体中文

重新运行固定的 36 道官方手册题。表格只统计三组共有的 30 道获授权且有标准答案的题。纯模型为离线对照，只比较答案值，不传入检索证据。无引用的输出未进入面向用户的回答。三组使用相同的本地模型、96 词元生成上限、温度 0 及随机种子 42。每题先运行两种检索方式，再运行纯模型。以词元及模型服务耗时衡量推理开销，本地 API 费用为零。

在隔离的 PostgreSQL 中保留读取快照，使 `REINDEX TABLE CONCURRENTLY` 停留在等待旧快照阶段。确认该阶段后，两次获授权的历史查询返回有效文档，并排除了已纠正及撤回的文档。另两次越权查询返回 403，无证据泄露。固定 36 题的复验中同样没有返回无效证据。重建耗时 185.19 ms，其中包含人为等待及查询。生产开销需要另行测量。

## Reproduce / 再実行 / 复现

In an isolated migrated and seeded PostgreSQL and Redis environment, with local Ollama, run from `apps/api`:

```sh
RUN_G2_MANUAL_EVAL=1 RUN_G2_REINDEX=1 RUN_G2_LLM_CONTROL=1 \
  SARA_EVAL_OLLAMA_URL=http://localhost:11434 bun test tests/g2-manual-search.integration.test.js
```

🟠 [Next] 300+ human-reviewed real-manual questions, an executable Graphiti comparison, and production-like cost and operator measurements per 1,000 queries and corrections remain open. / 実文書の人手確認済み300問以上、実行可能なGraphiti比較、1,000照会・訂正の本番相当費用と人手時間は未完了。 / 仍需完成 300 道以上人工复核的真实手册题、可运行的 Graphiti 对比，以及每 1,000 次查询与更正的生产近似成本和人工测量。
