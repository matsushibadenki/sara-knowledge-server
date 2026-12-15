# Bulk ledger control / 台帳一括取得の対照試験 / 台账批量读取对照

2026-12-16 · [Previous comparison / 前回の比較 / 上次对照](g2-operator-scale-2026-12-16.md) · [Operator protocol / 人手試験の手順 / 人工试验流程](g2-operator-comparison-2026-12-12.md)

## English

The gateway correction and pump withdrawal each had the same 108 downstream entries and exact set of 60 affected labels as in the prior study. The three workflows used fresh copies with the same corpus, roles, encoder, date, version history, and ten-result search cap. Both simple RAG arms used the same vector search and manual ledger investigation. The bulk arm used one direct SQL statement over the exercise’s fixed IDs to read every Relation evidence pin, pinned Snapshot Record revision and Training Run’s Snapshot link. It presented the same unfiltered ledger as the per-entry arm. We verified all 108 lines against the per-entry API output from the same fixture after recording time and counters.

Six automated sessions covered all six execution orders for each task. Each arm completed 12/12 attempts correctly, with no missed or extra downstream labels and no stale passages in 18 post-change searches, 12 of which occurred while the old index chunk remained and no replacement index existed. Historical citations retained the original revision. Every arm used the same number of commands. Bulk RAG had the shortest median command wait in both tasks. The earlier SARA wait advantage applies to the per-entry workflow. The bulk control’s direct query skips HTTP and per-entry API overhead in this local harness. This comparison gives the operator two ways to investigate the same pinned references and measures their response wait.

The human study uses the bulk arm as the primary control for the 30% hands-on time target. It also reports a separate comparison against per-entry RAG. The operator still has to identify 60 affected labels from the 108-row ledger in either RAG arm. SARA returns the affected labels directly. A scripted terminal rehearsal verified notice display, pause and resume, submission and logging for all six attempts in one order group. Human timing and the G2 decision remain pending.

## 日本語

前回と同じゲートウェイ設定の訂正とポンプ設定の撤回を使い、どちらも下流108件のうち影響先は60件とした。各方式で新しい試験データを作り、コーパス、役割、Encoder、基準日、版履歴、検索上限10件をそろえた。単純RAGの2方式は同じベクトル検索を使い、担当者が台帳から影響先を判断する。一括方式では、試験のIDだけを対象とする1回の直接SQLで、Relationの根拠、Snapshotが固定したRecord版、Training Runが参照するSnapshotを取得した。表示は逐次方式と同じ未絞り込みの台帳とし、計時・操作数の記録後に同じ試験データの逐次API出力と108件すべてを照合した。

6通りの実施順を各1回試した。全方式が12/12件で正しく完了し、影響先の見落とし・過剰抽出は0件だった。各方式の変更後検索18回のうち12回は、旧索引が残り、置き換えの索引がない状態で行った。失効した旧版の返却は0件で、履歴照会では元の版を引用できた。操作数は同じだった。一括取得の単純RAGは、訂正・撤回の両方で応答待ちの中央値が最短だった。前回のSARAの待ち時間の優位は逐次取得との比較に当たる。一括取得はこのローカル試験で直接SQLを使うため、HTTPや項目ごとのAPI処理を含まない。いずれの台帳方式でも、担当者は同じ固定参照を調査する。

人手試験では、実作業時間30%削減の主対照を一括取得にし、逐次取得との比較も別に出す。単純RAGでは108行から60件の影響先を調べ、SARAは影響先を抽出して表示する。対話端末を使った自動リハーサルで、1つの実施順で計6件の通知表示、一時停止・再開、提出、ログ保存を確認した。人手による実測とG2の完了判定は保留。

## 简体中文

沿用上次的网关设置更正和泵设置撤回任务，每个任务有 108 个下游条目，其中 60 个受影响。三种方案均重新建立试验数据，并统一语料、角色、编码器、基准日期、版本历史及最多十条搜索结果。两种简单 RAG 采用相同的向量检索，操作人员依据台账判断影响范围。批量方案用一条直接 SQL，仅按试验数据的固定 ID 获取关系证据、快照固定的记录版本及训练运行指向的快照。呈现的未筛选台账与逐项读取相同。计时和计数结束后，用同一试验实例的逐项 API 输出逐条核对全部 108 行。

六次自动试验覆盖每个任务的六种执行顺序。各方案均正确完成 12/12 次，无漏报和误报。每种方案变更后检索 18 次，其中 12 次发生在旧索引分块仍存在且替换索引尚未建立时。失效版本返回为零，历史查阅仍能引用原版本。命令数相同，批量 RAG 在两个任务中的响应等待中位数均最短。上次观察到的 SARA 等待优势对应逐项读取流程。本地试验中的批量读取采用直接 SQL，省去 HTTP 和逐项 API 开销。两种台账流程提供相同的固定引用供人员调查。

人工试验以批量方案为节省 30% 人工时间的主要对照，另行报告逐项读取的对照结果。两种简单 RAG 均需要操作人员从 108 行中找出 60 个受影响条目，SARA 直接显示影响集合。自动终端演练按一种顺序验证了六次任务的通知、暂停与继续、提交及日志保存。人工实测与 G2 完成判定仍待进行。

## Measurements / 実測 / 实测

SARA / per-entry RAG / bulk RAG in each cell. 各セルはSARA／逐次RAG／一括RAGの順。每格按 SARA／逐项 RAG／批量 RAG 排列。

| Task / 課題 / 任务 | Correct / 正解 / 正确 | Commands / 操作 / 命令 | API calls / API呼出 / API 调用 | Direct SQL reads / 直接SQL / 直接 SQL | All command wait median, ms / 全応答待ち中央値 / 总等待中位数 | Investigation wait median, ms / 調査コマンド待ち中央値 / 调查等待中位数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gateway correction / ゲートウェイ訂正 / 网关更正 | 6/6 · 6/6 · 6/6 | 7 · 7 · 7 | 17 · 117 · 7 | 1 · 3 · 4 | 70.1 · 333.2 · **40.0** | 16.3 · 292.0 · **2.7** |
| Pump withdrawal / ポンプ撤回 / 泵设置撤回 | 6/6 · 6/6 · 6/6 | 5 · 5 · 5 | 12 · 113 · 3 | 1 · 2 · 3 | 28.6 · 244.9 · **11.1** | 13.8 · 235.3 · **1.6** |

**English.** Bun 1.4.4, isolated PostgreSQL 16 with pgvector 0.8.7 and Redis. Direct SQL counts include the old-index check, direct vector reads in RAG and the bulk ledger read. SQL executed inside APIs is represented by the API calls. Observations cover repeated synthetic lineage and local response times.

**日本語。** Bun 1.4.4、隔離したPostgreSQL 16・pgvector 0.8.7・Redisで実測。直接SQLには旧索引の確認、RAGの直接ベクトル検索、一括台帳の取得を含む。API内部のSQLはAPI呼び出しとして計上した。結果は合成した下流構造を繰り返し使うローカル環境での測定値。

**简体中文。** 使用 Bun 1.4.4、隔离的 PostgreSQL 16、pgvector 0.8.7 和 Redis。直接 SQL 计数包含旧索引检查、RAG 的直接向量查询和台账批量读取。API 内部 SQL 记入 API 调用。本结果来自本地试验及重复的模拟血缘结构。

## Run / 実行 / 运行

Use the isolated migrated and seeded database from the [operator protocol](g2-operator-comparison-2026-12-12.md#run--実行--运行). 移行・管理者登録済みの隔離DBを使う。使用已迁移并初始化管理员的隔离数据库。

```sh
printf '%s\n' '{"currency":"JPY","labor_per_hour":3600,"stack_per_hour":36}' > rates.json
for order in 0 1 2 3 4 5; do
  RUN_INTEGRATION=1 G2_OPERATOR_SUITE=bulk-ledger G2_OPERATOR_ORDER="$order" \
    G2_OPERATOR_SMOKE_ID="bulk-$order" G2_OPERATOR_SMOKE_LOG="bulk-$order.jsonl" \
    bun test apps/api/tests/g2-operator-comparison.integration.test.js -t 'compares the bulk ledger' || break
done
bun scripts/g2-operator-report.js rates.json bulk-[0-5].jsonl
```

For the human study, assign six participants to different order groups 0–5 and use distinct pseudonyms and files. Match the study digest and keep smoke logs out of the human report. The reporter requires every order group and complete, correct paired submissions before making a 30% decision. The 95% interval resamples participants, keeping their two task pairs together.

人手試験では参加者6名を実施順0〜5に割り当て、匿名IDと保存先を分ける。同じ試験識別子のログだけを合わせ、自動試験ログは人手集計から外す。全順序で提出がそろい、比較する各対が正しい場合に30%の達否を判定する。95%区間は、各人の2課題の対を保ったまま参加者単位で再標本化する。

人工试验将六名参与者分别分配至顺序组 0–5，为每人使用不同匿名 ID 和日志。合并相同试验摘要的日志，自动试验日志不计入人工报告。全部顺序组提交完整且配对结果正确时，才判断是否达到 30% 目标。以参与者为单位重采样计算 95% 区间，保留每人的两个任务配对。

```sh
G2_OPERATOR_SUITE=bulk-ledger G2_OPERATOR_ORDER=0 G2_OPERATOR_ID=operator-a \
  G2_OPERATOR_LOG=operator-a.jsonl \
  bun test apps/api/tests/g2-operator-comparison.integration.test.js -t 'records a timed'
bun scripts/g2-operator-report.js rates.json operator-[a-f].jsonl
```

Study SHA-256 `5bc4a0d7a4dc3772f4558b3e941042e0a69e0ae8a50cf6e283983625b8a55528`
