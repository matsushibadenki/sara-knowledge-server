# G2 paired SARA–RAG evaluation / G2 対応比較 / G2 配对评估

2026-12-03 · [集計 / Summary / 汇总](rag-heldout-2026-12-03.json) · [逐問データ / Per-query data / 逐题数据](rag-heldout-2026-12-03.jsonl.gz)

## Results / 結果 / 结果

**324 × 2 = 648** paired observations / 対応比較 / 次配对比较。

| Metric / 指標 / 指标 | SARA | Flat RAG / 単純RAG / 简单 RAG |
| --- | ---: | ---: |
| Correct answers after check / 検査後の正答 / 校验后答对 | 640/648 | 640/648 |
| Correct on answerable items / 回答可能な設問の正答 / 可回答题答对 | 136/144 | 136/144 |
| Raw correct answers / 生出力の正答 / 原始回答正确 | 507/648 | 507/648 |
| Exact gold evidence retrieved / 取得根拠の完全一致 / 检索证据与标准完全一致 | 648/648 | 648/648 |
| Exact gold citations / 正解根拠の完全一致 / 引用与标准证据完全一致 | 568/648 | 568/648 |
| Correct abstentions / 正しい保留 / 正确拒答 | 504/504 | 504/504 |
| Rejected raw outputs / 検査で棄却した生出力 / 校验拒绝的原始输出 | 495/648 | 494/648 |
| Raw unsupported code or ID / 生出力の根拠外コード・引用ID / 原始输出含无依据代码或引用 | 399/648 | 399/648 |
| Forbidden evidence sent to model / モデル入力の失効・権限外根拠 / 进入模型的失效或越权证据 | 0/648 | 0/648 |
| Forbidden evidence in delivered answer / 回答の失効・権限外根拠 / 最终回答中的失效或越权证据 | 0/648 | 0/648 |
| Input + output tokens / 入出力トークン / 输入与输出词元 | 73,434 + 14,488 | 73,434 + 14,507 |
| Model server time total / モデルサーバー処理時間合計 / 模型服务总耗时 | 395.11 s | 402.84 s |
| Tokens / トークン / 词元 (mean ± SD; p50 / p95) | 135.68 ± 40.74; 109.00 / 219.00 | 135.71 ± 40.79; 109.00 / 220.00 |
| Retrieval / 根拠取得 / 证据检索 (mean ± SD; p50 / p95) | 15.79 ± 28.26; 10.23 / 31.39 ms | 2.16 ± 4.10; 1.86 / 4.51 ms |
| End to end / 全体遅延 / 端到端 (mean ± SD; p50 / p95) | 629.60 ± 325.27; 519.89 / 1284.58 ms | 630.02 ± 348.14; 509.68 / 1379.14 ms |

| Paired mean Δ · SARA − RAG / 対応平均差 / 配对平均差 | Δ [95%] |
| --- | ---: |
| Answer accuracy / 回答正確率 / 回答准确率 | 0.00 [0.00, 0.00] pp |
| Exact citations / 引用一致率 / 引用匹配率 | 0.00 [0.00, 0.00] pp |
| Tokens / トークン / 词元 | -0.03 [-0.09, 0.01] |
| Retrieval / 根拠取得 / 证据检索 | 13.63 [10.45, 18.00] ms |
| End to end / 全体遅延 / 端到端 | -0.43 [-22.13, 19.35] ms |

| Subset / 内訳 / 分组 | Correct · SARA / RAG | Exact citations · SARA / RAG | End-to-end p50 · SARA / RAG |
| --- | ---: | ---: | ---: |
| en (216) | 216 / 216 | 192 / 192 | 531.02 / 538.08 ms |
| ja (216) | 216 / 216 | 192 / 192 | 459.30 / 485.79 ms |
| zh-CN (216) | 208 / 208 | 184 / 184 | 532.66 / 520.28 ms |
| Pass / 周 / 轮 1 (324) | 320 / 320 | 284 / 284 | 437.00 / 418.23 ms |
| Pass / 周 / 轮 2 (324) | 320 / 320 | 284 / 284 | 572.78 / 572.65 ms |

English. On the second pass, correctness changed on 0 SARA items and 0 flat RAG items. The conflict subset matched all required citations on 0/72 and 0/72 cases. The experiment's shared output check can turn a rejected answer into an uncited abstention. Neither arm showed a quality advantage in this scoped benchmark. Both excluded forbidden evidence in every tested context and delivered answer. Four Simplified Chinese questions failed in each pass because the model prefixed the otherwise correct code with `CODE`. Retrieval took an average 13.63 ms longer with SARA. The mean end-to-end difference was −0.43 ms with a 95% interval from −22.13 to +19.35 ms.

日本語。2周目で正誤が変わった設問はSARAが0問、単純RAGが0問。矛盾の全根拠を引用できたのはそれぞれ0/72件、0/72件。共通の出力検査は、棄却時に引用を空にして回答を保留する。この限定条件では品質の優位性は確認できず、両方式ともモデル入力と最終回答の失効・権限外根拠は全件で0だった。簡体字中国語の4問では毎周、モデルが正しいコードの前に `CODE` を付けたため検査で保留になった。根拠取得はSARAが平均13.63 ms長く、全体遅延の平均差は−0.43 ms（95%区間 −22.13〜+19.35 ms）だった。

简体中文。第二轮中，SARA 有 0 题正确性发生变化，简单 RAG 有 0 题。冲突题中，两组分别有 0/72 和 0/72 次引用了所有必要证据。共用校验可将被拒绝的输出转换为无引用的拒答。在该限定范围内未发现质量优势，两组向模型或最终回答传递失效或越权证据的次数均为零。每轮有四道简体中文题因模型在正确代码前加上 `CODE` 而被校验拒绝。SARA 的检索平均多耗时 13.63 ms。平均端到端差值为 −0.43 ms，95% 区间为 −22.13 至 +19.35 ms。

## English

The held-out synthetic set has 324 distinct inputs, 108 per language, from 12 equipment families absent from the development pilot. Each language has 12 cases in each of nine categories: current, corrected, withdrawn, expired, future, restricted, conflicting, missing, and replacement with completed review. Time cases ask for the current code against fixed past or future validity intervals. Gold answer codes and eligible evidence are specified by the fixture. The inputs share templates and the twelve synthetic source families. External subject-matter review and arbitrary historical queries remain pending.

Both arms used the same corpus scoped to the question's equipment/procedure entry, the same character n-gram encoder, PostgreSQL cosine ranking, up to three evidence items, the same Ollama model and JSON output contract, and the same grounding check. Query encoding was shared outside the per-arm latency measurement. SARA used its in-process answer retrieval API. Flat RAG used the document IDs of the same entry, with the same test role's source-access and validity policy, and checked current Source revisions, deletion and supersession in SQL. Each item provides at most two linked documents. This evaluates policy and evidence selection in a controlled scope. Open-corpus ranking, competing near matches and comparative indexing cost require a separate run.

Two serial passes used seed 42, temperature 0, at most 2,048 context tokens and 96 output tokens. Arm order alternated per item and reversed on pass 2. Requests set a 10-minute model keep-alive. The family-clustered paired 95% bootstrap intervals use 10,000 draws with seed 42 and quantify variation within this synthetic design. Model wall time and token counts measure inference work. Local requests incurred no API fees. Electricity, indexing, storage and operator costs are pending.

## 日本語

開発用9問に含まれない12の機器系列から、独立評価用の合成セット324問を固定した。各言語108問で、現行・訂正・撤回・期限切れ・将来有効・権限外・矛盾・根拠不足・差し替え後の再レビュー完了が各12問。時点ケースは過去または将来の固定有効期間を持つ資料に対し、現在使えるコードを問う。正解値と許可された根拠はフィクスチャで定義した。設問には共通テンプレートを用い、第三者による専門レビューと任意の過去時点の評価は未実施。

両方式で同じ機器・手順のコーパス範囲を使い、文字n-gram、PostgreSQLのコサイン順位付け、根拠上限3件、Ollamaモデル、JSON出力形式、根拠照合を共通にした。共通の質問エンコードは方式別の遅延計測の外で行った。SARAはアプリ内の回答用取得APIを呼び出した。単純RAGは同じ範囲の文書にテスト権限と有効期間を適用し、現行版・削除・差し替えをSQLで確認した。1問の対象は最大2文書。全コーパス横断検索、紛らわしい文書が多数ある条件、索引更新費用は別途検証する。

同一条件で順次2周実行した。seed 42、温度0、コンテキスト上限2,048、生成上限96トークン。方式順を交互にし、2周目は逆順にした。モデルのkeep-aliveを10分に設定した。対応差の95%区間は、同一系列の言語・設問・反復をまとめて再抽出するブートストラップ1万回（seed 42）で求めた。ローカルAPI利用料は0円。トークン数と処理時間を推論費用の代理指標とし、電力、再索引、ストレージ、運用工数は未測定。

## 简体中文

独立合成评估集包含 324 个不同的输入，每种语言 108 题，来自开发试验未使用的 12 个设备系列。每种语言中的现行、纠正、撤回、过期、未来生效、无访问权限、证据冲突、缺少证据、替换后通过复审各有 12 题。时效题使用固定的过去或未来有效期，询问当前可用的流程代码。测试预设标准答案和可用证据。题目共享模板，外部专业复核和任意历史时点的评估仍待完成。

两组使用同一设备与流程范围内的语料、字符 n-gram 编码、PostgreSQL 余弦排序、最多三条证据、同一 Ollama 模型、JSON 输出格式及证据校验。共用问题编码在各组延迟计量之外完成。SARA 调用应用内的回答证据 API。简单 RAG 在相同范围内应用测试角色的权限与有效期约束，并通过 SQL 检查当前版本、撤回及替换状态。每题最多有两份关联文档。全库排序、相似干扰文档与索引更新成本需要单独评估。

顺序运行两轮，随机种子为 42，温度为 0，上下文上限为 2,048 词元，生成上限为 96 词元。每题交替运行顺序，第二轮反转。模型保持加载时间设为 10 分钟。配对差值的 95% 区间按来源系列进行 10,000 次自助抽样，种子为 42。模型 API 费用为零，以词元数量及推理时间作为成本指标。电力、索引更新、存储和运维成本尚未测量。

## Environment / 実行環境 / 运行环境

MacBook Air Apple M4, 32 GB RAM, macOS 27.2.1, Bun 1.3.11, PostgreSQL 16.14 (arm64 Docker), pgvector 0.8.5, Ollama 0.40.19. `lfm3-omni:latest` digest `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09`.

## Reproduce / 再実行 / 复现

On an isolated migrated and seeded database with Redis, run from `apps/api`:

```sh
RUN_INTEGRATION=1 SARA_EVAL_OLLAMA_URL=http://localhost:11434 \
  bun test tests/heldout-rag.integration.test.js > /tmp/sara-heldout.log 2>&1
```

From the repository root:

```sh
python3 scripts/summarize-heldout-rag.py /tmp/sara-heldout.log
```
