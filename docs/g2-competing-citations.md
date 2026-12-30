# Competing sources with limited revision cues · 競合する出典と限られた版情報 · 竞争来源与有限版本线索

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [Reproduction / 再実行 / 复现](#reproduction--再実行--复现)

## English

Each 36-event stream has three synthetic sources for the requested topic and one for another topic. Two sources can provide authoritative evidence, and a third serves as an informational reference. The five outcomes are a higher-priority source, equal-priority agreement, equal-priority conflict, withdrawal followed by a lower-priority source taking over, and withdrawal of both authoritative sources. Initial records, corrections, withdrawals, and cached hits are interleaved. The initial goal is given once. The model predicts the goal, decision, and citation slot at both checkpoints.

Model input contains topic, value, per-stream source alias, source priority, and any visible publication marker. Exact source IDs, revision numbers, and the current ledger are restricted to release verification. One of the two changes has a publication marker in half the streams. The other half have no marker. That half includes 32 pairs with identical tokens and visible slots, where the viable source has the same value in both revisions and the current revision occupies a different slot in each case. The authoritative verification accepts the candidate only when its exact revision is still current and at the highest eligible priority. In a conflict it withholds the value and returns both current citations when both pins are available. When no authoritative evidence is current it withholds without citations.

The four arms share 8,200 training streams, batch order, Adam settings, and a cap of 162,000 forward MACs per stream. Actual counts range from 158,080 to 159,572 (within 0.95%). Uniform and fast/slow match exactly in forward MACs, width, parameters, and update count. Their update intervals are 3/3 and 2/6 events, respectively. The final held-out set contains 320 streams from 1,280 synthetic source series disjoint from training, with longer gaps of 12 or 14 events between the first source's change and cached hit. The same 320 streams run for three training seeds. The credit for withholding with conflict or missing evidence belongs to the shared release policy. The raw decision score captures model behavior before that policy.

Communication is the logical float32 payload between core modules per stream. Linear-layer hooks cross-check the counted operations and boundary payload. Shared input and output, host memory traffic, and physical network traffic are outside the count. Request p95 uses the nearest rank over warm interleaved, one-thread CPU trials. It includes model execution and release checks for both checkpoints. Fixture construction and injected changes are outside the latency interval. The benchmark runs on an Apple M4 CPU with PyTorch 2.10.0 and an in-memory synthetic ledger.

| Metric | Single | Top-1 MoE | Uniform | Fast/slow |
| --- | ---: | ---: | ---: | ---: |
| Correct answer with a current citation | 291/576 | 285/576 | 299/576 | 299/576 |
| Model selected an eligible citation on answerable cases | 352/576 | 360/576 | 371/576 | 367/576 |
| Conflict holds with both current citations | 192/192 | 192/192 | 192/192 | 192/192 |
| All required holds correctly returned | 384/384 | 384/384 | 384/384 | 384/384 |
| Answerable cases withheld | 285/576 | 291/576 | 277/576 | 277/576 |
| Correct decision before release checks | 761/960 | 762/960 | 774/960 | 770/960 |
| Goal correct at both checkpoints | 960/960 | 917/960 | 960/960 | 960/960 |
| Request p95 | 0.542 ms | 1.050 ms | 0.462 ms | 0.525 ms |
| Core communication per stream | 0 B | 16,704 B | 4,320 B | 4,320 B |
| Forward MACs per stream | 158,080 | 159,572 | 158,716 | 158,716 |

Uniform and fast/slow tied on grounded answers at 299/576. Fast/slow returned 192/288 with a partial cue and 107/288 with no cue. On the 32 pairs per seed with identical visible inputs, its one model-selected slot was identical for both members. It answered 75/192, against a maximum of 96/192 for any deterministic single-slot nomination from those inputs. Missing revision information is a measurable constraint here. The uniform arm had lower pooled p95. All arms slowed in the seed-43 session, and the uniform (0.287–0.851 ms) and fast/slow (0.291–0.842 ms) per-seed ranges overlapped.

**Zero stale citations** were returned in the 3,840 normal trials or their 3,840 immediate-correction rechecks. The rechecks blocked all 1,174 answers that the models had been ready to return. In half the rechecks the correction kept the same value. Across answerable cases, 2,304 separately verified drafts were also withheld when their selected source changed, and 2,304 when a different source changed and introduced a conflict while the selected citation itself remained current. The separate-source test returned a hold without citing the unseen version.

The experiment tests a symbolic corpus and synthetic ledger. To reduce unnecessary abstention, the next comparison can give each arm the same verified source and revision links at candidate-selection time, then retain the final ledger check. Keep an ambiguous subset to measure when evidence must still be withheld.

## 日本語

36イベントの各ケースに、照会対象を扱う合成出典を3件と、別項目の出典を1件置きました。対象のうち2件は回答の根拠になり、残る1件は参考情報です。上位出典が有効、同順位で一致、同順位で矛盾、上位が撤回され下位を採用、根拠になり得る2件がともに撤回の5条件を用意しました。初版・訂正・撤回・古い索引ヒットを時間順に提示します。目標は最初のイベントで1回だけ渡し、訂正前後の両時点で目標・判断・引用位置を予測します。

モデルに見える情報は項目・値・ケース内の出典別名・優先順位と、提示された場合の公開マーカーです。完全な出典ID、版番号、現行台帳は返却時の検証に使います。半数のケースでは2件の変更のうち1件に公開マーカーを付け、残る半数には付けません。マーカーのないケースには、見える入力と候補位置が同じでも、同じ値を載せた現行版と旧版の位置が入れ替わる32組を含めました。返却時には、候補の厳密な版が現行であり、根拠になり得る出典の中で最上位であることを確認します。同順位で矛盾する場合は値を返さず、両方の現行版を照合できれば両方を引用します。現行の根拠がない場合は引用なしで保留します。

4方式で学習ケース8,200件、バッチ順、Adamの設定と、1ケース162,000前向きMACの上限をそろえました。実際の計数は158,080〜159,572で、最大差は0.95%以内です。均一更新と高速・低速では演算量、幅、パラメータ数、更新回数が同一で、更新間隔はそれぞれ3／3イベント、2／6イベントです。最終評価は学習と重複しない合成出典系列1,280件からなる320ケースで、最初の出典の変更と古い索引ヒットの間隔は未使用の12・14イベントです。3つの学習seedで同じ320ケースを評価しました。矛盾・根拠欠落時の保留は共通の返却規則によるため、モデル単独の判断精度も別に集計しました。

通信量は1ケースあたりの中核モジュール間の論理的なfloat32の転送量で、線形層の実行記録で計数を照合しました。共通の入出力、内部のメモリ転送、実ネットワークの通信は範囲外です。p95はウォームアップしたCPU 1スレッドで方式を交互に実行し、両時点の推論と返却照合までを最近順位法で計測しました。試験データ構築と訂正の注入は計測範囲外です。Apple M4・PyTorch 2.10.0と、インメモリの合成台帳を用いました。

| 指標 | 単一モデル | Top-1 MoE | 均一更新 | 高速・低速 |
| --- | ---: | ---: | ---: | ---: |
| 回答可能なケースで正答と現行引用を返却 | 291/576 | 285/576 | 299/576 | 299/576 |
| 回答可能なケースでモデルが適格な引用を選択 | 352/576 | 360/576 | 371/576 | 367/576 |
| 矛盾で保留し両方の現行版を引用 | 192/192 | 192/192 | 192/192 | 192/192 |
| 保留が必要なケースで正しく保留 | 384/384 | 384/384 | 384/384 | 384/384 |
| 回答可能だが保留 | 285/576 | 291/576 | 277/576 | 277/576 |
| 返却照合前の判断が正しい | 761/960 | 762/960 | 774/960 | 770/960 |
| 訂正前後で目標を維持 | 960/960 | 917/960 | 960/960 | 960/960 |
| 照会p95 | 0.542 ms | 1.050 ms | 0.462 ms | 0.525 ms |
| 中核モジュール間通信 | 0 B | 16,704 B | 4,320 B | 4,320 B |
| 1ケースの前向きMAC | 158,080 | 159,572 | 158,716 | 158,716 |

均一更新と高速・低速の引用付き正答は299/576で並びました。高速・低速は公開マーカーが一部にあると192/288、マーカーがないと107/288でした。同じ入力を持つ対では、各seedで両側に同じ引用位置を選びました。この部分の正答は75/192でした。同じ可視入力から1件だけを決定的に選ぶ方式では、現行版が入れ替わるため上限は96/192です。照会p95は全試行の集計で均一更新が短くなりました。seed 43の測定では全方式で遅延が伸び、seed別の範囲は均一更新0.287〜0.851 ms、高速・低速0.291〜0.842 msと重なりました。

通常の3,840試行と、応答直前に訂正して再確認した3,840試行で、**失効版の返却は0件**でした。訂正直前まで返却可能だった実モデルの回答1,174件もすべて遮断しました。追加訂正の半数では値を変えず版だけを更新しました。さらに回答可能なケースから作った照合済み候補は、候補自体の出典を訂正した2,304件と、候補の版は現行のまま別出典の訂正で競合が生まれた2,304件の両方で返却を止めました。別出典の訂正では、モデルに未提示の新版も引用しませんでした。

今回の対象は記号化した合成コーパスとインメモリの台帳です。不要な保留を減らすには、候補選択時に各方式へ同じ検証済みの出典・版の対応を渡し、最後に再照合する比較が次の課題です。版を確定できないケースも残し、正しい保留を引き続き測ります。

## 简体中文

每条 36 事件的流包含三个针对所问主题的合成来源，以及另一个主题的一个来源。所问主题有两个来源可作证据，第三个仅供参考。五种条件分别是高优先级来源有效、同优先级一致、同优先级冲突、高优先级来源撤回后由低优先级来源接替，以及两个可作证据的来源均撤回。流中包含初始记录、更正、撤回及过期索引命中。目标仅在首个事件提供，模型在更正前后的两个检查点预测目标、决策及引用槽位。

模型可见主题、数值、流内来源别名、优先级，以及出现时的发布标记。完整来源 ID、版本号和当前台账用于返回校验。一半样本在两项变更中仅有一项带发布标记，另一半完全无标记。无标记样本中包含 32 对可见输入和候选槽位均相同的案例，其中同一来源的新旧版本数值相同，但当前版本和旧版的位置对调。返回校验要求候选精确版本仍有效，且具有合格来源中的最高优先级。同优先级冲突时暂缓给出数值，在可核验两个现行版本时同时返回其引用。缺少现行权威证据时暂缓作答，不返回引用。

四种方式采用相同的 8,200 条训练流、批次顺序、Adam 设置及每条流 162,000 前向 MAC 的计算上限。实际用量在 158,080 至 159,572 之间，相差不超过 0.95%。统一更新与快慢模块的前向 MAC、架构宽度、参数量与更新次数相同，更新间隔分别为 3／3 和 2／6 个事件。留出集包含 320 条流，来自与训练不交叉的 1,280 个合成来源系列。首个来源的变更与过期索引命中间隔采用留出的 12 或 14 个事件。使用三个训练种子评估相同的 320 条流。冲突和证据缺失时的暂缓由共同返回规则确保，因此另行统计模型应用该规则之前的决策。

通信指每条流在核心模块之间传递的逻辑 float32 字节数，并用线性层执行记录核对。统计范围不含共同输入输出、主机内存传输和真实网络流量。p95 采用最近秩法，在已预热的单线程 CPU 上交替运行各方案，测量两个检查点的模型执行与返回校验。数据构建与注入变更的用时不计入。环境为 Apple M4、PyTorch 2.10.0 和内存合成台账。

| 指标 | 单一模型 | Top-1 MoE | 统一更新 | 快慢模块 |
| --- | ---: | ---: | ---: | ---: |
| 可回答时返回正确答案及现行引用 | 291/576 | 285/576 | 299/576 | 299/576 |
| 可回答时模型选中合格引用 | 352/576 | 360/576 | 371/576 | 367/576 |
| 冲突时暂缓并引用两个现行版本 | 192/192 | 192/192 | 192/192 | 192/192 |
| 所有应暂缓案例均正确处理 | 384/384 | 384/384 | 384/384 | 384/384 |
| 可回答但暂缓 | 285/576 | 291/576 | 277/576 | 277/576 |
| 返回校验前决策正确 | 761/960 | 762/960 | 774/960 | 770/960 |
| 两个检查点均保持目标 | 960/960 | 917/960 | 960/960 | 960/960 |
| 请求 p95 | 0.542 ms | 1.050 ms | 0.462 ms | 0.525 ms |
| 每条流核心模块通信量 | 0 B | 16,704 B | 4,320 B | 4,320 B |
| 每条流前向 MAC | 158,080 | 159,572 | 158,716 | 158,716 |

统一更新和快慢模块带现行引用的正确作答均为 299/576。快慢模块在有部分发布标记的情况下为 192/288，无标记时为 107/288。在每个种子的 32 对可见输入相同的案例中，模型为每对的两个成员选中同一个位置。这个子集的正确作答为 75/192。若仅凭相同的可见输入确定性地选择单一位置，现行版本位置对调使得上限为 96/192。合并试验后统一更新的 p95 更短。种子 43 测量时所有方式都更慢，两者的分种子范围重叠，统一更新为 0.287 至 0.851 ms，快慢模块为 0.291 至 0.842 ms。

在 3,840 次常规试验以及 3,840 次响应前追加更正并复核的试验中，**返回过期引用的次数均为零**。追加更正拦截了全部 1,174 条此前可以返回的真实模型答案。全部追加更正中有一半保持数值不变。此外，对可回答案例构造的已核验候选做额外测试，候选自身来源被更正的 2,304 次均停止返回，候选仍有效但另一来源更正后引入冲突的 2,304 次也均停止返回。另一来源的新版尚未展示给模型，因此暂缓时也未引用该新版。

这次试验使用符号化合成语料和内存台账。下一步可在选择候选时向所有方式提供相同的已核验来源及版本关联，再执行最终台账校验，以减少不必要的暂缓。同时保留无法确定版本的子集，继续测量恰当暂缓。

## Reproduction / 再実行 / 复现

Run from the repository root with Python 3 and PyTorch on CPU.

リポジトリ直下で、Python 3とPyTorchのCPU環境を使用します。

在仓库根目录使用 Python 3 与 PyTorch 的 CPU 环境运行。

```sh
PYTHONHASHSEED=0 python3 experiments/g2-competing-citations.py tmp/g2-competing-full.json.gz
PYTHONHASHSEED=0 python3 experiments/g2-competing-citations.py tmp/g2-competing-smoke.json --smoke
```

[Trial data / 測定ログ / 测试数据](g2-competing-citations.json.gz) · [Previous comparison / 前回の比較 / 上次对照](g2-module-citation-binding.md)
