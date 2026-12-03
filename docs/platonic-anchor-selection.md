# Anchor-guided review selection / アンカーによるレビュー対象の選択 / 基于锚点的复核样本选择

2026-12-03 · [Balestriero and LeCun, Platonic Reasoning, arXiv v1](https://arxiv.org/html/2611.41696v1)

| Selection / 選択 / 选择 | Mean classes covered / 平均カバー数 / 平均覆盖类别 | Held-out accuracy / 正答率 / 准确率 |
| --- | ---: | ---: |
| Random / 無作為 / 随机 | 2.38/4 | 59.4% |
| State anchor / 状態アンカー / 状态锚点 | 4.00/4 | 100.0% |
| Sensor-only anchor / センサー値のみ / 仅传感器值 | 2.36/4 | 59.0% |

**English.** Adopt anchor-only selection as an offline research candidate for prioritizing which cross-modal pairs a human reviews. The paper clusters frozen anchor features before reading captions. Its small-pair alignment experiments differ from view search, which uses a few hundred pairs to select views. Its limitations describe how the anchor can discard task-relevant information.

The local experiment uses 50 imbalanced synthetic candidates, four selected pairs per arm, 32 balanced held-out rows and 64 shuffled trials. The state anchor encodes true classes as one-hot vectors, while the nuisance anchor has only a sensor value unrelated to class. Farthest-first selection is a small analogue of diversity selection. All arms classify with the same state representation to isolate selection. The favorable result is a sanity check with an idealized anchor. A follow-up should fix a real encoder and corpus before scoring, split by original source, compare random and modality-stratified draws at the same budget, and explicitly test attributes that the anchor may discard. Original evidence, provenance and approval rules remain authoritative.

**日本語。** 固定アンカーの表現を使い、人が確認するクロスモーダルの対応ペアを選ぶ方法を、オフライン研究候補として採用する。論文ではキャプションを見る前にアンカーの特徴をクラスタリングしている。少数ペアで表現を整列する実験とは別に、ビュー探索には数百の対応ペアを使う。アンカーが捨てた情報は下流の課題にも影響する。

合成の候補50件、選択予算4件、均等な評価32件、並び順を変えた64試行で検証した。状態アンカーには真の分類を直接符号化し、対照アンカーには分類と無関係なセンサー値を入れた。アンカー選択は既選択の点から最も離れた点を追加し、評価時の分類には全方式で同じ状態表現を使った。数値は理想的なアンカーを使った動作検証。次は実データとエンコーダを固定し、原出典単位で分割して、無作為選択・モダリティ別の層化選択と同予算で比較する。アンカーが落としやすい属性も個別に測る。根拠・出典・承認は既存のルールに従う。

**简体中文。** 将基于固定锚点的样本选择纳入离线研究，用来决定人工优先核对哪些跨模态配对。论文在读取说明文本前聚类固定的锚点特征。少量配对用于对齐，与使用数百配对进行视图搜索的实验条件有别。锚点丢失的属性会限制下游任务。

实验使用50个不均衡合成候选、每组4个样本、32个平衡留出样本和64轮随机排序。状态锚点直接编码真实类别，对照锚点仅含与类别无关的传感器数值。选择采用最远点优先，所有组在同一状态表征上分类。结果用于验证理想锚点下的机制。后续在固定真实数据与编码器后，按原始来源划分，用同等预算比较随机与按模态分层的抽样，并检查锚点可能丢失的属性。原始证据、来源及审批规则继续生效。

```sh
bun experiments/anchor-review-selection.js
```
