# Evidence rehearsal / 根拠をたどる課題の復習 / 证据追溯任务复习

2026-12-14 · [Behrouz et al., Language Models Need Sleep, v2, §3.4](https://arxiv.org/html/2606.03979v2#S3.SS4) · [Original diagnostic / 元の診断 / 原始诊断](stepjepa-evidence-intervention-2026-12-11.md)

## Method / 方法 / 方法

**English.** Section 3.4 mixes high-importance and random synthetic examples and evaluates downstream improvement. We adapted that selection rule for a local prompt experiment. In each language, run six synthetic cases without examples. Shuffle by SHA-256 of the seed and case ID. Both two-example arms share the first draw in the last slot. The other slot uses the next draw or the remaining case with the most errors, breaking ties in shuffle order. A wrong value and a wrong citation set each count once. Only the fixture solution is shown. Model errors inform selection and never become evidence. This experiment skips gradients, parameter expansion, distillation and reinforcement learning.

**日本語。** 論文の第3.4節から、重要度の高い合成例と無作為な例を組み合わせ、別の課題で改善を確かめる手順を取り入れた。各言語6件を例なしで解き、seedと設問IDのSHA-256順で抽選する。例を2件見せる両方式で、最初に引いた例を後ろに置く。前には、次に引いた例か、残りで最も誤りの多い例を置く。値の誤りと引用集合の不一致を各1点とし、同点なら抽選順を使う。例に載せるのは合成時に定義した正解だけで、モデルの誤答は選定にしか使わない。勾配計算、モデル拡張、蒸留、強化学習は行わない。

**简体中文。** 借鉴论文第 3.4 节，将高重要性合成样例与随机样例结合，在另一组任务上检验效果。每种语言先完成六道无示例题，再按种子和题目 ID 的 SHA-256 值排序抽样。两种双示例方案都把首个样例放在最后。前面的样例分别取下一项或余下错误最多的一项。答案错误和引用集合不匹配各计一分，同分按抽样顺序选取。示例只展示合成时定义的标准答案，模型错误只用于选样。本实验未进行梯度计算、模型扩展、蒸馏或强化学习。

**English.** Freeze the examples before scoring four new services in three languages with disjoint names, codes, profiles and record IDs. Test the original assignment, a changed assignment, a missing assignment and a missing target profile. Only the evaluation set includes the last condition. The correct response to either gap is ABSTAIN with no citations. Rotate arm order per question. Require strictly more joint successes than each control with no loss on either metric for any paired question. This is a small synthetic study with shared templates and one seed. It contributes no G2 human approvals.

**日本語。** 例を固定してから、新しい4サービスを三言語で検証する。サービス名、コード、プロファイル、資料IDは選定用と分離した。元の割当、割当の変更、割当表の欠落、対応するプロファイルの欠落を試す。最後の条件は評価時に初めて出す。どちらの欠落でも引用なしの保留を正解とした。設問ごとに実行順を交替し、両対照より正答・引用の同時一致が多く、各設問でどちらの指標にも退行がないことを合格条件とする。同じ書式と単一seedを使う小規模な合成試験で、G2の人手承認には算入しない。

**简体中文。** 固定示例后，用三种语言评估四个新服务，服务名、代码、配置及记录 ID 均与选样集分离。测试原分配、替换分配、缺少分配表和缺少目标配置。最后一种情况只出现在评估集。任一环节缺失时都应暂缓作答且不引用资料。逐题轮换执行顺序。通过条件是答案及引用同时正确的数量超过两个对照组，并且每道题的两项指标均无退步。小规模合成实验共享模板且仅使用一个种子，不计入 G2 人工批准数。

## Results / 結果 / 结果

[Recorded outputs and prompt hashes / 出力・入力ハッシュ / 输出及输入哈希](sleep-evidence-rehearsal-2026-12-14.json.gz) · `lfm3-omni:latest` · SHA-256 `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09` · temperature 0 · seed 42 · context 2,048 · output ≤ 96 tokens

| Examples / 例 / 示例 | Value or hold / 値・保留 / 答案或暂缓 | Exact citations / 引用一致 / 引用匹配 | Both / 両方 / 两项 | Both EN · JA · ZH (each / 各 / 各自 16) | Both with missing link / 欠落時の両方 / 缺失时两项 | Input / output tokens · 入出力 · 输入及输出 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| None / なし / 无 | 21/48 | 14/48 | 14/48 | 6 · 8 · 0 | 0/24 | 6,408 / 1,295 |
| Random / 無作為 / 随机 | 4/48 | 1/48 | 1/48 | 1 · 0 · 0 | 0/24 | 15,016 / 952 |
| Error + random / 失敗優先＋無作為 / 错误优先加随机 | 9/48 | 8/48 | 8/48 | 0 · 8 · 0 | 8/24 | 13,864 / 789 |

**English.** Reject automatic insertion. All eight joint successes in the mixed arm were Japanese holds. It lost all eight Japanese successes on complete chains. In the random and mixed arms, 32/48 outputs each contained a code from a demonstration. An example record ID appeared in 41/48 and 32/48 respectively. We added these overlap checks after inspecting the outputs. The original paired criterion already failed. The mixed strategy also needs 18 discovery calls (2,412 input and 446 output tokens) beyond the table. Across the study we made 162 local calls. The result concerns this prompt format and model. It does not evaluate the paper’s weight updates.

**日本語。** 例の自動挿入は見送る。失敗優先で両方一致した8件はすべて日本語の保留で、根拠が揃った日本語の8件は全件が同時一致から外れた。無作為・失敗優先とも48件中32件で例のコードが回答に混入した。例の資料IDを引用したのは順に41件と32件。混入検査は出力を見て追加した。元の対比較基準だけでも不合格だった。失敗優先の例選定には表のほかに18回の呼び出し（入力2,412・出力446トークン）を使い、実験全体ではローカルで162回呼び出した。結果はこのモデルと提示形式についてのもので、論文の重み更新の効果は評価していない。

**简体中文。** 暂不自动插入示例。错误优先组两项都正确的八题均为日语暂缓作答，原本证据齐全且两项均正确的八道日语题全部退步。随机组和错误优先组各有 32/48 次回答包含示例代码，引用示例记录 ID 的分别有 41 次和 32 次。检查输出后增加了混入检测，原来的成对比较条件也未通过。错误优先组另需 18 次选样调用（输入 2,412、输出 446 token）。整个实验共调用本地模型 162 次。结果适用于当前模型和提示格式，未检验论文中更新权重的效果。

## Secondary replay / 追加の再生試験 / 补充回放实验

**English.** A fixture-specific check follows a unique service assignment to a unique matching profile. The existing `runAnswerFlow` abstains without dispatch when either link is missing. Otherwise we replay the recorded output. With no examples this held correctly on 24/24 gaps and retained 14/24 joint successes on complete paths, yielding 38/48 overall. Only 24 calls would be needed. Ten complete paths still failed. Guarded random and mixed replay scored 25/48 and 24/48. This is an offline estimate. No production retrieval, permissions, model weights, schema or migration changed.

**日本語。** 合成データの構造に合わせ、対象サービスから割当先と対応資料を一意にたどれるかを確認した。欠落時は既存の `runAnswerFlow` で生成せず保留し、揃った場合は記録した出力を再利用した。例なしでは欠落24/24件を正しく保留し、根拠が揃った場合の同時一致14/24件を維持して、合計38/48件。必要な呼び出しは24回と推定される。根拠が揃っても10件が不一致だった。同じ確認を付けた無作為・失敗優先は25/48件と24/48件。オフラインでの推定であり、本番の検索、権限、モデル重み、DBスキーマ、マイグレーションは変更していない。

**简体中文。** 按合成数据的结构检查服务能否唯一关联到分配记录及对应配置。缺失时由现有的 `runAnswerFlow` 直接暂缓生成，齐全时回放已记录的输出。无示例组正确暂缓 24/24 题，证据完整的题目保持 14/24 两项正确，总计 38/48。预计只需调用模型 24 次。证据完整时仍有十题未通过。随机组和错误优先组加上相同检查后分别为 25/48 和 24/48。这是离线估算，未改变生产检索、权限、模型权重、数据库结构或迁移。

## Reproduce / 再現手順 / 复现步骤

```sh
# Offline / 保存した出力で再検証 / 离线复核
bun test experiments/evidence-intervention.test.js experiments/evidence-rehearsal.test.js
# Local Ollama / ローカルモデルで再測定 / 用本地模型重新测试
bun experiments/evidence-rehearsal.js > rehearsal.json
```
