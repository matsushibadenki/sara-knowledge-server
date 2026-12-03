# G2 official manuals pilot / 公式マニュアルによるG2試行 / 官方手册 G2 试验

2026-12-03 · [Case results / 逐問結果 / 逐题结果](g2-manual-evaluation-2026-12-03.json)

| Metric / 指標 / 指标 | SARA | Flat RAG / 単純RAG / 简单 RAG |
| --- | ---: | ---: |
| Recall@10 | 1.000 | 1.000 |
| nDCG@10 | 0.917 | 0.917 |
| Correct answer and citation / 回答と出典が正解 / 答案与引用均正确 | 18/36 | 18/36 |
| Exact citation / 出典一致 / 引用匹配 | 32/36 | 32/36 |
| Ineligible results / 無効・権限外根拠 / 无效或越权证据 | 0 | 0 |
| Model calls / モデル呼び出し / 模型调用 | 30 | 30 |
| Total tokens / 総トークン / 总词元 | 5599 | 5599 |
| Model server time / モデル処理時間 / 模型服务耗时 | 38.04 s | 37.79 s |
| Retrieval p50 / p95 · 検索 / 检索 | 22.87 / 810.27 ms | 5.59 / 23.61 ms |
| End-to-end p50 / p95 · 全体 / 端到端 | 1169.96 / 2855.55 ms | 1140.12 / 2059.25 ms |

Language-level rankings, answers and costs are retained in the JSON / 言語別の順位・回答・費用指標はJSONに記録 / JSON 保存分语言排序、答案和成本指标。

## English

A held-out pilot used 15 version-labelled passages paraphrased from official PostgreSQL, SQLite and Git manuals and release notes. Twelve distinct intents were worded in English, Japanese and Simplified Chinese for 36 queries. Three passages stress withdrawal, revision mismatch and an invalid date. Each query ranked the whole eligible corpus with competing backup/restore, branch/file restore and statistics documents. Hypothetical rollout dates distinguish PostgreSQL 16 and 17 editions. The dates represent corpus applicability. Product releases, provenance URLs and the frozen fixture are recorded separately.

Both arms use exact pgvector cosine on the same persisted chunks, encoder and top-three model context. SARA also boosts literal matches and applies the historical API's access and Source-pin checks. Flat RAG independently applies the equivalent date and provenance filters in SQL. The same local model, prompt and 96-token generation cap were used for both. An answer is accepted only with a returned citation and text copied from its passage. Search rank uses one gold edition per answerable query. In each arm 14 strict answer failures included the correct token inside a longer extract with the correct citation. No ineligible edition or unauthorized document reached an answer. Three requests before the first valid day and three outside the credential scope yielded no evidence.

One paired run measured an answer accuracy difference of +0.00 percentage points (SARA minus RAG), with 95% source-question cluster bootstrap bounds of 0.00 to 0.00 points (seed 42, 10,000 samples). SARA retrieval timing includes application authentication and response handling; flat RAG timing includes a direct database call. Neither arm incurred an API charge. Both shared 20,656 bytes of encoded rows, excluding physical index/storage overhead. Index API median was 3.60 ms. Sample correction and withdrawal became visible by the first subsequent lookup in 6.78 ms and 9.71 ms, including write and lookup.

## 日本語

公式のPostgreSQL・SQLite・Gitのマニュアルとリリースノートから、版を明記した要約15件を固定した。開発用の合成評価と出典を分け、12種類の質問を英語・日本語・簡体字中国語で作成して36問とした。バックアップと復元、ブランチとファイルの復元、複数の統計コマンドを混ぜ、指定日と現在の権限に適合する文書全体を順位付けした。PostgreSQL 16／17の適用日は仮想の配備履歴で、製品のリリース日とは区別した。

両方式は同じ索引・エンコーダ・pgvectorコサインと上位3件の生成コンテキストを使い、SARAは字句一致を優先した。単純RAGは同等の版・有効日フィルターを独立したSQLで適用した。同じローカルモデル、プロンプト、生成上限96トークンで、引用先の文書に含まれる回答だけを採用した。有効版の対象は各回答可能設問に1件。各方式14件は正しい出典を引用し、抜粋内に正解の語があったが、回答値が長いため完全一致では不正解となった。日付の範囲外、訂正、撤回、権限外の根拠は返らなかった。有効期間開始前の3問と、権限外の3問は根拠0件だった。

1周の正答率差はSARA − 単純RAGで +0.00 ポイント、質問系列単位のブートストラップ95%区間は 0.00 to 0.00 ポイント（seed 42、1万回）。SARAの検索時間には認証と応答処理、単純RAGには直接SQLの時間が含まれる。API利用料は0円。共通の索引行は20,656バイトで、物理索引・保存領域の費用は含まない。索引APIの中央値は 3.60 ms。訂正と撤回は直後の照会で除外され、書き込みから照会完了まで各 6.78 ms、9.71 msだった。

## 简体中文

固定语料包含 PostgreSQL、SQLite 和 Git 官方手册及发行说明的 15 段版本化摘要，与开发阶段的合成来源分离。12 种独立问法分别编写英语、日语和简体中文版本，共 36 题。全语料检索混合了备份与恢复、切换分支与恢复文件、多个统计命令等容易混淆的文档。PostgreSQL 16 与 17 的适用日期采用假设的部署计划，产品发布日期单独记录。

两组共用索引、编码器、pgvector 余弦相似度以及前三条模型证据，SARA 优先字面匹配。简单 RAG 使用独立 SQL 执行同等版本及日期过滤。模型、提示词与 96 词元生成上限相同。答案必须能从所引用的文本中提取。每道可回答题有一份标准版本。两组各有 14 个未完全匹配的答案，引用正确且较长的摘录包含正确词语。未返回失效、已订正、撤回或越权的证据。早于语料适用期的三题与越权三题均未返回证据。

单轮准确率配对差为 +0.00 个百分点（SARA 减简单 RAG），按问题系列抽样的 95% 区间为 0.00 to 0.00 个百分点（种子 42，抽样一万次）。SARA 检索时间包含认证及 API 响应，简单 RAG 直接执行 SQL。模型 API 费用为零。共用索引行共 20,656 字节，未计入物理索引与存储开销。索引 API 耗时中位数为 3.60 ms。更正与撤回均在随后第一次查询中生效，写入及查询合计分别为 6.78 ms 和 9.71 ms。

## G2 status / G2の判定 / G2 状态

🟠 [Next] Expand to at least 300 human-reviewed real-document questions, compare LLM-only and an available Graphiti configuration, and measure operator time and cost at the required 1,000-query/1,000-correction scale. This 36-query pilot does not establish the G2 continuation threshold.

🟠 [Next] 人手で採点を確認した実文書の300問以上を用意し、LLM単体と実行可能なGraphiti構成、1,000照会・1,000訂正の運用費と人手時間を測る。今回の36問ではG2の継続判断条件を確定できない。

🟠 [Next] 将人工复核的真实文档题扩充到至少 300 道，比较纯模型与可运行的 Graphiti 配置，并测量 1,000 次查询与 1,000 次更正的运维成本及人工耗时。本次 36 题试验不足以确认 G2 的继续条件。

## References / 出典 / 来源

- [PostgreSQL 16 pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html) · [PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [PostgreSQL 17 release notes](https://www.postgresql.org/docs/17/release-17.html)
- [SQLite ANALYZE](https://www.sqlite.org/lang_analyze.html) · [SQLite 3.46.0](https://www.sqlite.org/releaselog/3_46_0.html)
- [Git switch 2.23.0](https://git-scm.com/docs/git-switch/2.23.0) · [Git restore 2.23.0](https://git-scm.com/docs/git-restore/2.23.0)

## Reproduce / 再実行 / 复现

From `apps/api`, using a migrated and seeded isolated PostgreSQL database, Redis and a local Ollama service:

```sh
RUN_G2_MANUAL_EVAL=1 SARA_EVAL_OLLAMA_URL=http://localhost:11434 \
  bun test tests/g2-manual-search.integration.test.js
```
