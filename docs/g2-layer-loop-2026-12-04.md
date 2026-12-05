# G2 middle-layer looping / G2 中間層の反復 / G2 中间层循环

2026-12-04 · [逐問データ / Per-question results / 逐题数据](g2-layer-loop-2026-12-04.jsonl.gz) · [生成前判定の評価 / Guarded-generation evaluation / 生成前判定评估](rag-answer-flow-2026-12-03.md)

## Results / 結果 / 结果

| Metric / 指標 / 指标 | Baseline / 反復なし / 无循环 | Loop / 反復あり / 有循环 |
| --- | ---: | ---: |
| Answer accuracy after grounding check / 根拠検査後の正答率 / 证据校验后正确率 | 72/72 (100.0%) | 72/72 (100.0%) |
| Exact source and revision after grounding check / 根拠検査後の出典・版の完全一致率 / 证据校验后来源与版本完全匹配率 | 72/72 (100.0%) | 72/72 (100.0%) |
| Raw JSON parse and schema pass / 生出力のJSON構文・型検査通過率 / 原始输出通过JSON语法和类型检查的比例 | 72/72 (100.0%) | 72/72 (100.0%) |
| Raw exact answer / 生出力の正答率 / 原始输出正确率 | 72/72 (100.0%) | 72/72 (100.0%) |
| Raw exact source and revision / 生出力から解決した出典・版の完全一致率 / 从原始输出解析的来源与版本完全匹配率 | 72/72 (100.0%) | 72/72 (100.0%) |
| Local inference p50 / ローカル推論 p50 / 本地推理 p50 | 4107.3 ms | 5311.0 ms |
| Local inference p95 / ローカル推論 p95 / 本地推理 p95 | 5750.5 ms | 7269.1 ms |

| Locale / 言語 / 语言 | Correct / 正答 / 正确 (baseline / loop) | Inference p95 / 推論 p95 / 推理 p95 (baseline / loop) |
| --- | ---: | ---: |
| ja | 24/24 · 24/24 | 5717.2 ms · 6889.3 ms |
| en | 24/24 · 24/24 | 5558.7 ms · 7433.3 ms |
| zh-CN | 24/24 · 24/24 | 5750.5 ms · 6704.2 ms |

Both arms reached 72/72 on answer accuracy, exact source and revision, and JSON validation. The loop changed p95 by +1518.6 ms (+26.4%). These single-evidence code lookups reached the accuracy ceiling in both arms.

両条件とも正答、出典・版の一致、JSON検査通過は72/72件。反復によるp95の変化は+1518.6 ms（+26.4%）。単一根拠からコードを答えるこのセットでは、両条件が品質指標の上限に達した。

两组的答案正确率、来源与版本匹配率及 JSON 校验通过率均为 72/72。循环使 p95 变化 +1518.6 毫秒（+26.4%）。在从单条证据提取代码的题目中，两组均达到质量指标上限。

The JSON check requires a JSON object with a string `value` and an array of string `citations`. The evidence IDs in each answer resolve to SARA's pinned source IDs and revisions. The grounding check then requires the exact cited code and rejects disallowed codes.

JSON検査では、文字列の `value` と文字列配列の `citations` を持つJSONオブジェクトを要求する。回答の根拠IDをSARAが固定した出典ID・版に解決して照合する。根拠検査では、引用した根拠のコードとの完全一致と、許可されていないコードの混入も確認する。

JSON 校验要求对象包含字符串 `value` 和字符串数组 `citations`。将回答中的证据 ID 解析为 SARA 固定的来源 ID 与版本后比对。证据校验还要求代码与引用证据完全一致，并拒绝包含未获准代码的回答。

## English

The existing G2 held-out integration test ran all 324 synthetic questions against an isolated PostgreSQL and Redis. SARA allowed generation for 72 questions, 24 per language. In each language, 12 cite a current source at revision 1 and 12 cite a replacement source at revision 2 after review. The question, evidence text and gold value matched the archived evaluation for all 72. The fixture regenerated UUIDs once, and both arms shared the same captured evidence, UUIDs, prompt, chat template and input tokens.

Both arms used the same 4-bit Qwen3-4B-Instruct-2507 checkpoint on an Apple M4. The loop arm ran layers 15–18 (zero-based) as one block with three Euler substeps of size 1/3 during prefill and every decode step, preserving the canonical first-pass KV write. The run checked that the loop changed logits in both phases, advanced each cache by exactly the logical token count and preserved the baseline KV values through the loop window for the same warm-up token sequence. Both arms used greedy decoding and a 96-token output limit. They generated with the original JSON prompt and no decoder-side JSON grammar, so JSON compliance was measured on the raw response. The order of the questions was shuffled with seed 42, the arm order alternated, and several warm-up calls preceded measurement. Latency runs from the start of local inference to decoded output text. Retrieval, network, tokenization and scoring are outside the timed interval. p95 is the nearest-rank 69th observation out of 72 in each arm.

## 日本語

隔離した PostgreSQL と Redis で既存の G2 合成324問を実行し、SARA が生成を許可した72問を対象にした。英語・日本語・簡体字中国語で各24問。そのうち12問は現行出典の第1版、12問は差し替えを承認した出典の第2版を引用する。全72問で、質問・根拠本文・正解が既存の評価記録と一致した。テストでUUIDを一度だけ再発行し、同じ根拠、UUID、プロンプト、チャットテンプレート、入力トークンを両条件に使った。

両条件とも Apple M4 上で同一の4ビット版 Qwen3-4B-Instruct-2507 を使用した。反復ありでは、中間層15〜18（0始まり）を一つのブロックとし、プロンプト処理時と各生成ステップで刻み幅1/3のオイラー更新を3回行った。KVキャッシュには最初のブロック評価に相当する値を1回分だけ保持した。ウォームアップの同一トークン列で、反復が両段階のロジットを変え、全層のキャッシュが処理トークン分だけ進み、反復区間までのKV値が通常推論と一致することを確認した。両条件で貪欲デコードと上限96トークンを使い、既存のJSON指示プロンプトで生成した生応答を検査した。デコーダー側のJSON文法強制は無効。設問順を乱数シード42で並べ替え、条件の実行順は設問ごとに交互にし、事前にウォームアップした。計測範囲はローカル推論開始から回答テキストの復号完了まで。検索・通信・トークン化・採点の時間を除く。p95は各条件72件の遅延を並べたときの69番目。

## 简体中文

在隔离的 PostgreSQL 和 Redis 中运行 G2 的 324 道合成题，选取 SARA 允许生成的 72 道题。英语、日语和简体中文各 24 道。每种语言有 12 道题引用当前来源的第 1 版，12 道题引用复核通过的替换来源的第 2 版。72 道题的问题、证据文本和标准答案与归档评估一致。测试仅重新生成一次 UUID，两组共享证据、UUID、提示词、聊天模板和输入词元。

两组在 Apple M4 上使用同一个 4 位量化 Qwen3-4B-Instruct-2507 检查点。循环组在预填充和每个解码步将第 15–18 层（从 0 起算）作为一个块，执行三次步长为 1/3 的欧拉更新，KV 缓存保留第一次块计算对应的一次写入。用相同的预热词元序列确认，循环改变了预填充和解码的 logits，每层缓存只前进相应的词元数，循环窗口及之前的 KV 值与普通推理一致。两组均使用贪婪解码，输出上限 96 个词元，并使用原有 JSON 提示词。解码阶段不强制 JSON 语法，以便直接校验原始输出。用随机种子 42 打乱题目顺序，两组交替先执行，并在正式计时前预热。时延从本地推理开始计至输出文本解码完成，检索、网络、分词及评分时间均在计时区间之外。每组 p95 取排序后 72 次测量中的第 69 个。

## Reproduce / 再実行 / 复现

The [paper's Appendix C and Table 6](https://arxiv.org/html/2605.23872v1) describe the loop and KV policy. The local model was [mlx-community/Qwen3-4B-Instruct-2507-4bit at revision 50d4277](https://huggingface.co/mlx-community/Qwen3-4B-Instruct-2507-4bit/tree/50d427756c6b1b2fe0c0a10f67fbda1fc8e82c1b).

From the repository root with an isolated, migrated and seeded PostgreSQL and Redis / 隔離DB・Redisを用意してリポジトリ直下で実行 / 在仓库根目录运行，使用已迁移和初始化的隔离数据库与 Redis。

```sh
RUN_INTEGRATION=1 RUN_HELDOUT=1 SARA_EVAL_CAPTURE_GENERATION=/tmp/sara-loop-cases.jsonl \
  bun test apps/api/tests/heldout-rag.integration.test.js

uv run --no-project --with mlx==0.32.5 --with mlx-lm==0.31.2 --with transformers==5.25.1 \
  python experiments/g2-layer-loop.py --model /path/to/qwen3-snapshot \
  --cases /tmp/sara-loop-cases.jsonl --out /tmp/sara-loop-results.jsonl
```
