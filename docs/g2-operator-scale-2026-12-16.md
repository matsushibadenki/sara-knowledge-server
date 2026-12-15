# Correction investigation at two scales / 訂正後の影響調査を2規模で比較 / 两种规模的更正影响调查

2026-12-16 · [Operator protocol / 人手試験の手順 / 人工试验流程](g2-operator-comparison-2026-12-12.md) · [G2 criteria / 成功基準 / 成功标准](success-criteria.md#g2-operations)

[Bulk-ledger follow-up / 台帳一括取得の追加試験 / 批量台账后续试验](g2-bulk-ledger-2026-12-16.md)

## English

The original two exercises had nine downstream entries each. This study adds a gateway timeout correction and a pump inspection withdrawal, each with 108 entries across Relations, Snapshots and Training Runs. The larger tasks each have 60 affected entries. The other 48 include Relations whose targets use the old Record but whose Evidence points elsewhere. Both arms use the same scenarios, roles, version history, search corpus, encoder and result cap. The automation applies the change, verifies that strict search excludes the old passage while the old index chunk still exists, obtains the replacement if applicable, and submits the historical citation and exact impact set.

The simplified RAG ledger reads each Record’s version list once per investigation command and still checks each requested version ID. This reduces total API calls across the two original tasks from 34 to 32 on the same local database. SARA follows every Source impact page with ten entries per kind, including the partial last page. The report breaks out each task and counts the old-chunk canary SQL read in both arms.

Four automated sessions ran on isolated PostgreSQL 16 with pgvector 0.8.7, Redis and Bun 1.4.4. Session order groups alternated 0, 1, 0, 1. Both arms completed 16/16 tasks correctly. Each made 24 post-change searches, including 16 before reindexing, and returned zero stale passages. The large scenarios required fewer API calls and less waiting through SARA’s Source impact API. Both interfaces took the same number of commands. The API counts and wait times compare these two workflows, including the per-entry reads in the unfiltered ledger. Each scenario repeats a small lineage pattern. An actual operator workload and a bulk ledger control would help distinguish investigation effort from the overhead of those reads.

G2 remains open. The 30% hands-on time criterion requires human measurements at equivalent correctness. The independent review gate still has 108 eligible candidates per language, with 0 English, 8 Japanese and 0 Simplified Chinese approvals.

## 日本語

従来の課題には、影響調査の対象となる下流データが各9件あった。ゲートウェイのタイムアウト訂正とポンプの点検間隔の撤回を追加し、Relation・Snapshot・Training Runを各課題で計108件にした。大規模側の影響先は各60件。影響外48件には、旧Recordを参照先に持つものの、Evidenceは別の資料を根拠とするRelationも含めた。両方式で課題、役割、版履歴、検索コーパス、Encoder、取得上限をそろえた。更新を適用し、旧索引が残った状態で旧版の除外を確認し、訂正の場合は新版を取得する。そのうえで過去の引用と影響先の全件を提出する。

単純RAGの台帳は、調査コマンド1回につき同じRecordの版一覧を一度だけ取得し、各参照の版IDを照合する。同じローカルDBで従来2課題のAPI呼び出しは合計34回から32回になった。SARAは種別ごとに10件ずつ、端数のページまで影響先を取得する。レポートを課題別に分け、旧索引が残っていることを確かめるSQLも両方式で計上した。

隔離したPostgreSQL 16、pgvector 0.8.7、Redis、Bun 1.4.4で自動試験を4回実施し、方式の実施順を交互にした。両方式で16/16件が正しく完了した。各方式の変更後の検索は24回で、そのうち16回が新版の索引登録前。旧版の返却は0件だった。大規模側ではSARAの影響追跡APIで呼び出し回数と応答待ちが減った。両方式で担当者が入力するコマンド数は同じだった。計測は台帳を項目ごとに読み出す費用を含む、この2つの操作経路の比較である。下流データにも少数の構造パターンを繰り返し使っている。実際の担当者による計時と、台帳を一括取得する対照を加えると、調査そのものの手間と読み出しの負荷を切り分けられる。

G2は未完了。同等の正確性で実作業時間を30%削減できるかは人手計測が必要。独立評価は各言語108問が対象で、英語0問、日本語8問、簡体字中国語0問が承認済み。

## 简体中文

原有的两个任务各含 9 个下游条目。本次增加网关超时更正和泵巡检间隔撤回，每个新任务包含共 108 条关系、快照及训练运行，其中 60 条受影响。其余 48 条包括目标指向旧记录、证据却来自其他资料的关系。两种方案使用相同的场景、角色、版本历史、检索语料、编码器和结果上限。自动试验应用变更，验证旧分块仍在时严格检索能排除旧版，适用时取得替换版本，并提交历史引用及完整影响集合。

简单 RAG 的台账在每次调查命令中只获取一次同一记录的版本列表，逐条核对引用的版本 ID。在同一台本地数据库上，原有两个任务合计 API 调用从 34 次降至 32 次。SARA 按类型每页 10 条查询全部影响条目，包括最后的不满页。报告按任务分别统计，两种方案均计入确认旧分块仍在的 SQL 读取。

使用隔离的 PostgreSQL 16、pgvector 0.8.7、Redis 和 Bun 1.4.4 进行四次自动试验，交替执行两种方案。两种方案均正确完成 16/16 个任务，各进行 24 次变更后检索，其中 16 次发生在新版建立索引前，旧版返回均为零。大型任务中，SARA 的影响追踪 API 减少了调用次数和等待时间。两种方案输入的命令数相同。数据反映这两种工作流，包含逐条读取台账的开销。每个场景重复使用少数血缘关系模式。实际人员计时及批量读取台账的对照，有助于区分调查工作量和读取开销。

G2 仍未完成。同等正确性下节省 30% 人工时间须通过实测判断。独立评估每种语言有 108 道合格候选题，已批准英语 0 道、日语 8 道、简体中文 0 道。

## Measurements / 実測 / 实测

Each cell lists SARA / simple RAG. 各セルはSARA／単純RAGの順。每格按 SARA／简单 RAG 排列。

| Task / 課題 / 任务 | Ledger / 台帳 / 台账 | Affected / 影響先 / 受影响 | Commands / 操作 / 命令 | API calls / API呼出 / API 调用 | Direct SQL reads / 直接SQL / 直接 SQL | Median command wait, ms / 応答待ち中央値 / 等待中位数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Relay correction / 中継設定の訂正 / 中继设置更正 | 9 | 5 | 7 / 7 | 12 / 18 | 1 / 3 | 57.6 / 64.1 |
| Sensor withdrawal / センサー設定の撤回 / 传感器设置撤回 | 9 | 5 | 5 / 5 | 7 / 14 | 1 / 2 | 22.1 / 34.6 |
| Gateway correction / ゲートウェイ設定の訂正 / 网关设置更正 | 108 | 60 | 7 / 7 | 17 / 117 | 1 / 3 | 59.8 / 285.6 |
| Pump withdrawal / ポンプ設定の撤回 / 泵设置撤回 | 108 | 60 | 5 / 5 | 12 / 113 | 1 / 2 | 30.2 / 239.1 |

**English.** Total command wait was 0.676 s and 2.513 s, respectively. Allocating those times at the illustrative ¥36/hour stack rate gives ¥0.42 and ¥1.57 per 1,000 attempts at this task mix. This estimate covers command response time. Operator time, fixture setup, resource usage and actual hosting bills remain unmeasured.

**日本語。** 総応答待ちは0.676秒と2.513秒。例示単価の36円／時を応答待ちに適用すると、この課題構成の1,000試行あたり0.42円と1.57円になる。実作業、試験データ準備、計算資源の使用量、実際のホスティング請求は未計測。

**简体中文。** 响应等待总计分别为 0.676 秒和 2.513 秒。按示例环境费率 36 日元／小时折算，每千次同样组合的任务分别为 0.42 日元和 1.57 日元。人工用时、数据准备、资源用量和实际托管账单尚未测量。

## Reproduce / 再現 / 复现

Use the isolated database described in the operator protocol. Supply a new output path and distinct session ID per run. / 既存手順の隔離DBを使い、試行ごとに新しい出力先とIDを指定する。 / 使用人工试验流程中的隔离数据库，每次使用新的日志路径与不同会话 ID。

```sh
printf '%s\n' '{"currency":"JPY","labor_per_hour":3600,"stack_per_hour":36}' > rates.json
for n in 0 1 2 3; do
  RUN_INTEGRATION=1 G2_OPERATOR_ORDER=$((n % 2)) G2_OPERATOR_SMOKE_ID="trial-${n}" \
    G2_OPERATOR_SMOKE_LOG="trial-${n}.jsonl" \
    bun test apps/api/tests/g2-operator-comparison.integration.test.js -t 'reproduces correct' || break
done
bun scripts/g2-operator-report.js rates.json trial-0.jsonl trial-1.jsonl trial-2.jsonl trial-3.jsonl
```

Study SHA-256 `1bea7c108e1e3757af70916b6cd17c9c00530ba1a34f646883f8ee90ed0064c1`
