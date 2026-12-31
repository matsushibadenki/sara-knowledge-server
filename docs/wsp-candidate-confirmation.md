# Confirming candidate changes · 変更候補の独立確認 · 候选变更的独立确认

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文)

## English

The WSP preprint reports six of 16 searches retaining the original weights. In one confirmation, output truncation decreased while accuracy fell. Its matched comparisons and independent confirmation motivate checking correctness before adopting a smaller or faster candidate. [Exploring Weight-Space Programming, §§3.4, 8–9](https://arxiv.org/html/2611.09382v1#S8)

SARA applies this to the offline evidence-pruning experiment. A fixed search budget bounds discovery. Freeze the smallest candidate that passes discovery, try it once on distinct confirmation requests, and score the frozen candidate on held-out requests only if confirmation passes. A failed check retains the original pack and ends the run. Requests with the same intent and required evidence IDs are rejected as duplicates across phases, even if renamed or reordered. Every comparison records the input fingerprint and paired outcomes. The reported lookup count includes both arms and rejected trials.

| Synthetic trial | Candidate bytes | Outcome | Lookups |
| --- | ---: | --- | ---: |
| Coverage-based selection | 305 → 154 | Confirmation and final evaluation passed | 16 |
| Equal-size control | 305 → 154 | Two Simplified Chinese lookups regressed in confirmation | 12 |
| Smallest discovery candidate | 305 → 105 | Confirmation rejected the candidate and retained the original | 18 |
| Final transfer check | 305 → 154 | A rollback lookup failed on held-out data and the original was retained | 18 |

Run `bun experiments/evidence-pruning.js --staged` for the complete JSON. All 30 experiment tests passed. The test uses the same synthetic evidence pack with distinct requests per phase. The roadmap records a separate open-weight model study with an unchanged checkpoint, a matched random control, and guardrails for current citations.

## 日本語

論文では16回の探索のうち6回で元の重みを維持しました。確認試験で出力の打ち切りが減っても正答率が落ちた候補を棄却した例があります。SARAには、容量や処理量の改善を採用する前に、対比較で品質を確認する手順を取り入れました。 [論文 §3.4・§8–9](https://arxiv.org/html/2611.09382v1#S8)

オフラインの根拠縮小で、探索予算内に合格した最小候補を固定し、別の照会で一度だけ確認します。通過した候補をさらに独立した最終照会で検証します。いずれかで退行すれば元のパックを保持し、他候補への差し替えによる再探索も終了します。照会のラベルやIDの順を変えても、意図と要求する根拠IDが一致すれば分割間の重複として拒否します。入力の指紋と全照会の変更前後を記録し、不採用の試行も照会回数に含めます。

| 合成試験 | 候補サイズ | 結果 | 照会回数 |
| --- | ---: | --- | ---: |
| 必要な根拠を残す候補 | 305 → 154 B | 確認・最終評価とも通過 | 16 |
| 同じサイズの対照 | 305 → 154 B | 確認で簡体字中国語の根拠を要する2件が退行 | 12 |
| 探索で最小の候補 | 305 → 105 B | 確認で棄却し元のパックを保持 | 18 |
| 最終評価での退行 | 305 → 154 B | 未使用の復旧照会が失敗し元のパックを保持 | 18 |

`bun experiments/evidence-pruning.js --staged` で全件のJSONを再現できます。実験テストは30件通過しました。共通の合成根拠パックに対し、段階ごとに別の照会を使った試験です。公開重みモデルでの比較は、未編集・同規模のランダム編集・現行引用の確認を含む別研究としてROADMAPに記載しました。

## 简体中文

WSP 预印本报告，16 次探索中有 6 次保留了原始权重。一项确认试验中，输出截断减少，但正确率下降。SARA 采用了其中的配对检验与独立确认流程，以便在采用更小或更快的候选前核验正确性。 [论文 §3.4、§8–9](https://arxiv.org/html/2611.09382v1#S8)

在离线证据精简试验中，探索受固定预算限制。选定探索通过的最小候选后将其冻结，再用独立请求确认一次。确认通过才在留出请求上做最终评估。任一阶段出现退化时保留原证据包并结束该次运行。请求意图和证据 ID 集合相同视为重复，即使更改标签或顺序也会拒绝。记录输入指纹及所有配对结果，查询计数同时包含两组及被拒绝的试验。

| 合成试验 | 候选大小 | 结果 | 查询次数 |
| --- | ---: | --- | ---: |
| 保留所需证据的候选 | 305 → 154 B | 确认和最终评估通过 | 16 |
| 相同大小的对照 | 305 → 154 B | 确认中两项需要简体中文证据的查询退化 | 12 |
| 探索中体积最小的候选 | 305 → 105 B | 确认阶段拒绝，保留原证据包 | 18 |
| 最终评估退化 | 305 → 154 B | 留出的回滚查询失败，保留原证据包 | 18 |

运行 `bun experiments/evidence-pruning.js --staged` 可复现完整 JSON。30 项试验测试全部通过。试验使用同一个合成证据包，各阶段采用不同查询。对开放权重模型的比较另列入路线图，包含原始模型、同规模随机编辑对照和现行引用校验。
