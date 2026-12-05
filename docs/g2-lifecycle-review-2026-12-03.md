# G2 lifecycle review / G2ライフサイクルの人手レビュー / G2 生命周期人工复核

2026-12-03 · [30-row review sheet / 30問レビュー票 / 30题复核表](g2-lifecycle-review-queue-2026-12-03.csv) · [Review packet / レビュー候補 / 复核候选](g2-manual-review-extended-2026-12-03.json)

| Scenario / シナリオ / 场景 | en | ja | zh-CN |
| --- | ---: | ---: | ---: |
| Option lookup / オプション照会 / 选项查询 | 100 | 100 | 100 |
| Correction / 訂正 / 更正 | 2 | 2 | 2 |
| Withdrawal / 撤回 / 撤回 | 2 | 2 | 2 |
| Conflict / 矛盾 / 冲突 | 2 | 2 | 2 |
| Effective date / 適用日 / 生效日期 | 2 | 2 | 2 |
| Permission / 権限 / 权限 | 2 | 2 | 2 |
| Total / 合計 / 合计 | 110 | 110 | 110 |

**English.** The additional 30 rows cover 10 use cases based on official manuals. Corrections, withdrawals, permissions and conflicts are hypothetical deployment policies. The upstream product manuals establish the command and version facts. Each row fixes an effective day, caller role, expected answer or abstention/denial, and expected and forbidden sources. The new rows reuse the pilot's source families and carry the separate `pilot-derived-challenge` split. They are review candidates with zero human approvals.

**日本語。** 公式マニュアルに基づく10のユースケースを3言語で追加した。訂正・撤回・権限・矛盾は仮想の運用ポリシーで、コマンドや版の事実は公式資料で確認する。設問には適用日、呼び出し元の権限、回答・保留・拒否の期待結果、提示すべき出典と除外すべき出典を記録した。追加分は予備比較と出典系列を共有するため `pilot-derived-challenge` として区分した。人手承認は0件。

**简体中文。** 新增 30 条题目，来自 10 个基于官方手册的场景。更正、撤回、权限和冲突属于假设的部署策略，命令及版本事实来自官方文档。每题记录生效日期、调用角色、预期回答或保留/拒绝，以及应返回和应排除的来源。新增题复用试验的来源系列，归入 `pilot-derived-challenge`。目前人工批准为零。

## Review workflow / レビュー手順 / 复核流程

```sh
packet=docs/g2-manual-review-extended-2026-12-03.json
python3 scripts/g2-review.py lifecycle-queue "$packet" > review.csv
python3 scripts/g2-review.py check "$packet" review.csv
```

Open the 30-row CSV and compare `expected`, `evidence_to_show` and `evidence_to_exclude` side by side. Each evidence cell has a source URL and section or option locator. Empty cells indicate no sources of that kind. Edit only `reviewer`, `reviewed_on` (YYYY-MM-DD), `decision`, `rationale` and `active_seconds`. Record the total active time spent checking that row, in whole seconds, excluding interruptions. Every completed lifecycle review requires this value, including requests for revision. Use `approve`, `revise` or `reject`. Verify the reference edition, date, role, evidence and answer. For a conflict, confirm that the expected sources cover both sides and the answer abstains. A proposal that changes the question or its gold evidence should receive a new review from a newly exported row. The check command rejects duplicate, modified or stale rows and reports decisions by split, language and scenario. It records reviewer declarations.

30問のCSVを開き、`expected`（期待結果）、`evidence_to_show`（提示する出典）、`evidence_to_exclude`（除外する出典）を横並びで確認する。出典セルにはURLと章・オプションの位置を記載し、該当する出典がなければ空欄にする。入力欄は `reviewer`、`reviewed_on`（YYYY-MM-DD）、`decision`、`rationale`、`active_seconds`。差し戻しも含め、行の確認に実際に費やした時間を、離席や待機を除いた整数秒で記録する。判定は `approve`、`revise`、`reject`。資料の版、適用日、権限、根拠、期待回答を確認する。矛盾では両側の出典と回答保留を確認する。設問や正解根拠を変更した場合は、再出力した行で再レビューする。検証コマンドは重複・改変・旧版の行を拒否し、split・言語・シナリオ別に申告された判定を集計する。

打开 30 题 CSV，并排核对 `expected`（预期结果）、`evidence_to_show`（应展示的来源）、`evidence_to_exclude`（应排除的来源）。来源单元格包含 URL 和章节或选项位置，没有相应来源则留空。仅编辑 `reviewer`、`reviewed_on`（YYYY-MM-DD）、`decision`、`rationale`、`active_seconds`。所有已完成的复核，包括退回修改，都须记录实际核查的整数秒数，并扣除等待和中断。决定采用 `approve`、`revise` 或 `reject`。核对文档版本、生效日期、角色、证据和答案。发生冲突时需确认列出双方来源并保留回答。修改题目或标准证据后，使用重新导出的行复核。校验命令拒绝重复、已改动或过期行，并按划分、语言和场景汇总复核人的声明。

[PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [PostgreSQL 17 pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

## G2 evidence / G2判定への利用 / G2 判定依据

The checker counts completed and timed reviews and reports the total and median active seconds by split, language, scenario and decision. These times cover annotation review. Correction and evidence-investigation work must be timed separately for the G2 operational target. The 30 rows reuse pilot sources and remain a separate split.

検証では完了件数・計時件数と、split・言語・シナリオ・判定別の実作業秒数の合計・中央値を集計する。ここで測るのは設問と出典のレビュー時間。G2の運用目標に使う訂正・根拠調査の人手時間は別途計測する。30問は予備比較の出典を再利用しているため別splitのまま扱う。

校验汇总已完成与已计时题数，并按划分、语言、场景和决定统计实际工作秒数的总计与中位数。这些计时对应标注复核。G2 运维目标要求另行计量人工更正及证据调查时间。30 题复用了试验来源，继续分开统计。

## Freeze / 確定 / 冻结

```sh
python3 scripts/g2-review.py freeze "$packet" review.csv > approved.json
```

Freeze exports only declared approvals with reviewer metadata and the case fingerprint. It requires at least 100 approvals and all five lifecycle scenarios in each language. The review split is retained for the separate G2 independence check.

確定処理は、承認行だけを確認者情報・設問ハッシュとともに出力する。各言語100件以上の承認と、訂正・撤回・矛盾・適用日・権限の各シナリオの承認が必要。G2の独立性確認に使えるようsplitも保持する。

冻结仅导出已声明批准的记录，并保留复核人信息与题目指纹。每种语言至少需要 100 项批准，并覆盖全部五种生命周期场景。保留划分信息，用于单独检查 G2 的独立性。

## Split submissions and resume / 分割提出と再開 / 分批提交与续审

```sh
packet=docs/g2-manual-review-extended-2026-12-03.json
python3 scripts/g2-review.py check "$packet" reviewer-a.csv reviewer-b.csv
python3 scripts/g2-review.py lifecycle-pending "$packet" reviewer-a.csv reviewer-b.csv > remaining.csv
```

Submit separate CSV files without merging them manually. Blank rows can overlap. A second completed decision for the same case is rejected so the existing decision and its time are counted once. `lifecycle-pending` exports the remaining lifecycle questions, and `pending` covers the entire packet. `freeze` also accepts multiple CSV files. Keep the completed approvals and revision requests in the original submissions.

担当者や作業日ごとのCSVをそのまま提出できる。空欄の行は複数の票に含められる。同じ設問への完了済み判定が複数ある場合は拒否し、判定と作業時間の二重計上を防ぐ。`lifecycle-pending` はライフサイクルの未判定問だけ、`pending` は全候補の未判定問を出力する。`freeze` にも複数のCSVを渡せる。承認や差し戻しの記録は元の提出票に残す。

可直接提交按复核人或日期拆分的 CSV。空白行可以重叠；同题存在多条已完成决定时将拒绝，以避免重复计算决定和工时。`lifecycle-pending` 导出尚未决定的生命周期题，`pending` 覆盖全部候选题，`freeze` 也接受多个 CSV。批准与退回记录保留在原提交表中。

## Coverage / レビューの充足状況 / 复核覆盖

`check` also reports candidate, reviewed and approved counts for each split, language and scenario, including groups with no decisions. `approval_shortfall_to_100_by_language` is the numerical gap across submitted splits. Apply the G2 independence and scenario requirements separately.

`check` は未判定の分類も含め、split・言語・シナリオ別に候補数・判定済み数・承認数を返す。`approval_shortfall_to_100_by_language` は全splitの承認数から求めた言語別の不足件数。G2の独立性とシナリオ要件は別途確認する。

`check` 也按划分、语言和场景统计候选、已复核与已批准数量，并包含零决定的组。`approval_shortfall_to_100_by_language` 是各语言在全部划分中的数量差额。G2 的独立性及场景要求仍需分别核对。

`source_family_coverage` reports how many distinct source families are represented by approvals per split. Multiple language variants of one item still contribute only one source family.

`source_family_coverage` はsplitごとに、承認のある出典系列数を表示する。同一項目を複数言語で承認した場合も、出典系列は1件として数える。

`source_family_coverage` 按划分统计已有批准的不同来源系列。同一题的不同语言版本获批时，仍只计为一个来源系列。

`lifecycle_approval_gaps` lists the scenarios still lacking an approval in each split and language. An approval in the pilot-derived split contributes to that split's coverage.

`lifecycle_approval_gaps` は、承認が揃っていないシナリオをsplit・言語別に表示する。予備比較由来の承認はそのsplitの充足状況に反映する。

`lifecycle_approval_gaps` 按划分与语言列出仍缺批准的场景。试验来源的批准计入对应划分。

## Independent G2 export / 独立したG2評価セットの確定 / 独立 G2 评估集定稿

**English.** Use `freeze-heldout` for the G2 decision. Label independent candidates `held-out` before generating their review sheets, and declare `development_source_families` as a nonempty list of the development and pilot source-family keys in the packet's `sources` catalog. The command checks all held-out candidates for overlap with the declared inventory and other splits, by source family, exact URL without fragment, and available SHA-256. Expected and excluded references are checked. It requires 100 human approvals per language and all five lifecycle scenarios per language, then exports only approved held-out cases and their catalog entries. This check relies on a complete source-family inventory. Manually confirm near-duplicates and time separation. The current 330-candidate packet contains two recorded approvals and zero held-out candidates, so it cannot yet be exported for G2.

**日本語。** G2判定用は `freeze-heldout` を使う。レビュー票を生成する前に独立候補へ `held-out` を設定し、開発・予備比較で使った出典系列キーを `sources` の項目として登録して、空でない `development_source_families` に列挙する。候補全体について、宣言した出典群および他のsplitとの重複を、系列キー・フラグメントを除いた完全一致URL・利用可能なSHA-256で確認する。提示・除外の両方の出典を照合する。各言語100件以上の人手承認と5種類すべてのライフサイクル承認がそろえば、承認済みの独立候補と参照する出典項目だけを出力する。出典一覧の完全性が前提で、近重複と時期の分離は人手で確認する。現行の330候補には承認記録が2件あり、独立候補は0件のため、G2判定用には未確定。

**简体中文。** G2 判定使用 `freeze-heldout`。生成审核表前，将独立候选标为 `held-out`，并在 `development_source_families` 非空列表中声明开发及试验所用来源系列在 `sources` 目录中的键。按来源系列、去除片段后的完整 URL 和可用的 SHA-256 检查所有候选与已声明来源及其他分组是否重叠，同时检查应展示和应排除的引用。每种语言须有至少 100 条人工批准并覆盖全部五种生命周期场景，之后仅导出已批准的独立案例及其来源目录项。检查依赖完整的来源清单，近重复和时间隔离仍需人工确认。当前 330 个候选已有 2 条批准记录，独立候选为 0，尚无法为 G2 定稿。

```sh
python3 scripts/g2-review.py check packet.json review.csv
python3 scripts/g2-review.py freeze-heldout packet.json review.csv > approved-heldout.json
PYTHONDONTWRITEBYTECODE=1 python3 scripts/test_g2_review.py
```
