# Verified revision links for candidate selection · 候補選択時の出典・版照合 · 候选选择时核验来源与版本

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [Reproduction / 再実行 / 复现](#reproduction--再実行--复现)

## English

The experiment replays the preceding competing-source benchmark. It uses exactly the same 8,200 training streams, three seeds, batch order, 320 held-out streams, 1,280 held-out synthetic sources, event gaps, and 32 pairs with indistinguishable visible records but different true revision positions. Each of the four models is trained once per seed and reused for both arms. The runner checks the training and held-out input hashes and verifies the baseline decisions, citation slots, and outcomes case by case against the previously published data.

The baseline ranks every visible citation slot and checks the selected pin at release. The verified arm first resolves the sources in scope to exact revisions or confirmed absence. An absent link is treated as unresolved. The model scores the same slots, and only slots matching visible current pins at the highest eligible source priority can win. The model's predicted goal and answer decision still have to pass release validation. Missing links or an unseen leading pin result in a hold with no citation. The final guard recomputes priority and conflict from the live ledger and compares exact pins. A conflict returns both current citations only when both are visible and verified.

The two arms use one identical forward pass per request. Active linear MACs per stream are 158,080 for the single model, 159,572 for MoE, and 158,716 for both module schedules, under the original cap of 162,000. The nearest-rank p95 includes the selection lookups, inference for both checkpoints, and final verification on a warm Apple M4 CPU thread with PyTorch 2.10.0. Both method and model order are rotated. Lookup uses a local in-memory synthetic ledger. Fixture preparation and injected changes are outside the timed interval.

Each pair reports baseline → verified selection.

| Metric | Single | Top-1 MoE | Uniform | Fast/slow |
| --- | ---: | ---: | ---: | ---: |
| Correct answer with exact current citation | 291/576 → 499/576 | 285/576 → 473/576 | 299/576 → 477/576 | 299/576 → 483/576 |
| Answerable cases withheld | 285/576 → 77/576 | 291/576 → 103/576 | 277/576 → 99/576 | 277/576 → 93/576 |
| Correct mandatory holds | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 |
| Conflict holds with both current citations | 192/192 → 192/192 | 192/192 → 192/192 | 192/192 → 192/192 | 192/192 → 192/192 |
| Request p95 | 0.321 ms → 0.335 ms | 0.558 ms → 0.584 ms | 0.289 ms → 0.313 ms | 0.288 ms → 0.312 ms |

Fast/slow recovered 184 correct answers with exact citations and reduced unnecessary holds from 277 to 93. The four arms recovered 758 answers in total. No case with an originally correct answer regressed. On the indistinguishable-input subset, all four arms reached 192/192 with verified links, up from 73/192 for the single model and 75/192 for the other arms. The remaining answerable holds reflect the model's goal or decision gate. The selection checks added 0.014–0.026 ms to pooled p95 on this local harness.

The verified arm withheld without citations in all 3,840 trials with a missing revision link and all 2,304 trials where the current leading revision was absent from the visible view. It returned **zero superseded citations** during ordinary release and after 2,304 late corrections to the selected source, including unchanged-value revisions. It also withheld without citations in 2,304 late peer conflicts while the selected citation was still current. Each late scenario included 1,932 actual model answers that had passed before the change. Once the corrected peer revision was visible, the guard withheld the answer and cited both current sources. The next comparison can test direct release of an unambiguous, fully verified result to see whether the remaining model-induced holds can be reduced while preserving the final check.

## 日本語

前回の競合出典試験と同じ学習ケース8,200件、3種のseed、バッチ順、未使用の評価ケース320件・合成出典系列1,280件、イベント間隔を使いました。見える入力が同じで現行版の位置だけが異なる32組も共通です。4方式をseedごとに1回ずつ学習し、変更前後で同じ重みを使いました。学習・評価入力のハッシュを照合し、旧方式の判断、引用位置、返却結果が前回の公開ログとケース単位で一致することを確認します。

旧方式では見えているすべての引用候補に順位を付け、選んだ候補の版を返却時に確認します。照合付き方式では、先に対象出典ごとの厳密な現行版または現行版なしを確認します。対応自体が欠けていれば未確定とします。モデルは同じ候補を採点し、実際に見えている現行版かつ利用可能な出典の最上位に該当する候補だけを選べるようにしました。モデルが予測した目標と回答可否も返却判定に使います。版の対応が欠けた場合や最上位の現行版が未提示の場合は、引用なしで保留します。返却直前に現行台帳から優先順位と矛盾を再判定し、出典と版を再照合します。矛盾時に両方を引用するのは、両方の現行版が提示され照合できる場合です。

両方式は照会ごとに同一の前向き計算を1回行います。前回と同じ上限162,000 MACで、単一モデル158,080、MoE 159,572、均一更新と高速・低速は158,716です。p95はApple M4・PyTorch 2.10.0でウォームアップ済みのCPU 1スレッドを使い、方式とモデルの順を交互にし、候補時の照合、両時点の推論と返却時の照合を最近順位法で計測しました。照合先はインメモリの合成台帳です。試験データ構築と訂正注入は計測範囲外です。

各セルは旧方式 → 事前照合付き方式です。

| 指標 | 単一モデル | Top-1 MoE | 均一更新 | 高速・低速 |
| --- | ---: | ---: | ---: | ---: |
| 正答と現行引用を返却 | 291/576 → 499/576 | 285/576 → 473/576 | 299/576 → 477/576 | 299/576 → 483/576 |
| 回答可能だが保留 | 285/576 → 77/576 | 291/576 → 103/576 | 277/576 → 99/576 | 277/576 → 93/576 |
| 必要な保留を正しく実行 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 |
| 矛盾時に保留し両方の現行版を引用 | 192/192 → 192/192 | 192/192 → 192/192 | 192/192 → 192/192 | 192/192 → 192/192 |
| 照会p95 | 0.321 ms → 0.335 ms | 0.558 ms → 0.584 ms | 0.289 ms → 0.313 ms | 0.288 ms → 0.312 ms |

高速・低速方式では、現行引用付きの正答を184件取り戻し、回答可能なのに保留した件数を277件から93件に減らしました。4方式の合計では758回答を改善し、旧方式で正答と現行引用を返せたケースの退行は0件でした。同じ見え方でも現行版が異なる対の部分では、単一モデル73/192、その他75/192から、全方式で192/192に改善しました。照合後も残った保留は、モデルによる目標または回答可否の判定に起因します。インメモリの試験では、事前照合を加えたp95の増分は0.014〜0.026 msでした。

事前照合付き方式では、版対応を欠落させた3,840試行と、現行の最上位版が未提示だった2,304試行のすべてで、引用なしで保留しました。通常の返却と、選んだ出典を応答直前に訂正した2,304試行で、**失効版の返却は0件**でした。値が同じで版だけが変わる訂正も含みます。選んだ版が現行のまま別出典の訂正で矛盾が生じた2,304試行でも、引用なしで保留しました。直前訂正の各試験には、変更前に返却可能だった実モデルの回答1,932件を含みます。訂正した別出典の新版が提示された後は、値を保留して両方の現行版を引用できました。次は根拠が一意に検証できる場合に結果を直接返し、最終照合を維持しながらモデル判定による保留を減らせるか比較します。

## 简体中文

本次重放上一轮竞争来源对照。两种方法使用完全相同的 8,200 条训练流、三个种子、批次顺序、320 条留出评估流及其 1,280 个合成来源、事件间隔，以及可见输入相同但现行版本位置不同的 32 对案例。每个模型在每个种子上只训练一次，两种方法共用权重。运行器核对训练及评估输入的哈希，并逐案例将基线决策、引用槽位及返回结果与上次发布的数据核对。

基线对全部可见引用槽打分，仅在返回时核验选中的版本。核验方法先解析对应来源的精确现行版本或经确认的无现行版本状态。映射缺失视为无法确定。模型对同一组候选评分，仅允许当前可见、精确版本匹配且来源优先级最高的合格候选胜出。返回仍需通过模型预测的目标和作答决策。映射缺失或最高优先级的现行版本尚未展示时，暂缓且不返回引用。返回前用当前台账重新核验优先级、冲突以及精确版本。发生冲突时，仅在两条现行证据均可见且通过核验时引用两条。

每次请求只执行一次相同的前向计算。沿用 162,000 MAC 的上限，单一模型为 158,080，MoE 为 159,572，两种双模块架构均为 158,716。p95 用最近秩法测量，在 Apple M4 与 PyTorch 2.10.0 上运行已预热的单线程 CPU，交替改变方法和模型顺序。用时包含候选核验、两个检查点的推理及最终校验。核验在本地内存合成台账执行，数据准备及注入变更均不计时。

每格依次为基线 → 核验后选择。

| 指标 | 单一模型 | Top-1 MoE | 统一更新 | 快慢模块 |
| --- | ---: | ---: | ---: | ---: |
| 返回正确答案及现行引用 | 291/576 → 499/576 | 285/576 → 473/576 | 299/576 → 477/576 | 299/576 → 483/576 |
| 可回答但暂缓 | 285/576 → 77/576 | 291/576 → 103/576 | 277/576 → 99/576 | 277/576 → 93/576 |
| 正确执行必要暂缓 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 |
| 冲突时暂缓并引用两个现行版本 | 192/192 → 192/192 | 192/192 → 192/192 | 192/192 → 192/192 | 192/192 → 192/192 |
| 请求 p95 | 0.321 ms → 0.335 ms | 0.558 ms → 0.584 ms | 0.289 ms → 0.313 ms | 0.288 ms → 0.312 ms |

快慢模块新增 184 条带精确现行引用的正确答案，可回答但暂缓的次数从 277 降至 93。四种架构共新增 758 条正确作答，基线已有的正确作答均得到保留。在可见输入相同的子集上，单一模型从 73/192、其余从 75/192，均提高到 192/192。剩余不必要暂缓来自模型对目标或作答可行性的判断。本地内存试验中，事前核验使合并 p95 增加 0.014 至 0.026 ms。

核验方法在 3,840 次映射缺失试验以及 2,304 次最高优先级现行版本未展示的试验中，均暂缓且无引用。常规返回和 2,304 次响应前更正选中来源的试验中，**返回过期引用的次数为零**。测试也涵盖数值相同但版本变更。另一来源更正引入冲突、所选引用本身仍有效的 2,304 次试验，也均暂缓且无引用。两类最后时刻的更正各包含 1,932 条变更前可以返回的真实模型答案。待另一来源的新版本展示后，校验层会暂缓给出数值，并引用两个现行来源。下一步对证据已唯一核验的情况试验直接返回，在保留最终校验的同时减少模型判断造成的暂缓。

## Reproduction / 再実行 / 复现

Run from the repository root with Python 3 and PyTorch on CPU.

リポジトリ直下で、Python 3とPyTorchのCPU環境を使用します。

在仓库根目录使用 Python 3 与 PyTorch 的 CPU 环境运行。

```sh
PYTHONHASHSEED=0 python3 experiments/g2-verified-citation-links.py tmp/g2-verified-citation-full.json.gz
PYTHONHASHSEED=0 python3 experiments/g2-verified-citation-links.py tmp/g2-verified-citation-smoke.json --smoke
```

[Trial data / 測定ログ / 测试数据](g2-verified-citation-links.json.gz) · [Previous comparison / 前回の比較 / 上次对照](g2-competing-citations.md)
