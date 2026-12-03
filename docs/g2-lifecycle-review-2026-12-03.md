# G2 lifecycle review / G2ライフサイクルの人手レビュー / G2 生命周期人工复核

2026-12-03 · [Review packet / レビュー候補 / 复核候选](g2-manual-review-extended-2026-12-03.json)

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
python3 scripts/g2-review.py queue "$packet" > review.csv
python3 scripts/g2-review.py check "$packet" review.csv
```

Edit only `reviewer`, `reviewed_on` (YYYY-MM-DD), `decision` and `rationale`. Use `approve`, `revise` or `reject`. Verify the reference edition, date, role, evidence and answer. For a conflict, confirm that the expected sources cover both sides and the answer abstains. A proposal that changes the question or its gold evidence should receive a new review from a newly exported row. The check command rejects duplicate, modified or stale rows and reports decisions by split, language and scenario. It records reviewer declarations.

編集は `reviewer`、`reviewed_on`（YYYY-MM-DD）、`decision`、`rationale` の4列に限定する。判定は `approve`、`revise`、`reject`。資料の版、適用日、権限、根拠、期待回答を確認する。矛盾では両側の出典と回答保留を確認する。設問や正解根拠を変更した場合は、再出力した行で再レビューする。検証コマンドは重複・改変・旧版の行を拒否し、split・言語・シナリオ別に申告された判定を集計する。

仅编辑 `reviewer`、`reviewed_on`（YYYY-MM-DD）、`decision`、`rationale` 四列。决定采用 `approve`、`revise` 或 `reject`。核对文档版本、生效日期、角色、证据和答案。发生冲突时需确认列出双方来源并保留回答。修改题目或标准证据后，使用重新导出的行复核。校验命令拒绝重复、已改动或过期行，并按划分、语言和场景汇总复核人的声明。

[PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [PostgreSQL 17 pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

## Freeze / 確定 / 冻结

```sh
python3 scripts/g2-review.py freeze "$packet" review.csv > approved.json
```

Freeze exports only declared approvals with reviewer metadata and the case fingerprint. It requires at least 100 approvals and all five lifecycle scenarios in each language. The review split is retained for the separate G2 independence check.

確定処理は、承認行だけを確認者情報・設問ハッシュとともに出力する。各言語100件以上の承認と、訂正・撤回・矛盾・適用日・権限の各シナリオの承認が必要。G2の独立性確認に使えるようsplitも保持する。

冻结仅导出已声明批准的记录，并保留复核人信息与题目指纹。每种语言至少需要 100 项批准，并覆盖全部五种生命周期场景。保留划分信息，用于单独检查 G2 的独立性。
