# Binding values to current citations · 数値と現行の引用を結び付ける · 数值与现行引用关联

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [Reproduction / 再実行 / 复现](#reproduction--再実行--复现)

## English

The model predicts the task goal and scores each visible evidence slot against the recurrent state. The value and citation are read together from the selected record. The release check requires an exact match with the current source ID, revision, topic, and value, and checks that the cited topic agrees with the requested goal. The scorer can select stale evidence. It receives visibility and revision information from the event history, and has no access to the final ledger. For an ablation on the same input and trained state, we also evaluate separately predicted values and citation slots, and a third readout that combines the new pointer with the independently predicted value.

The synthetic streams have 36 events and two queries. The first event supplies one of four goals. The target and two other sources are corrected, and the old target revision is replayed as an indexed hit. The correction-to-replay delay is two or four events in training and 12 or 14 in evaluation. The evaluation contains 1,024 unseen synthetic source series across 256 streams. Source IDs have disjoint namespaces, appear in the release ledger, and are absent from model input. Topic labels and the document format are shared across splits. Each of three seeds used the same 8,192 training streams and batch order across arms, with 3,200 Adam updates of 96 streams.

The single arm has one 48-unit recurrent cell. The MoE arm routes each event to one of four 46-unit experts. The two-module arms use two 45-unit states, identical weights at initialization within a seed, and the same number of state updates. Uniform updates both every three events. Fast/slow updates them every two and six events. For both arms, each event contributes to both modules through means over their causal windows. The common cap is 162,000 forward MACs per stream. Counts include embeddings, recurrent projections, routing, and readouts. Realized totals differ by at most 1.08% overall and are identical for the two-module arms. Elementwise operations, backward and optimizer costs are outside this cap.

Communication counts logical float32 bytes crossing core-module boundaries per stream, including reads of a retained state. It excludes the shared input and readout, memory traffic within modules, and device or network overhead. The latency is nearest-rank p95 for a warm single-threaded CPU request, including both checkpoints, pointer inference, paired value and citation construction, and release checks. Input fixture construction and injected races are outside the measured interval. Runs use PyTorch 2.10.0 on Apple M4 and a synthetic in-memory ledger.

| Metric | Single | Top-1 MoE | Uniform | Fast/slow |
| --- | ---: | ---: | ---: | ---: |
| Before correction, correct answer with citation | 768/768 | 768/768 | 768/768 | 768/768 |
| After correction, independent readouts jointly correct | 18/768 | 15/768 | 16/768 | 24/768 |
| After correction, pointer with independently predicted value | 163/768 | 158/768 | 166/768 | 155/768 |
| After correction, bound numeric candidate correct | 768/768 | 768/768 | 768/768 | 767/768 |
| After correction, exact citation selected | 768/768 | 768/768 | 768/768 | 767/768 |
| After correction, bound answer with correct citation released | 768/768 | 767/768 | 768/768 | 767/768 |
| Goal correct at both checkpoints | 768/768 | 767/768 | 768/768 | 768/768 |
| Core communication per stream | 0 B | 16,704 B | 4,320 B | 4,320 B |
| Request p95 | 0.320 ms | 0.592 ms | 0.288 ms | 0.281 ms |
| Active forward MACs per stream | 160,192 | 161,632 | 161,920 | 161,920 |
| Trainable parameters | 6,412 | 16,184 | 14,770 | 14,770 |
| Training time per seed, median | 7.72 s | 32.19 s | 6.55 s | 6.80 s |

On the same trained fast/slow states, predicting value and citation separately yielded 24/768 correct releases after correction. Using the learned evidence pointer with the independently predicted value reached 155/768. Reading the value from the selected record reached 767/768. The remaining case proposed the superseded citation at the 12-event delay and abstained at release. The MoE selected the right citation in all cases and withheld once because its predicted goal differed from the requested goal.

Uniform and fast/slow exchanged 4,320 bytes each. Their direction counts were 2,160/2,160 and 3,240/1,080 bytes from the second module to the first and back, respectively. Linear-layer hooks on two sample streams confirmed the operation and transfer counts. Both schedules scored near the ceiling. Fast/slow p95 was 0.281 ms versus 0.288 ms for uniform, and per-seed p95 ranges overlapped (0.272–0.301 ms and 0.271–0.337 ms). The experiment shows the benefit of the shared citation readout. The small differences between update schedules leave their relative quality open.

All four arms returned **zero superseded citations** in 3,072 ordinary trials and 3,072 rechecks after an immediate correction. Of the latter, 3,070 were real model candidates that had been eligible just before the correction. The injected checks blocked all 3,072 previously valid drafts and all 3,072 cases pairing the right value with an old citation. The late correction kept the numeric value unchanged in half of the trials. The next evaluation can increase discrimination by adding multiple competing source series per topic and limiting the revision cues available to the scorer.

## 日本語

モデルはタスクの目標を予測し、再帰状態から照会時点で見えている各根拠を採点します。選んだ同一レコードから値と引用を組み立て、返却直前に出典ID・版・項目・値を現行台帳で照合します。引用の項目と照会の目標の一致も確認します。採点器はイベント列から可視性と版を読み、最終台帳の状態は参照しません。このため失効版も選択候補になります。同じ学習済み状態と入力で、値・引用を別々に予測する方式と、新しい引用選択に予測値を組み合わせる方式も比較しました。

合成課題は36イベントと2回の照会で構成します。最初のイベントで4種類の目標のうち1つを与えます。対象と他の2出典を訂正し、対象の失効版を古い索引ヒットとして再提示します。対象の訂正から旧版の再提示までの間隔は、学習で2・4イベント、評価で12・14イベントです。評価は256ケース、学習と重複しない1,024件の合成出典系列を使います。出典IDは分割ごとに分離し、返却台帳だけが参照します。項目ラベルと文書形式は両分割で共通です。3種のseedごとに全方式で同じ8,192学習ケースとバッチ順を使い、バッチ96でAdamを3,200回更新しました。

単一モデルは48ユニットの再帰セルを1個使います。MoEは46ユニットの専門家4個からイベントごとに1個を選びます。2モジュールの方式は45ユニットずつで、同じseedなら初期重みも同一です。均一更新では両方を3イベントごとに、高速・低速ではそれぞれ2・6イベントごとに更新します。各イベントは、各モジュールの更新までの区間平均に入り、両方に伝わります。共通上限は1ケースあたり前向き演算162,000 MACです。埋め込み、再帰演算、ルーター、出力層を含めた計数差は最大1.08%で、2モジュールの方式は演算量・更新回数とも同一です。要素演算・逆伝播・最適化処理は計数外です。

通信量は中核モジュール間で論理的に受け渡すfloat32のバイト数です。保持した状態の再読込も計上します。共通の入出力、モジュール内部のメモリ転送、機器・ネットワークの費用は含みません。p95はウォームアップ済みのCPU 1スレッドで、両照会時点の推論、値と引用の組み立て、返却照合までを最近順位法で計測しました。試験データの構築と訂正の注入は時間計測の範囲外です。Apple M4・PyTorch 2.10.0と、インメモリの合成台帳を使用しました。

| 指標 | 単一モデル | Top-1 MoE | 均一更新 | 高速・低速 |
| --- | ---: | ---: | ---: | ---: |
| 訂正前の正答と引用 | 768/768 | 768/768 | 768/768 | 768/768 |
| 訂正後に値と引用を独立予測して正答 | 18/768 | 15/768 | 16/768 | 24/768 |
| 訂正後に新しい引用選択と予測値で正答 | 163/768 | 158/768 | 166/768 | 155/768 |
| 訂正後に引用から取得した数値が正しい | 768/768 | 768/768 | 768/768 | 767/768 |
| 訂正後に正しい引用を選択 | 768/768 | 768/768 | 768/768 | 767/768 |
| 訂正後に正答と正しい引用を返却 | 768/768 | 767/768 | 768/768 | 767/768 |
| 訂正前後で目標を維持 | 768/768 | 767/768 | 768/768 | 768/768 |
| 1ケースのモジュール間通信 | 0 B | 16,704 B | 4,320 B | 4,320 B |
| 照会p95 | 0.320 ms | 0.592 ms | 0.288 ms | 0.281 ms |
| 1ケースの前向きMAC | 160,192 | 161,632 | 161,920 | 161,920 |
| 学習パラメータ数 | 6,412 | 16,184 | 14,770 | 14,770 |
| 1 seedの学習時間の中央値 | 7.72 s | 32.19 s | 6.55 s | 6.80 s |

高速・低速方式では、同じ学習済み状態から値と引用を別々に予測すると、訂正後に正答と正しい引用を返せたのは24/768でした。新しい引用選択と独立に予測した値を使うと155/768、選んだ根拠から値を取り出すと767/768でした。残る1件では12イベントの間隔で失効版を選んだため、返却時に保留しました。MoEは全件で正しい引用を選び、目標の予測が照会と合わなかった1件を保留しました。

モジュール間通信は均一更新と高速・低速の両方式で4,320 Bでした。第2モジュールから第1への通信と逆方向の内訳は、均一更新で2,160／2,160 B、高速・低速で3,240／1,080 Bです。2ケースで線形層の実行を記録し、演算量と境界の転送量を照合しました。両方式で正答率はほぼ上限に達しました。p95は高速・低速0.281 ms、均一更新0.288 msで、seed別の範囲も重なりました（0.272〜0.301 ms、0.271〜0.337 ms）。今回確認できた改善は根拠を選んで値と引用を一緒に返す方式の効果です。更新間隔の比較には、方式間の差が出る課題が必要です。

通常の訂正後3,072試行と、応答直前に追加訂正して再確認した3,072試行で、**失効版の返却は0件**でした。後者のうち3,070件は追加訂正の直前まで返却できた実モデルの候補です。注入試験でも、直前まで有効な候補3,072件と、正しい値に失効版の引用を組み合わせた3,072件を全件遮断しました。追加訂正の半数は値を変えず版だけを更新しました。次は同じ項目を扱う複数の出典系列と、版の手掛かりが限られる課題を加えます。

## 简体中文

模型预测任务目标，并根据循环状态为查询时可见的各证据槽打分。数值和引用均取自选中的同一条记录。返回前用当前台账核对来源 ID、版本、主题和数值，并检查引用主题是否符合所请求的目标。评分器从事件流获得可见性和版本信息，无法读取最终台账，因此仍可能选中过期证据。在相同输入和已训练状态上，另测量分别预测数值及引用槽，以及用新指针选引用、数值仍由模型独立预测的两种方式。

每条合成流包含 36 个事件和两次查询。首个事件给出四种目标之一。目标来源与另外两个来源均发生更正，目标的旧版本作为过期索引命中再次出现。目标更正与旧版重放的间隔在训练中为 2 或 4 个事件，在评估中为 12 或 14 个。评估包含 256 条流和 1,024 个与训练不重叠的合成来源系列。来源 ID 按分割隔离，只出现在返回台账中。主题标签与文档格式在训练和评估中相同。每个随机种子下，各组使用相同的 8,192 条训练流和批次顺序，批量设为 96，执行 3,200 次 Adam 更新，共三个种子。

单一模型使用一个 48 单元的循环单元。MoE 从四个各有 46 单元的专家中为每个事件选择一个。两种双模块架构各用两个 45 单元的状态，在相同随机种子下初始权重一致，更新次数也相同。统一更新架构每三个事件更新两个模块。快慢架构分别每两个和六个事件更新。每个事件通过因果窗口的平均值传递给两个模块。共同上限为每条流 162,000 次前向 MAC，包含嵌入、循环投影、路由和读出。各组实际用量最大相差 1.08%，两种双模块架构完全一致。逐元素运算、反向传播和优化器开销未计入。

通信量按核心模块边界传递的 float32 字节数统计，包括重复读取保留的状态。统计范围不含共同的输入和读出、模块内部的内存传输、设备或网络开销。p95 采用最近秩法，在已预热的单线程 CPU 上测量，涵盖两个查询时点的推理、数值与引用的组装以及返回校验。试验数据准备和注入更正均在测量区间之外。环境为 Apple M4、PyTorch 2.10.0 和内存合成台账。

| 指标 | 单一模型 | Top-1 MoE | 统一更新 | 快慢模块 |
| --- | ---: | ---: | ---: | ---: |
| 更正前返回正确答案和引用 | 768/768 | 768/768 | 768/768 | 768/768 |
| 更正后独立预测数值和引用均正确 | 18/768 | 15/768 | 16/768 | 24/768 |
| 更正后用新引用指针和独立数值预测正确 | 163/768 | 158/768 | 166/768 | 155/768 |
| 更正后从引用取得的数值正确 | 768/768 | 768/768 | 768/768 | 767/768 |
| 更正后精确选中引用 | 768/768 | 768/768 | 768/768 | 767/768 |
| 更正后返回正确答案和引用 | 768/768 | 767/768 | 768/768 | 767/768 |
| 两个检查点均保持目标 | 768/768 | 767/768 | 768/768 | 768/768 |
| 每条流核心模块通信量 | 0 B | 16,704 B | 4,320 B | 4,320 B |
| 请求 p95 | 0.320 ms | 0.592 ms | 0.288 ms | 0.281 ms |
| 每条流前向 MAC | 160,192 | 161,632 | 161,920 | 161,920 |
| 可训练参数量 | 6,412 | 16,184 | 14,770 | 14,770 |
| 单种子训练耗时中位数 | 7.72 s | 32.19 s | 6.55 s | 6.80 s |

在相同的快慢模块训练状态上，分别预测数值和引用时，更正后正确返回的次数为 24/768。使用新指针选引用并保留独立预测的数值时达到 155/768，直接从选中的记录读取数值时达到 767/768。剩余一例发生在间隔为 12 个事件时，模型选中过期版本，因此在返回校验时暂缓。MoE 在所有试验中都选中正确引用，其中一次因预测的目标与所请求目标不符而暂缓。

统一更新和快慢模块每条流的通信量均为 4,320 B。从第二模块到第一模块及反向的字节数，统一更新分别是 2,160 与 2,160，快慢模块分别是 3,240 与 1,080。对两个样本记录了实际调用的线性层，复核运算与边界传输量。两种更新方式的正确率都接近满分。快慢模块 p95 为 0.281 ms，统一更新为 0.288 ms。按随机种子统计的范围也有重叠，分别为 0.272 至 0.301 ms 和 0.271 至 0.337 ms。本次确认了从同一记录取得数值和引用的收益。要区分更新频率的作用，还需更具区分度的任务。

四种方式在 3,072 次常规更正试验及 3,072 次响应前追加更正后复核中，**返回过期版本的次数均为零**。后者包含 3,070 条在追加更正前可返回的真实模型候选。注入试验共拦截 3,072 条原本有效的候选及 3,072 条数值正确却引用旧版的候选。半数追加更正只更新版本，数值保持不变。下一步加入同一主题下互相竞争的来源系列，以及版本线索更少的任务。

## Reproduction / 再実行 / 复现

Run from the repository root with Python 3 and PyTorch on CPU.

リポジトリ直下で、Python 3とPyTorchのCPU環境を使用します。

在仓库根目录使用 Python 3 与 PyTorch 的 CPU 环境运行。

```sh
PYTHONHASHSEED=0 python3 experiments/g2-module-citation-binding.py tmp/g2-module-binding.json
PYTHONHASHSEED=0 python3 experiments/g2-module-citation-binding.py tmp/g2-module-binding-smoke.json --smoke
```

[Trial data / 測定ログ / 测试数据](g2-module-citation-binding.json.gz) · [First study / 初回比較 / 初次比较](g2-module-timescales.md)
