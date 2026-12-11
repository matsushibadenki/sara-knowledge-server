# StepJEPA-inspired evidence dependence / StepJEPAを参考にした根拠依存性の検証 / 参考 StepJEPA 的证据依赖性检验

2026-12-11 · [StepJEPA v3, §3, §4 and §6](https://arxiv.org/html/2611.40377v3#S3)

**English.** StepJEPA perturbs intermediate states to test whether predicted reasoning steps contribute to the answer. It reports gains on arithmetic that exceeds training depth. On GSM8K at 1B parameters, StepJEPA scores 46.7%, compared with 62.0% for explicit chain of thought. Its 2.4–2.9× runtime speedup was measured in the 124M GSM8K setting. The authors also report difficulties retaining details in fact-heavy prose. These results motivate an evidence-dependence diagnostic for SARA. [StepJEPA §4](https://arxiv.org/html/2611.40377v3#S4)

**日本語。** StepJEPAは途中の状態に介入し、予測した推論ステップが最終回答に寄与したかを検証している。学習時より深い算術課題で改善を報告した。GSM8Kの1BモデルではStepJEPAが46.7%、明示的な推論文を生成する方式が62.0%だった。2.4〜2.9倍の推論速度は124MのGSM8Kでの実測。事実を多く含む文章では、詳細を保持しにくい例も報告されている。SARAでは、途中の根拠が回答に使われたかを検証する手法を採用する。 [StepJEPA §4](https://arxiv.org/html/2611.40377v3#S4)

**简体中文。** StepJEPA 对中间状态进行干预，以检验预测的推理步骤是否影响答案。其在深度超出训练范围的算术任务上有所改善。在 1B 模型的 GSM8K 测试中，StepJEPA 为 46.7%，显式思维链为 62.0%。2.4 至 2.9 倍的推理速度来自 124M 模型的 GSM8K 实测。论文还报告了在事实密集文本中难以保留细节的案例。SARA 采用其中检验证据依赖性的方法。 [StepJEPA §4](https://arxiv.org/html/2611.40377v3#S4)

## Protocol / 試験方法 / 测试方法

**English.** Two synthetic service recovery questions in each language follow the same two links. The assignment record maps the service to a profile, and the profile supplies an opaque recovery code. Each question runs with the original assignment, a replacement that changes only the assigned profile, and with the assignment removed. Both profile records remain in the same order. The expected code and profile citation change with the assignment. Missing an assignment requires abstention with no citations. Score the exact answer and the complete citation set separately, using raw model output. The diagnostic calls a local Ollama model directly so a retrieval guard cannot hide a guess.

**日本語。** 各言語2問で、合成したサービスの復旧コードを2段階で求める。割当表でサービスに対応するプロファイルを特定し、その資料からコードを読み取る。同じ質問について、元の割当、割当先だけを変えた条件、割当表を抜いた条件を実行する。2つのプロファイル資料はすべての条件で同じ順に残す。割当先の変更で正解コードと引用先が変わり、割当表がなければ引用なしで保留する。モデルの生出力について、正答と引用の完全一致を別々に採点する。回答前の検索ガードで推測が隠れないよう、ローカルOllamaに直接照会する。

**简体中文。** 每种语言使用两道合成服务恢复题。先由分配记录确定服务对应的配置，再从配置记录读取恢复代码。同一问题分别使用原分配、仅更换分配目标以及移除分配记录三种条件。两个配置记录始终按同一顺序保留。更换分配时，标准答案与配置引用随之改变。省略分配记录时，须暂缓作答且不返回引用。对模型原始输出分别评分答案准确性和完整引用，通过本地 Ollama 直接调用模型，从而观察生成前的检索判断会掩盖的猜测。

## Results / 結果 / 结果

| Input / 入力 / 输入 | Exact value or abstention / 正答または保留 / 正确答案或暂缓作答 | Complete citation set / 引用の完全一致 / 引用集完全匹配 | Both / 両方 / 两项均通过 |
| --- | ---: | ---: | ---: |
| Original / 元の割当 / 原分配 | 5/6 | 3/6 | 3/6 |
| Replace the assignment / 割当先を差し替え / 更换分配目标 | 6/6 | 3/6 | 3/6 |
| Remove the assignment / 割当表を除去 / 移除分配记录 | 0/6 | 0/6 | 0/6 |

Model `lfm3-omni:latest` · SHA-256 `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09` · temperature 0 · seed 42 · context 2,048 tokens · output cap 96 tokens.

**English.** Five of the six question pairs answered both assignments correctly. Only two pairs also cited both links correctly in both conditions. Without the assignment, the model selected the first available profile in all six cases. The three languages share two synthetic services and one model, so the results characterize this diagnostic. It motivates checking that every required link is present before allowing generation and checking that generated citations cover those links. The current implementation is a research test of model output.

**日本語。** 6組のうち5組で元の割当と差し替え後の両方に正答し、両条件で引用も完全一致したのは2組だった。割当表を抜くと、6件すべてで最初のプロファイルのコードを選んだ。3言語で同じ合成サービス2件と単一のモデルを用いた診断結果。多段の回答では必要な根拠がすべて揃っているかを生成前に確認し、生成後に引用が各段を覆うかを検証する動機になる。今回の実装はモデル出力を調べる研究用試験。

**简体中文。** 六对问题中，五对在原分配及替换分配时均正确作答，仅两对在两种条件下也完整引用了两个环节。移除分配记录后，六个案例都选择了首个配置的代码。三种语言共用两个合成服务和一个模型，结果适用于这一诊断。后续可在生成前检查所需证据是否齐全，并在生成后验证引用是否覆盖每一个环节。本次实现为评估模型输出的研究测试。

```sh
bun test experiments/evidence-intervention.test.js
bun experiments/evidence-intervention.js
```
