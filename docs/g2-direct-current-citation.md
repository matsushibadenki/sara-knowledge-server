# Direct answers with a current citation · 現行根拠からの直接返却 · 从现行证据直接作答

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [Reproduction / 再実行 / 复现](#reproduction--再実行--复现)

## English

The hybrid route returns a structured value and one citation directly when its query topic and exactly one distinct, visible, highest-priority source pin are verified. Repeated sightings of the same source revision count as one pin. Distinct top-priority pins with the same value still use the existing model to select a citation. Conflicting evidence, missing evidence, and unresolved revision links cause a hold without a model call. A conflict includes both current citations when they are visible and verifiable.

At release the route reads source and revision links again and checks the live ledger. A direct answer requires the original pin to remain current and unique. A same-value replacement invalidates the original pin, and a newly eligible peer can invalidate uniqueness. An unseen current revision or an incomplete revision map causes a hold with no citations. If the currently conflicting pins are both visible, the guard withholds the value and cites both. It never promotes a request that was held at preparation into a direct answer during release.

The comparison uses the same 320 held-out streams, 1,280 held-out synthetic source series, and three training seeds as the verified-link experiment. Model weights are shared between the always-call model comparison and the hybrid route in each seed and architecture. The runner checks corpus hashes, batch hashes and MACs, and reproduces the previous verified-model outcomes on every case. Each timed request asks about the post-correction checkpoint. A model call still runs the original 36-event inference when needed. The model and route order rotate, and nearest-rank p95 and the median are measured with one warmed CPU thread on an Apple M4 using PyTorch 2.10.0. The synthetic in-memory measurements include source and revision lookup and release verification. Cold startup, fixture construction and injected races are separate.

Each cell reports the verified model → the hybrid route.

| Metric | Single | Top-1 MoE | Uniform | Fast/slow |
| --- | ---: | ---: | ---: | ---: |
| Correct value with a current citation | 499/576 → 499/576 | 473/576 → 475/576 | 477/576 → 477/576 | 483/576 → 483/576 |
| Answerable cases withheld | 77/576 → 77/576 | 103/576 → 101/576 | 99/576 → 99/576 | 93/576 → 93/576 |
| Correct mandatory holds | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 |
| Model calls | 960 → 192 | 960 → 192 | 960 → 192 | 960 → 192 |
| Overall median | 0.312 ms → 0.016 ms | 0.559 ms → 0.016 ms | 0.283 ms → 0.017 ms | 0.281 ms → 0.016 ms |
| Overall p95 | 0.387 ms → 0.355 ms | 0.684 ms → 0.622 ms | 0.354 ms → 0.325 ms | 0.349 ms → 0.324 ms |
| Unique-evidence cohort p95 | 0.389 ms → 0.021 ms | 0.692 ms → 0.020 ms | 0.355 ms → 0.021 ms | 0.357 ms → 0.021 ms |

Per architecture, 384 of 960 requests returned an answer directly and 384 held without inference. The 192 agreeing cases with multiple eligible pins still used the model. Model calls fell **80% overall**, or from 576 to 192 on answerable requests. The hybrid returned all 384 unique-pin answers correctly for every architecture. MoE recovered two answers, and the other arms preserved accuracy and the number of holds. The overall p95 still includes the model fallback. The unique-pin cohort isolates the local cost of the direct route.

Ordinary evaluation returned **zero superseded citations**. Separate checks on the 320 held-out streams withheld without citations with one revision link missing at preparation (320 cases), with a link missing at release (320), or with a current leading pin missing from the visible view (256). On 128 unique-pin cases per injection, the direct route held after a correction to the selected source, a competing-source correction introducing a conflict, or a new equally ranked source agreeing on the value. A stale lookup paired with the advanced ledger also could not release the old pin or preserve a uniqueness claim invalidated by a peer. An additional 64 late revisions on the model-fallback route also held without a stale citation. The conflict response cited both current versions once they were visible. These are offline tests against the synthetic ledger. Pilot integration can reuse the production release transaction to verify source versions and access before sending a response.

## 日本語

照会の項目について、見えている最上位の現行根拠が厳密に1つの出典・版に確定し、値を確認できれば、値と引用1件を直接返します。同じ出典版が複数箇所に現れても根拠は1件と数えます。同順位の複数の根拠で値が一致する場合は、既存モデルで引用を選びます。矛盾、根拠不足、版対応の未確定ではモデルを呼ばずに保留します。矛盾時に両方の現行版が見えて照合できる場合は、両方の引用を示します。

返却直前に出典・版の対応と現行台帳を再確認します。直接返却は、準備時に選んだ根拠が現行かつ一意のままの場合に限ります。値が同じ訂正でも旧版の引用は失効し、別出典が有効になると根拠の一意性が失われることがあります。現行版が未提示、または版の対応表が不完全なら引用なしで保留します。矛盾を起こした両方の現行版が見えていれば、値は保留して引用を提示します。準備時に保留したリクエストは、返却時の確認だけで直接回答に切り替えません。

事前版照合の試験と同じ未使用の評価320ケース、合成出典系列1,280件、3種の学習seedを使いました。各seed・モデルで、毎回モデルを呼ぶ対照と直接返却を使う方式の重みは共通です。データと学習バッチのハッシュ、前向きMAC数を照合し、変更前の照合付きモデル方式とケースごとの結果が一致することを確認します。計時対象は訂正後の照会です。モデルを呼ぶ場合は従来と同じ36イベントを処理します。Apple M4・PyTorch 2.10.0で、ウォームアップ後にCPU 1スレッドを使い、モデルと方式の順を交互にして中央値と最近順位法のp95を求めました。インメモリの合成台帳の参照と返却照合を含み、コールドスタート、データ準備、変更注入は計時外です。

各セルは事前照合付きモデル方式 → 直接返却併用方式です。

| 指標 | 単一モデル | Top-1 MoE | 均一更新 | 高速・低速 |
| --- | ---: | ---: | ---: | ---: |
| 正答と現行引用を返却 | 499/576 → 499/576 | 473/576 → 475/576 | 477/576 → 477/576 | 483/576 → 483/576 |
| 回答可能だが保留 | 77/576 → 77/576 | 103/576 → 101/576 | 99/576 → 99/576 | 93/576 → 93/576 |
| 必要な保留を正しく実行 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 |
| モデル呼び出し回数 | 960 → 192 | 960 → 192 | 960 → 192 | 960 → 192 |
| 全体の中央値 | 0.312 ms → 0.016 ms | 0.559 ms → 0.016 ms | 0.283 ms → 0.017 ms | 0.281 ms → 0.016 ms |
| 全体のp95 | 0.387 ms → 0.355 ms | 0.684 ms → 0.622 ms | 0.354 ms → 0.325 ms | 0.349 ms → 0.324 ms |
| 根拠が一意なケースのp95 | 0.389 ms → 0.021 ms | 0.692 ms → 0.020 ms | 0.355 ms → 0.021 ms | 0.357 ms → 0.021 ms |

各モデルの960試行のうち、384件は値と引用を直接返し、384件は推論せず保留しました。同順位の複数根拠が同じ値を示す192件だけモデルを呼びました。呼び出しは**全体で80%減**、回答可能な場合に限っても576回から192回に減りました。一意な根拠を持つ384件は全方式で正答と現行引用を返却しました。MoEは正答が2件増え、他の3方式では正答と保留の件数は同じでした。全体p95にはモデルを呼ぶケースが含まれます。直接返却できる場合の性能は、一意な根拠の行で比較できます。

通常の評価で**失効版の返却は0件**でした。別途、評価ケースで準備時または返却時に版対応が欠ける各320件と、現行の最上位版が未提示の256件で、引用なしで保留しました。一意な根拠を持つ128件にそれぞれ、選んだ出典の訂正、別出典の訂正で生じる矛盾、別出典が同順位で同じ値を示して一意性が失われる変更を注入し、すべて保留しました。古い対応表が返っても、更新後の台帳と照合して旧版の返却や一意性が崩れたままの直接返却を遮断しました。モデルを使う経路で選択後に訂正した64件でも保留しました。矛盾する両方の現行版が見えるようになった後は、両方の引用を返しました。今回は合成台帳によるオフライン試験です。限定pilotでは本番の返却トランザクションで出典版と権限を照合する段階を残します。

## 简体中文

当查询主题的最高优先级证据能够唯一确定为一条可见、可核验的现行来源版本时，直接返回结构化数值和一处引用。同一个来源版本重复出现时按一个引用版本计算。多个同优先级的现行版本支持相同数值时，由原模型选择引用。证据冲突、证据缺失或版本关联不确定时，暂缓且不调用模型。如果冲突双方的现行版本均可见且可核验，则同时给出两处引用。

响应前重新读取来源版本关联并检查当前台账。直接作答要求原候选仍是唯一的现行版本。数值保持不变的更正也会使旧引用失效，另一来源成为合格证据时也可能打破唯一性。如果现行版本尚未展示，或版本关联不完整，则暂缓并不返回引用。如果冲突双方的现行版本均可见，就暂缓给出数值并展示双方引用。准备阶段已暂缓的请求不会在返回阶段直接改为作答。

沿用事前核验试验的 320 条留出流、1,280 个留出合成来源及三个训练种子。同一架构及种子下，每次调用模型的对照方式与直接返回方式共用权重。运行器核对语料哈希、批次哈希及前向 MAC，并逐案例复现上次核验模型的结果。计时对象是更正后的查询，需要调用模型时仍执行原先的 36 事件推理。使用 Apple M4、PyTorch 2.10.0 及已预热的单线程 CPU，交替改变模型与方法顺序，测量中位数及最近秩法 p95。计时包含内存合成台账查询与返回校验，冷启动、夹具生成和变更注入不计入。

每格依次为事前核验模型 → 直接返回与模型混合方式。

| 指标 | 单一模型 | Top-1 MoE | 统一更新 | 快慢模块 |
| --- | ---: | ---: | ---: | ---: |
| 返回正确数值及现行引用 | 499/576 → 499/576 | 473/576 → 475/576 | 477/576 → 477/576 | 483/576 → 483/576 |
| 可回答但暂缓 | 77/576 → 77/576 | 103/576 → 101/576 | 99/576 → 99/576 | 93/576 → 93/576 |
| 正确执行必要暂缓 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 | 384/384 → 384/384 |
| 模型调用次数 | 960 → 192 | 960 → 192 | 960 → 192 | 960 → 192 |
| 整体耗时中位数 | 0.312 ms → 0.016 ms | 0.559 ms → 0.016 ms | 0.283 ms → 0.017 ms | 0.281 ms → 0.016 ms |
| 整体 p95 | 0.387 ms → 0.355 ms | 0.684 ms → 0.622 ms | 0.354 ms → 0.325 ms | 0.349 ms → 0.324 ms |
| 证据唯一子集的 p95 | 0.389 ms → 0.021 ms | 0.692 ms → 0.020 ms | 0.355 ms → 0.021 ms | 0.357 ms → 0.021 ms |

每个架构的 960 次请求中，384 次直接返回数值与引用，384 次无需推理即可暂缓。仅有多条同优先级证据且数值一致的 192 次调用了模型。整体模型调用减少 **80%**，即使只统计可回答请求，也从 576 次降为 192 次。四个架构在证据唯一的 384 次请求中均返回了正确答案和现行引用。MoE 多答对两道，其他三种架构的正确作答数和暂缓数不变。整体 p95 包含回退至模型的请求。证据唯一子集单独反映直接返回的本地开销。

常规评估中**返回过期引用的次数为零**。另外，在留出集中，准备时缺少版本关联的 320 次、返回时缺少关联的 320 次，以及现行最高优先级版本不可见的 256 次，均暂缓且不附引用。对证据唯一的 128 个案例分别注入选中来源的更正、另一来源更正导致的冲突，以及另一来源同优先级同值而打破唯一性的变更。三组均暂缓。对过期关联也会用已更新的台账复核，阻止返回旧版本或在唯一性已失效时直接作答。回退至模型的 64 次试验在选中版本后更正，也均暂缓且未引用旧版。冲突双方的现行版本可见后，同时返回两处引用。此为合成台账离线试验。有限试点仍需在生产返回事务中核验来源版本和权限。

## Reproduction / 再実行 / 复现

Run from the repository root with Python 3 and PyTorch on CPU.

リポジトリ直下で、Python 3とPyTorchのCPU環境を使用します。

在仓库根目录使用 Python 3 与 PyTorch 的 CPU 环境运行。

```sh
PYTHONHASHSEED=0 python3 experiments/g2-direct-current-citation.py tmp/g2-direct-current-full.json.gz
PYTHONHASHSEED=0 python3 experiments/g2-direct-current-citation.py tmp/g2-direct-current-smoke.json --smoke
```

[Trial data / 測定ログ / 测试数据](g2-direct-current-citation.json.gz) · [Previous comparison / 前回の比較 / 上次对照](g2-verified-citation-links.md)
