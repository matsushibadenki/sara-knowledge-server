# Fast and slow evidence modules · 高速・低速の根拠処理 · 快慢证据处理模块

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [Reproduction / 再実行 / 复现](#reproduction--再実行--复现)

## English

Each synthetic stream has 24 events. The first event sets a goal from four topics. Initial evidence arrives at randomized positions. Two checkpoints ask for the remembered goal, the numeric value, and the exact citation slot. Between checkpoints the target and two other topics are corrected, and a stale index hit replays the superseded target revision. The target's initial and corrected values always differ. Values and citation slots are independently randomized. Only the first event supplies the goal to the model.

The single model has one 48-unit recurrent cell. The MoE has three 46-unit experts and a learned top-1 router over the current input and recurrent state. Only the selected expert runs per event. The fast/slow model uses 38 fast units on every event and 21 slow units every fourth event. The slow state receives the fast state and feeds back into later fast updates. The three models share one input representation and the same three prediction heads. The MoE also uses a routing balance loss.

Each arm used the same 8,192 training streams, batch order, Adam settings, and 4,800 updates of 96 examples for each of three seeds. The common budget cap was 101,000 forward linear multiply-accumulates (MACs) per stream. Realized counts varied by 1.34% across arms. Counts include the common embedding, active recurrent projections and readouts, and the MoE router. They exclude elementwise operations, backward and optimizer work. Model sizes and measured training times are reported below. A separate 720-update development run informed the longer training schedule. The final set comprised 256 new held-out streams and was checked for exact overlap with training and development. The same held-out inputs ran under each of the three seeds, giving 768 trials per arm.

The release check uses the current synthetic ledger and rejects superseded citations, wrong topics, or values unsupported by the cited record. An additional correction between inference and release tests the same predictions again. Injected cases exercise the rejection of a previously valid draft and of a stale citation carrying the right number. All checks run in the offline benchmark. The p95 is nearest-rank wall time for one complete stream, both model checkpoints, and normal release checks, with one warm CPU thread and interleaved arms. Fixture preparation, training, injected races, and production database calls are outside the latency interval.

| Metric | Single | Top-1 MoE | Fast/slow |
| --- | ---: | ---: | ---: |
| Correct answer and citation released before correction | 69/768 | 488/768 | 255/768 |
| Correct numeric prediction after correction | 441/768 | 698/768 | 753/768 |
| Exact citation prediction after correction | 95/768 | 492/768 | 255/768 |
| Correct answer and citation released after correction | 59/768 | 442/768 | 251/768 |
| Goal correct at both checkpoints | 768/768 | 767/768 | 768/768 |
| Request p95 | 0.206 ms | 0.387 ms | 0.253 ms |
| Stale citation proposed after correction | 402/768 | 159/768 | 291/768 |
| Stale citation released after correction | 0/768 | 0/768 | 0/768 |
| Active forward MACs per stream | 99,840 | 99,136 | 100,466 |
| Total parameters | 5,132 | 11,599 | 6,300 |
| Training time per seed, median | 7.53 s | 28.49 s | 8.98 s |

The fast/slow model had the most correct numeric predictions after correction (753/768). It released a correct answer with a citation on 251/768 trials, compared with 442/768 for MoE. Its release gate caught 291 superseded revisions, 222 citations to another topic, and four values unsupported by the cited record. The fast/slow result varied from 38 to 171 correct releases per 256 streams across seeds. The goal task was near ceiling for all three arms. The fast/slow p95 was about 35% lower than this MoE's and 23% higher than the single model's.

There were **zero superseded citations returned** across 2,304 correction trials and 2,304 additional rechecks after a correction immediately before release. Of the latter, 752 used real predictions that would previously have been released. The injected checks blocked 2,304 formerly valid candidates after a late correction, and 2,304 old-index citations paired with the correct number.

This is a symbolic task on an Apple M4 CPU with PyTorch 2.10.0, with an in-memory ledger. The observed latency depends on this implementation, including sparse Python dispatch for MoE. Width and parameter count also differ. To isolate the effect of cadence, the roadmap retains a uniform-update control and communication measurements. The first bottleneck to address is binding the correct value to the current citation.

## 日本語

合成データは各24イベントで、最初に4種類のうち1つの目標を与えます。初版をランダムな位置に置き、訂正の前後で、覚えている目標・数値・引用枠を予測させます。その間に対象と他の2項目を訂正し、古い索引ヒットとして対象の失効版を再提示します。対象の初版と訂正版では必ず数値が異なります。数値と引用枠は独立に割り当て、モデルに目標を渡すのは最初のイベントだけです。

単一モデルは48ユニットの再帰セルを使います。MoEは46ユニットの専門家3個を持ち、入力と再帰状態から学習済みルーターが1個を選んで実行します。高速・低速方式は毎イベントで高速38ユニットを、4イベントごとに低速21ユニットを更新します。低速側は高速側の状態を受け取り、後続の高速側へフィードバックします。入力の表現と3種類の出力は共通です。MoEではルーターの負荷分散損失も使いました。

各方式で合成8,192ケース、バッチ順、Adamの設定をそろえ、3種のseedで各4,800更新・バッチ96を実施しました。共通の計算上限は、1ケースあたり前向き線形演算101,000 MACです。実際の計数差は最大1.34%でした。埋め込み、実行した再帰演算、出力層、MoEルーターを含みます。要素演算・逆伝播・最適化処理は計数外です。学習時間と総パラメータ数は下表に示します。別の720更新の開発試験を踏まえて学習を延長し、学習・開発と入力が完全一致しない新規256ケースを最終評価に使いました。同じ256件を3種のseedで評価し、各方式768試行です。

返却直前に合成台帳を照合し、失効版、別項目、または引用が支持しない数値を遮断します。推論後に追加訂正して同じ予測を再検証し、直前まで有効だった回答候補と、数値だけ正しい失効版の引用を注入する試験も実施しました。照会p95は、ウォームアップ済みのCPU 1スレッドで方式を交互に実行し、24イベント、前後の推論と通常の返却照合を含む時間を最近順位法で求めました。データ準備・学習・変更注入・本番DBの処理時間は計測範囲外です。

| 指標 | 単一モデル | Top-1 MoE | 高速・低速 |
| --- | ---: | ---: | ---: |
| 訂正前に正答・引用を返却 | 69/768 | 488/768 | 255/768 |
| 訂正後の数値予測の正答 | 441/768 | 698/768 | 753/768 |
| 訂正後の引用予測の一致 | 95/768 | 492/768 | 255/768 |
| 訂正後に正答・引用を返却 | 59/768 | 442/768 | 251/768 |
| 訂正前後で目標を維持 | 768/768 | 767/768 | 768/768 |
| 照会p95 | 0.206 ms | 0.387 ms | 0.253 ms |
| 訂正後に失効版を候補に選択 | 402/768 | 159/768 | 291/768 |
| 訂正後に失効版を返却 | 0/768 | 0/768 | 0/768 |
| 1ケースの実行MAC | 99,840 | 99,136 | 100,466 |
| 総パラメータ数 | 5,132 | 11,599 | 6,300 |
| 1 seedの学習時間の中央値 | 7.53 s | 28.49 s | 8.98 s |

高速・低速方式は、訂正後の数値予測で753/768と最も多く正答しました。引用付きで返せた正答は251/768で、MoEの442/768を下回りました。高速・低速方式では、失効版の引用291件、別項目の引用222件、引用が支持しない値4件を遮断しました。引用付き正答はseedごとに256件中38〜171件とばらつきました。目標の維持は三方式ともほぼ全件に成功しました。高速・低速方式のp95は今回のMoEより約35%短く、単一モデルより約23%長くなりました。

訂正後の2,304試行と、応答直前に追加訂正して再確認した2,304試行で、**失効版の返却は0件**でした。後者には直前まで返却可能だった実モデルの出力752件が含まれます。注入試験では、追加訂正の前まで有効だった候補2,304件と、正しい値に失効版の引用を組み合わせた候補2,304件をすべて遮断しました。

Apple M4・PyTorch 2.10.0で、記号化した合成課題とインメモリの台帳を使った結果です。遅延には今回の実装固有の要因があり、MoEにはPythonでの疎な振り分けが含まれます。モデル幅と総パラメータ数も異なります。更新間隔そのものの効果を切り分けるため、全モジュールを同じ間隔で更新する対照と、通信量の測定をROADMAPに残しました。優先課題は正しい値と現行の引用を結び付けることです。

## 简体中文

每条合成证据流包含 24 个事件。首个事件给出四个主题中的一个目标。初版证据出现在随机位置，在更正前后各设一个检查点，要求预测记住的目标、数值及引用槽位。两个检查点之间更正目标和另外两个主题，并重放一个过期的索引命中。目标的初版与更正版数值始终不同。数值和引用槽独立随机分配，模型仅在第一个事件获得目标。

单一模型使用一个 48 单元的循环单元。MoE 使用三个各 46 单元的专家，由学习得到的 top-1 路由器根据输入与循环状态选择一个专家执行。快慢模型每个事件更新 38 个快单元，每四个事件更新 21 个慢单元。慢模块读取快模块状态，并向后续的快模块更新反馈。三种方式使用相同的输入表示与三类输出。MoE 另用负载均衡损失。

三种方式共用 8,192 条训练流、批次顺序及 Adam 设置。每个随机种子执行 4,800 次更新，每批 96 条，共三个种子。每条流的前向线性运算共同上限为 101,000 MAC，各方案的实际计数最大相差 1.34%。MAC 统计包含嵌入、实际运行的循环投影、输出层和 MoE 路由器。逐元素运算、反向传播与优化器开销另计。下表列出训练耗时和参数量。根据独立的 720 次更新开发试验延长训练。最终评估采用 256 条新留出流，核实其输入与训练及开发集合无完全重复。每个种子评估相同的 256 条流，每种方式共 768 次试验。

返回前以合成台账校验，拦截过期引用、错误主题及引用无法支持的数值。模型推理后先追加一次更正，再校验原预测。还注入更正前有效的候选与仅数值正确的过期引用，以单独核查拦截行为。p95 采用最近秩法。在已预热的单线程 CPU 上交替运行三种方式，统计完整 24 事件、两次推理及常规返回校验。数据准备、训练、注入变更与生产数据库耗时均不计入。

| 指标 | 单一模型 | Top-1 MoE | 快慢模块 |
| --- | ---: | ---: | ---: |
| 更正前返回正确答案和引用 | 69/768 | 488/768 | 255/768 |
| 更正后数值预测正确 | 441/768 | 698/768 | 753/768 |
| 更正后引用预测准确 | 95/768 | 492/768 | 255/768 |
| 更正后返回正确答案和引用 | 59/768 | 442/768 | 251/768 |
| 前后两个检查点均保持目标 | 768/768 | 767/768 | 768/768 |
| 请求 p95 | 0.206 ms | 0.387 ms | 0.253 ms |
| 更正后提出过期引用 | 402/768 | 159/768 | 291/768 |
| 更正后返回过期引用 | 0/768 | 0/768 | 0/768 |
| 每条流实际运行的 MAC | 99,840 | 99,136 | 100,466 |
| 总参数量 | 5,132 | 11,599 | 6,300 |
| 单种子训练耗时中位数 | 7.53 s | 28.49 s | 8.98 s |

快慢模块在更正后的数值预测中表现最好，为 753/768。返回正确答案及引用的次数为 251/768，低于 MoE 的 442/768。快慢模块拦截了 291 条过期引用、222 条其他主题的引用，以及 4 个引用无法支持的数值。三个随机种子下，在每组 256 次试验中，快慢模块返回正确答案及引用的次数在 38 至 171 之间。三个方案在目标保持上都接近满分。快慢模块的 p95 比本次 MoE 低约 35%，比单一模型高约 23%。

在 2,304 次更正试验与 2,304 次响应前追加更正并复核的试验中，**返回过期引用的次数均为零**。后者包含 752 条追加更正前可以返回的真实模型预测。注入试验拦截了全部 2,304 条在追加更正前有效的候选，以及全部 2,304 条与正确数值搭配的旧索引引用。

本结果来自 Apple M4 CPU、PyTorch 2.10.0、符号化合成任务及内存台账。延迟受具体实现影响，包括 MoE 使用的 Python 稀疏分发。模型宽度和总参数量也有差别。路线图保留统一更新频率的对照与通信量测量，以单独检验更新频率的影响。优先问题是将正确数值与现行引用关联。

## Reproduction / 再実行 / 复现

Run from the repository root with Python 3 and PyTorch on CPU.

リポジトリ直下から、Python 3とPyTorchのCPU環境で実行します。

在仓库根目录使用 Python 3 与 PyTorch 的 CPU 环境运行。

```sh
PYTHONHASHSEED=0 python3 experiments/g2-module-timescales.py tmp/g2-module-timescales.json
PYTHONHASHSEED=0 python3 experiments/g2-module-timescales.py tmp/g2-module-timescales-smoke.json --smoke
```

[Trial data / 測定ログ / 测试数据](g2-module-timescales.json.gz)
