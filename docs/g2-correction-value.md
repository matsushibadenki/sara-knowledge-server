# Measuring correction work / 訂正作業の価値実証 / 更正作业的价值验证

2027-01-01 · [Decision criteria / 判定基準 / 判定标准](success-criteria.md#g2-operations) · [Bulk-ledger protocol / 一括台帳での試験 / 批量台账试验](g2-bulk-ledger-2026-12-16.md) · [Independent review / 独立評価のレビュー / 独立评估审核](g2-independent-review-supplement-2026-12-09.md)

## Measurement status / 測定状況 / 测量状态

| Measure / 指標 / 指标 | Snapshot / 現況 / 当前结果 |
| --- | --- |
| Independently eligible human approvals / 独立評価に算入できる人手承認 / 可计入独立评估的人工批准 | English 7/100 · 日本語 19/100 · 简体中文 0/100 |
| Automated correction and withdrawal correctness per arm / 自動試験の訂正・撤回の正確性（各方式） / 自动更正及撤回正确数（每组） | SARA 12/12 · per-entry RAG 12/12 · bulk RAG 12/12 |
| Eligible hands-on pairs vs bulk RAG / 一括RAGと比較できる実作業時間の対 / 可与批量 RAG 比较的有效人工计时配对 | 0 |
| Completed human order groups / 完了した人手試験の実施順グループ / 已完成人工试验的顺序组 | 0/6 |
| Hands-on reduction of at least 30% / 人手時間30%以上削減 / 人工时间至少减少30% | Pending / 判定保留 / 待判定 |

**English.** Rechecking the independent review submissions found 108 eligible candidates per language. The saved partial operator session has one correction with a passing result in each arm. The two RAG submissions were assistant-operated and the SARA submission contains excluded time. The withdrawal remains unfinished in that session. Keep its scores as rehearsal evidence. The six automated order groups report system wait and correctness. Record the 30% decision after all order groups have complete, correctly matched human timing against bulk RAG. Start fresh timing sessions for the remaining measurement and retain the assisted session as a separate record.

**日本語。** 独立評価の提出済みレビューを再集計し、各言語で適格な候補が108問あることを確認した。保存済みの途中セッションでは訂正の3方式がいずれも採点に合格した。RAGの2提出はAI操作で行い、SARAの提出にも計時除外区間が入っている。このセッションの撤回課題は未完了で、採点はリハーサルの記録に残す。自動試験の6通りは正確性と応答待ちの測定に使う。同等の正しさを満たす一括RAGとの人手計時が全実施順で揃った後、30%削減を判定する。残る計時は新規セッションで行い、支援付きの試行は別に保存する。

**简体中文。** 重新汇总已提交的独立审核，每种语言均有 108 道合格候选。保存的未完成会话中，更正任务的三种方案均通过评分。两份 RAG 提交由 AI 操作，SARA 提交中也有应排除的计时。该会话的撤回任务未完成，评分保留为演练记录。六种自动顺序用于测量准确性和响应等待。待所有顺序组完成同等正确性下与批量 RAG 的人工配对计时后，再判定是否达到 30%。后续计时使用新会话，并单独保留辅助操作记录。

## Reproduce the gate / 判定の再現 / 复现判定

[Isolated local launcher and terminal rehearsal / 隔離環境の起動と端末試験 / 隔离环境启动与终端演练](g2-operator-local.md)

```sh
python3 scripts/g2-review.py check docs/g2-independent-review-candidates-2026-12-05.json \
  --supplement docs/g2-independent-review-supplement-2026-12-09.json \
  --review-dir docs/g2-independent-review-submissions \
  docs/g2-independent-review-ja-correction.csv docs/g2-independent-review-ja-withdrawal.csv \
  docs/g2-independent-review-ja-conflict.csv

bun scripts/g2-operator-report.js --public-summary rates.json session.jsonl
```

**English.** Supply one canonical log per participant for each study and measurement mode. The report also reads timing exclusions from the log’s adjacent `.timing-exclusions.json`. The full report records working time including rework, wait, operations, missed and extra entries, costs and paired intervals. The public summary publishes aggregate correctness, order coverage and the primary comparison. It omits participant IDs, rates, individual times and exclusion notes. A primary time estimate is included once its paired interval is available. Release the independent packet with source locators when the approved export passes, alongside the method, aggregate measurements and representative failure cases. Observe the applicable distribution terms of any external material included.

**日本語。** 同一の試験・計測モードでは、参加者ごとに採用するログを1本渡す。隣接する `.timing-exclusions.json` も集計する。詳細レポートには手戻り込み実作業時間、応答待ち、操作数、見落とし・過剰抽出、費用、対応のある比較の信頼区間が入る。公開用集計には正確性、実施順の充足状況、主対照の判定を含める。参加者ID、単価、個人の計時、除外理由は省き、信頼区間を算出できた段階で主対照の時間削減率を載せる。承認済みセットの確定出力に成功したら、出典の該当位置、手順、集計、代表的な失敗例をまとめる。外部資料を含める場合は適用される再配布条件を守る。

**简体中文。** 同一试验及测量模式中，每位参与者仅提供一份采用的日志，并读取相邻的 `.timing-exclusions.json`。完整报告记录含返工的人工时间、等待、操作数、遗漏及误报、费用和配对区间。公开摘要列出汇总准确性、顺序覆盖和主对照结果，省去参与者 ID、费率、个人计时及排除备注。获得配对区间后公布主对照的节省比例。获批集合通过定稿检验后，一并整理出处位置、流程、汇总结果及典型失败案例。发布外部材料时遵守适用的再分发条件。

## The next product slice / 次の製品実装 / 下一步产品范围

**English.** After the G2 comparison, build one correction and impact view around a Source revision. Reuse Source revisions, stale Evidence and revalidation APIs, Source impact pages for Relations, Snapshots and Training Runs, and confirmed retrieval. Show the previous citation, what is affected, queued and review-required states, and an eligible replacement or an abstention. Keep historical pins separate from current answers and explain historical use when a pin was recorded. Test pagination against a known affected set, including missed and extra IDs, zero obsolete or unauthorized values and citations before reindexing, and visible progress through revalidation. Measure the screen against a fresh bulk-ledger comparison.

**日本語。** G2の比較後に、一つのSource版を起点に訂正と影響を確認できる画面を作る。Sourceの版履歴、失効Evidence・再検証API、Relation・Snapshot・Training Runの影響一覧、確定検索を再利用する。旧引用、影響先、再検証待ち・要レビュー、利用できる代替根拠または保留を表示する。現在の回答と履歴上の固定版を区別し、固定版の記録がある過去の利用を説明できるようにする。影響先の正解集合でページ送りと見落とし・過剰抽出を照合し、索引更新前の旧版・権限外の値や引用0件、再検証の進捗表示を確認する。画面の効果は一括台帳を主対照とした別の試験で測る。

**简体中文。** G2 对照完成后，围绕一个 Source 版本创建更正及影响视图。复用 Source 版本、失效 Evidence 和重新验证 API、Relation、Snapshot、Training Run 的影响分页及已确认检索。显示历史引用、受影响对象、待重新验证及需复审状态，以及可用的替代证据或暂缓。区分当前回答和历史固定版本，借助已记录的版本说明历史使用。用已知的影响集合核验分页、遗漏和误报，并验证索引更新前旧版或越权值及引用为零、复核进度可见。另行与批量台账对照测量界面效果。

## Pilot recovery / パイロットの復元 / 试点恢复

**English.** Plan a separate-host restore drill using the chosen provider, representative data volume and actual pilot roles. Record the recovered point and elapsed time to reopening approved reads. Validate version pins, object hashes and access before declaring recovery. Initial targets are RPO ≤ 24 hours and RTO ≤ 4 hours. Provider and separate-host measurements remain pending.

**日本語。** 選定したprovider、パイロット相当のデータ量と権限構成を使い、別ホストへの復元を計画する。復元できた時点と承認済みの読取を再開するまでの時間を記録し、版固定、オブジェクトのハッシュ、権限を確認してから復旧を判定する。初期目標はRPO 24時間以内、RTO 4時間以内。providerと別ホストでの実測は保留中。

**简体中文。** 规划在选定供应商的独立主机上开展恢复演练，使用代表性数据量和实际试点角色。记录可恢复时间点及重新开放获批读取的耗时，在判定恢复前核对版本绑定、对象哈希和权限。初始目标 RPO ≤ 24 小时、RTO ≤ 4 小时。服务商及独立主机实测仍待进行。

[Development restore verification / 開発環境での復元検証 / 开发环境恢复验证](coordinated-backup-restore-progress-2026-10-15.md)
