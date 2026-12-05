# Recurrent state and evidence provenance / 再帰状態と根拠の来歴 / 递归状态与证据来源

2026-12-04 · [RWKV-7 Goose, arXiv v2](https://arxiv.org/html/2503.14456v2)

| Change / 変更 / 变更 | State reused / 状態再利用 / 复用状态 | Updates / 更新回数 / 更新次数 | Full replay / 全再生 / 完整重放 |
| --- | --- | ---: | ---: |
| Append / 追記 / 追加 | yes | 1 | 65 |
| Correction / 訂正 / 更正 | no | 64 | 64 |
| Withdrawal / 撤回 / 撤回 | no | 63 | 63 |
| Reorder / 並べ替え / 重排 | no | 64 | 64 |
| Permission change / 権限変更 / 权限变更 | no | 32 | 32 |
| Model change / モデル変更 / 模型变更 | no | 64 | 64 |

**English.** RWKV-7 is a candidate for future long-stream inference comparisons. The paper reports fixed-size recurrent state with respect to token history. Its recall results depend on state size and task, and the reported base models have no instruction tuning. Knowledge Server can use its source revisions to test when a downstream state may safely be resumed.

The offline fixture uses a fixed-size SHA-256 chain as a surrogate state. Resume requires the same model and caller scope and the same ordered prefix of eligible evidence, including IDs, revisions and text. When the prefix changes, the fixture rebuilds from the supplied authorized evidence. All six comparisons matched full replay. Counts exclude digest and I/O costs. The test uses trusted in-process checkpoints and does not execute RWKV-7. Before adopting a real backend, pin the model, tokenizer, prompt and checkpoint lineage, and measure recall, citations, latency and memory against freshly generated state.

**日本語。** RWKV-7は長い入力を扱う推論の比較候補。論文では入力履歴の長さに対して一定サイズの再帰状態を報告する一方、想起性能は状態サイズと課題に依存し、報告モデルはベースモデルである。Knowledge Serverの出典版を使うと、下流モデルの状態を安全に再開できる条件を検証できる。

オフライン試験では、固定長のSHA-256チェーンで再帰状態を模した。同じモデルと権限、同じ順序・ID・版・本文の許可済み根拠を前半に持つ場合だけ状態を再利用する。前半が変われば、渡された許可済み根拠で再構築する。6ケースすべてで全再生と状態が一致した。件数は状態更新のみで、ハッシュ照合やI/Oの費用は含めない。試験ではプロセス内の信頼済みチェックポイントを使い、RWKV-7の実行は行っていない。実モデルの比較ではモデル、トークナイザー、プロンプトと状態の来歴を固定して、想起・引用・遅延・メモリを測る。

**简体中文。** RWKV-7 可作为长输入推理的后续对照。论文报告递归状态大小不随输入历史增长，同时召回效果受状态大小与任务影响，报告中的模型为基础模型。Knowledge Server 可以利用来源版本检验下游状态何时可安全恢复。

离线试验使用固定长度的 SHA-256 链模拟递归状态。模型、权限以及获授权证据前缀的顺序、ID、版本和正文完全一致时才复用状态。前缀变化时使用所提供的获授权证据重新构建。六个场景均与完整重放一致。计数只涵盖状态更新，不含摘要检查与 I/O。试验使用进程内可信检查点，未运行 RWKV-7。引入真实模型前须固定模型、分词器、提示词及检查点来源，并测量召回、引用、时延和内存。

```sh
bun experiments/recurrent-evidence-replay.js
```

## Actual RWKV-7 / 実モデルでの比較 / 真实模型对照

### Method / 測定方法 / 测量方法

**English.** Both arms used BlinkDL’s RWKV-x070 World 0.1B v2.8 checkpoint and the official Python runtime (`rwkv 0.8.32`, PyTorch 2.10.0, CPU FP32, four threads, macOS arm64). The offline fixtures cover unchanged evidence, append, correction, withdrawal and a permission downgrade across English, Japanese and Simplified Chinese. Each arm ran five consecutive timed requests per case and locale. The multilingual questions and target evidence share an English instruction template and English filler passages. This is a synthetic product-support workload.

The model scores one-token citation choices from the authorized prompt. The harness extracts the corresponding value from the selected source or abstains. An unrelated but authorized source is included as a distractor. Answer accuracy is exact value or expected abstention. Citation accuracy is exact source revision or expected abstention. The two metrics are coupled by construction. The test checks the prompt for excluded citation IDs and values, checks that the final selection cannot include them, and requires fresh state after correction, withdrawal or a permission change. Timing includes tokenization, the scope and prefix checks in the reuse arm, state cloning on a hit, prefill and choice scoring. Evidence filtering, prompt assembly, model loading, warm-up and initial checkpoint construction occur before request timing. Peak RSS was measured in a separate process for each arm and includes model loading. Checkpoints stayed in process under a fixed model, tokenizer and prompt template.

**日本語。** 両方式でBlinkDLのRWKV-x070 World 0.1B v2.8と公式Pythonランタイムを使用した（`rwkv 0.8.32`、PyTorch 2.10.0、CPU FP32、4スレッド、macOS arm64）。変更なし、追記、訂正、撤回、権限縮小を英語・日本語・簡体字中国語で用意し、各方式で各ケース・各言語を5回測定した。質問と対象根拠を三言語化し、指示文と補助文は共通の英語とした。製品サポートを想定した合成データを使用した。

モデルは許可済み入力にある引用候補を1トークンで選ぶ。試験コードが選択した出典から値を取得し、出典なしを選んだ場合は回答を保留する。紛らわしい候補として、権限内の別製品の出典を含めた。回答正答は値または期待された保留の完全一致、引用正答は出典の版または期待された保留の完全一致で判定した。方式の構造上、両指標は連動する。入力に除外対象の出典IDと値が入らないこと、最終選択にそれらが混ざらないこと、訂正・撤回・権限縮小で初期状態から再計算することを検査した。遅延にトークン化、再利用方式の権限・前方一致の確認、ヒット時の状態複製、入力処理、選択を含めた。根拠の絞り込み・プロンプト構築・モデル読込・ウォームアップ・初回状態の作成は計測開始前に行った。両方式を別プロセスで測ったピークRSSにはモデル読込も含む。状態はモデル・語彙・テンプレートを固定したプロセス内に保持した。

**简体中文。** 两种方式使用 BlinkDL 的 RWKV-x070 World 0.1B v2.8 和官方 Python 运行时（`rwkv 0.8.32`、PyTorch 2.10.0、CPU FP32、4 线程、macOS arm64）。用英语、日语和简体中文构造证据不变、追加、更正、撤回和权限收缩五种场景，每种方式对每个场景及语言测量 5 次。问题和目标证据采用三语，说明和填充段落统一使用英语。评估使用合成的产品支持数据。

模型从授权输入中的引用选项里选择一个单 token 选项，脚本从对应来源提取值，选中无来源选项时暂缓回答。选项中包含已授权但属于其他产品的干扰来源。答案准确率按值或预期拒答的精确匹配计算，引用准确率按来源版本或预期拒答的精确匹配计算。两项指标随此输出结构联动。试验检查输入与最终选项中是否出现被排除的来源 ID 和值，并要求更正、撤回和权限收缩后从初始状态重算。时延包含分词、复用路径的权限和前缀校验、命中时的状态复制、预填充与选择评分。证据过滤、提示词组装、模型加载、预热和首次构建检查点均在计时之前完成。两种方式各用独立进程测量峰值 RSS，涵盖模型加载。检查点仅在固定模型、词表和模板的进程中保留。

### Results / 結果 / 结果

Paired columns show full replay / reuse. The p95 uses nearest rank (the maximum of 15 measurements per case).
対比列の順序は全再生／再利用。p95は順位法を用い、各ケース15件の最大値に当たる。
对照列的顺序为完整重放／状态复用。p95 使用最近秩法，对应每个场景 15 次测量的最大值。

| Case / ケース / 场景 | Input tokens / 入力トークン / 输入 token | Median ms / 中央値 / 中位数 | p95 ms | Correct answers and citations / 正答・引用 / 答案及引用（各 / each） |
| --- | ---: | ---: | ---: | ---: |
| Unchanged / 変更なし / 不变 | 426–452 / 71–83 | 4,614 / 1,650 | 19,465 / 2,646 | 5/15 / 5/15 |
| Append / 追記 / 追加 | 449–479 / 94–110 | 4,560 / 2,147 | 31,348 / 3,017 | 5/15 / 5/15 |
| Correction / 訂正 / 更正 | 426–452 / 426–452 | 5,842 / 5,778 | 16,467 / 9,488 | 5/15 / 5/15 |
| Withdrawal / 撤回 / 撤回 | 403–425 / 403–425 | 4,968 / 5,089 | 8,153 / 9,773 | 10/15 / 10/15 |
| Permission downgrade / 権限縮小 / 权限收缩 | 403–425 / 403–425 | 5,969 / 7,194 | 8,426 / 23,182 | 5/15 / 5/15 |

**English.** The two arms agreed on all 75 paired responses; the largest absolute difference in the answer-choice logits was 0. Each arm scored 6/15 distinct locale–case combinations for exact answers and 6/15 for exact citations (30/75 timed requests for each metric; English/Japanese/Simplified Chinese 1/3/2 correct out of five each). After correction, withdrawal or loss of permission, each arm had zero excluded citation IDs or values in its inputs or outputs across 45 requests. Those cases always started from zero state. The model sometimes abstained incorrectly or chose a wrong but authorized source.

A warm append reduced median latency by 52.9% and p95 by 90.4% in this run. Retaining one FP32 checkpoint cost 2,433,024 bytes (2.32 MiB), and building the three checkpoints took 2,882–7,389 ms each. Peak process RSS was 1,715.3 / 1,558.2 MiB. The per-arm RSS includes allocator and model-loading effects. Requests ran in two consecutive processes on one host; the timing differences, especially the high p95 values, can reflect host contention and run-to-run variation. The experiment supports keeping the exact-prefix gate in the research track. The observed citation accuracy and structured output scope leave production use pending.

**日本語。** 75組すべてで2方式の回答が一致し、引用候補のロジットの最大絶対差は0だった。両方式とも言語とケースの15組のうち、回答は6問、引用は6問が正解だった（反復を含むとそれぞれ30/75件。英語・日本語・簡体字中国語は各5問中1/3/2問）。訂正・撤回・権限縮小の各ケースを合わせた45件では、両方式とも除外対象の出典ID・値が入力にも回答にも混ざった件数は0だった。対象ケースでは毎回、初期状態から再計算した。誤った回答保留や、許可済みの別出典を選んだ誤答は残った。

追記時の状態がある場合、全再生に比べて今回の遅延は中央値で52.9%、p95で90.4%低下した。FP32状態1件の保持には2,433,024バイト（2.32 MiB）、各状態の初回作成には2,882〜7,389 msかかった。プロセスのピークRSSは全再生／再利用で1,715.3 / 1,558.2 MiBだった。RSSにはモデル読込とメモリアロケータの影響が含まれる。同じホストで2プロセスを順次実行しており、高いp95を含む時間差には、ホストの負荷や実行間のばらつきが含まれ得る。前方完全一致による状態再利用は研究対象として継続し、この引用精度と構造化出力での検証範囲を踏まえて、本番採用は保留する。

**简体中文。** 两种方式的 75 对回答全部一致，引用选项 logit 的最大绝对差为 0。两种方式在 15 个语言与场景组合中分别答对 6 个答案、6 个引用（含重复计时后两项各为 30/75，英语、日语、简体中文各 5 题，答对数为 1/3/2）。在更正、撤回和权限收缩后的 45 次请求中，两种方式的输入和回答中出现已排除来源 ID 或值的次数均为 0。这些请求始终从初始状态计算。模型仍有错误拒答，或选中已授权但无关的来源。

在追加且检查点已就绪的情况下，本轮时延中位数下降 52.9%，p95 下降 90.4%。一个 FP32 检查点占用 2,433,024 字节（2.32 MiB），每个检查点的首次构建耗时 2,882–7,389 ms。完整重放／复用的进程峰值 RSS 为 1,715.3 / 1,558.2 MiB，其中包含模型加载与内存分配器的影响。两个进程在同一主机上顺序运行，较高的 p95 和时延差可能受主机资源争用及运行波动影响。研究将继续验证基于精确前缀的复用。鉴于当前引用准确率和结构化输出的测试范围，生产应用暂缓。

### Reproduction / 再現手順 / 复现步骤

- [RWKV-7 paper / 論文 / 论文](https://arxiv.org/html/2503.14456v2)
- [Official model checkpoint / 公式モデル / 官方模型](https://huggingface.co/BlinkDL/rwkv-7-world/blob/2c0ebae3b3a784e690e3d46bf545ecf44deceb10/RWKV-x070-World-0.1B-v2.8-20241210-ctx4096.pth)
- [Official Python runtime / 公式ランタイム / 官方运行时](https://pypi.org/project/rwkv/0.8.32/)
- Checkpoint SHA-256: `60c98129b9529963bff2c164b8ab4bd17c19332ae06dc2dcae32aa3a3739295a`
- Vocabulary SHA-256: `8324476023347dec2964625ccb2075c864d250a9c6d9a74f36daba628de8c008`

```sh
python -m pip install 'torch==2.10.0' 'rwkv==0.8.32'
python experiments/rwkv-evidence-replay.py /path/to/model.pth > rwkv-evidence-result.json
```
