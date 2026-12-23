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

## Submitting from the terminal / 端末での提出 / 终端提交

**English.** At the prompt, `submit` opens six entry fields. Separate affected labels with spaces or commas. Enter the current passage and revision after searching the published correction. For a withdrawal, leave those two fields blank. Use `history` for the earlier passage, revision and citation URL. The one-line `submit {…}` format is also available. Use `pause` when stepping away, including while filling a field. The test runner reissues expired fixture credentials for the same test role before a request. A controlled expiration test verified that the old credential was rejected and that a new one for the same identity worked. The first two human starts stopped before submission and contributed no observations. Keep logs from the updated harness separate from the original study.

**日本語。** 端末で `submit` と入力すると、6項目を一つずつ入力できる。影響先の番号は空白かカンマで区切る。新しい本文と版番号は、訂正版の公開後に検索して確認する。撤回の場合はその2項目を空欄にする。旧版の本文・版番号・引用URLは `history` で確認する。従来の1行の `submit {…}` も使える。作業を中断する場合は、回答欄でも `pause` を使える。試験用の認証が期限切れになった場合は、次の要求前に同じユーザー・役割の認証を再発行する。期限切れの認証が拒否され、同じユーザーの再発行後は操作できることを実DBで確認した。人手試験の最初の2回は提出前に停止しており、集計対象は0件。変更後の試験ログは旧方式のログと分ける。

**简体中文。** 在终端输入 `submit` 后逐项填写六个字段。受影响编号用空格或逗号分隔。发布更正后检索当前段落及版本号。撤回任务的这两项留空。通过 `history` 查看历史段落、版本号和引用网址。原有的单行 `submit {…}` 仍可使用。需要中断时可输入 `pause`，包括填写字段期间。试验运行器会在请求前为同一试验用户和角色重发已经过期的凭证。实际数据库测试验证了过期凭证被拒绝，同一用户重发凭证后可正常操作。最初两次人工试验均在提交前停止，无可计入的记录。更新后的试验日志与旧版日志分开统计。

Automated measurements above / 上記自動計測 / 上述自动测量 SHA-256 `5bc4a0d7a4dc3772f4558b3e941042e0a69e0ae8a50cf6e283983625b8a55528`

Guided submission rehearsal / 項目別提出の動作確認 / 逐项提交演练 SHA-256 `16690e60d6dad300b9279334b99350614195625f742dff5a4b890c39cce9567f`. Six automated terminal attempts passed. 自動端末試験で6件通過。六次自动终端试验均通过。

## First human submission / 人手試験の初回提出 / 首次人工提交

**English.** In order group 0, the SARA gateway correction submission passed all five checks. It identified all 60 affected entries, missed none, added none, retrieved the replacement and the earlier citation, and returned zero obsolete items from confirmed search. The raw time marked active was 280.608 s, with 0.181 s of command wait recorded separately. The participant used chat help to format the submission. The log cannot separate chat wait from hands-on time. Retain the correctness result as an assisted observation and exclude this timing from the 30% comparison. The two RAG observations are pending.

**日本語。** 実施順0のSARAによるゲートウェイ訂正は、5項目すべてに合格した。影響先60件の見落とし・過剰抽出は各0件で、訂正版と旧版の引用を確認し、確定検索で失効版の返却は0件だった。ログの実作業欄は280.608秒、別計上されたコマンド応答待ちは0.181秒だった。提出内容の整形にチャット支援を使い、ログではチャット待ちと実作業を分けられない。正確性は支援付きの結果として保存し、この計時値は30%削減の比較から除外する。RAGの2方式は未計測。

**简体中文。** 顺序组 0 的 SARA 网关更正提交通过全部五项检查。60 条受影响记录无漏报、无误报，已确认更正版本和历史引用，确认检索返回失效版本为零。日志中的操作时间原值为 280.608 秒，另计命令等待 0.181 秒。参与者借助聊天整理提交内容，日志无法分离聊天等待与实际操作时间。正确性作为有辅助的结果保留，该计时不纳入 30% 降幅对照。两种 RAG 方案尚未测量。

## Follow-up terminal run / 端末での追加試験 / 终端补充试验

**English.** An automated run in a separate terminal started with per-entry RAG and completed the correction and withdrawal in all three arms. All six submissions passed the five checks. Each identified all 60 affected entries, with zero obsolete search results. The original human log still contains one SARA submission. The automated run logged system wait and produced no estimates of hands-on savings.

**日本語。** 別の端末で逐次取得RAGから自動試験を開始し、3方式で訂正と撤回を完了した。6件とも5項目に合格し、影響先60件が完全一致、失効版の検索返却は0件だった。人手試験のログには既存のSARA提出1件が残っている。追加試験では応答待ちを記録し、人手時間の削減率は算出していない。

**简体中文。** 在独立终端从逐项 RAG 开始自动试验，三种方案均完成更正和撤回。六次提交均通过全部五项检查，每次准确找出 60 条受影响记录，检索返回失效版本为零。人工日志仍保留已有的一次 SARA 提交。补充试验记录系统等待时间，未估算人工用时降幅。

| Task / 課題 / 任务 | Per-entry RAG / 逐次RAG / 逐项 RAG | Bulk RAG / 一括RAG / 批量 RAG | SARA |
| --- | ---: | ---: | ---: |
| Correction wait, ms / 訂正待ち / 更正等待 | 212.5 | 20.4 | 37.2 |
| Withdrawal wait, ms / 撤回待ち / 撤回等待 | 154.6 | 6.1 | 14.1 |

## Resuming and excluding time / 試験の再開と計時除外 / 恢复试验与排除计时

**English.** Close the previous session, then run the same command with `G2_OPERATOR_RESUME=1` and the original study, participant ID, order and log path. The runner verifies the completed prefix and continues at the first unfinished task. If the unfinished task had started, it gets a fresh fixture and the new time is marked as excluded. One runner can hold the log at a time. After a forced termination, verify that the PID in the log’s `.lock` file has exited before removing that lock. The runner releases it when it exits normally or is interrupted from the terminal.

**日本語。** 前の実行を終了し、試験・匿名ID・実施順・出力先をそろえた上で、同じ起動コマンドに `G2_OPERATOR_RESUME=1` を付ける。提出済みの順序を検証し、未提出の課題から再開する。開始済みの課題で中断した場合は、新しい試験データでその課題を再実行し、時間比較から外す。同じログを同時に開ける実行は1つ。強制終了後に `.lock` が残った場合は、中に記録されたPIDが終了したことを確認してからロックを解除する。通常終了と端末からの中断では自動で解除する。

**简体中文。** 关闭上一会话后，保持试验、匿名 ID、顺序及日志路径一致，在同一命令中加上 `G2_OPERATOR_RESUME=1`。运行器核对已提交的顺序，从首个未提交任务继续。已开始但中断的任务会重新生成数据，重做时间排除在对照外。同一日志只允许一个进程写入。进程被强制终止后若残留 `.lock` 文件，确认文件中的 PID 已退出后再解除锁。正常退出或从终端中断会自动释放锁。

**English.** Before submission, enter `exclude-time` when assistance or untracked waiting affects a task. For a saved result, put a file beside the log named `<log>.timing-exclusions.json` with the content below. The reporter retains raw time and correctness, excludes flagged times from cost and time comparisons, and lists the reason. A task with an excluded or missing time cannot support the 30% decision. Use `pause` for a break that can be timed explicitly.

**日本語。** 支援や未記録の待ちが混ざった課題では、提出前に `exclude-time` と入力する。提出済みの場合はログの隣に `<ログ名>.timing-exclusions.json` を作成する。下記が記入例。集計器は元の時間と採点を保持し、除外理由を表示する。除外した時間は工数比較や費用推計に使わず、時刻が不足する課題で30%達成の判定は出さない。明示的な休憩には `pause` を使う。

**简体中文。** 任务受到协助或含未记录等待时，在提交前输入 `exclude-time`。对已提交的结果，在日志旁添加 `<日志名>.timing-exclusions.json`，格式见下。报告保留原始时间和正确性，列出排除原因，并将这些时间排除在人工耗时及成本比较之外。被排除或缺失的计时不能用于 30% 判定。可以明确计量的休息请用 `pause`。

```json
[{"task":"gateway-correction","arm":"sara","reason":"Chat assistance and untracked wait"}]
```

**English.** A local terminal rehearsal preserved a submitted line byte for byte across an interrupt. Restarting an unfinished task and explicitly excluding another produced six unique, correct submissions and two timing exclusions. In the existing human log, the SARA result still has one correct submission. The annotation excludes the recorded 280.608 s and leaves zero eligible timed attempts for SARA.

**日本語。** 端末の自動リハーサルで、中断前の提出行がバイト単位で一致することを確認した。実行途中の課題をやり直し、別課題は明示的に計時除外した結果、重複なしで6件が合格し、2件が時間比較から外れた。既存の人手ログではSARAの正解1件を保持し、記録値280.608秒は除外理由付きで集計対象から外した。SARAの有効な人手計測は0件。

**简体中文。** 本地终端自动演练确认中断前的提交行逐字节保留。重做一个中断任务，并主动排除另一任务的计时，得到六条互不重复的正确提交及两条计时排除。现有人工日志保留一条 SARA 正确提交，记录的 280.608 秒连同原因标记排除。SARA 有效人工计时为零。

## Human session resumed / 人手試験の再開 / 人工试验恢复

2026-12-17

**English.** The original order-group 0 log resumed at the per-entry RAG gateway correction. The terminal reached the ready prompt without starting the task clock. The completed SARA entry remained byte for byte unchanged, and the report kept its correct result while excluding the contaminated time. No second submission or eligible paired time was available at this checkpoint.

**日本語。** 実施順0の元のログを使い、ゲートウェイ訂正の逐次取得RAGから再開した。端末は計時開始前の待機画面に到達した。提出済みのSARA行がバイト単位で変わっていないこと、集計で正解を保持しながらチャット待ちを含む時間が除外されることを確認した。この時点で2件目の提出と有効な対比較時間はまだない。

**简体中文。** 使用顺序组 0 的原始日志，从网关更正的逐项 RAG 恢复试验。终端已到达未开始计时的准备提示。确认已提交的 SARA 记录逐字节保持一致，报告保留其正确结果并排除受聊天等待影响的时间。本次检查时尚无第二次提交，也无有效配对计时。

## Automated terminal rerun / 端末での自動再検証 / 终端自动复测

2026-12-17

**English.** Starting with per-entry RAG, the local Terminal reran all six order groups in automated mode in the isolated database. Each arm passed 12/12 attempts. Each submission matched all 60 affected entries, and all 18 post-change searches in each arm excluded obsolete revisions, including the 12 searches before any replacement indexing. Bulk RAG again had the lowest median command wait on both tasks. The human checkpoint remained unchanged at the first SARA submission, and the automated report contained no eligible hands-on time pairs.

**日本語。** ローカルのTerminalで逐次取得RAGから開始し、隔離DBで6通りの実施順を自動再検証した。各方式で12/12件が合格し、毎回影響先60件が完全一致した。各方式の変更後18回の検索で旧版返却は0件で、そのうち12回は新版の索引登録前に実施した。応答待ち中央値は両課題で再び一括取得RAGが最短だった。人手試験のログは先のSARA提出1件のままで、自動試験の集計に有効な人手時間の対は含まれない。

**简体中文。** 在隔离数据库中，从逐项 RAG 开始通过本地终端按六种顺序自动复测。各方案均通过 12/12 次，每次均精确匹配 60 条受影响记录。每种方案变更后的 18 次检索均未返回失效版本，其中 12 次发生在替换版本建立索引前。两项任务中，批量 RAG 的响应等待中位数仍然最短。人工日志保持已有的一次 SARA 提交，自动报告没有有效的人工计时配对。

| Median command wait / 応答待ち中央値 / 等待中位数 | SARA | Per-entry RAG / 逐次RAG / 逐项 RAG | Bulk RAG / 一括RAG / 批量 RAG |
| --- | ---: | ---: | ---: |
| Correction / 訂正 / 更正 | 87.7 ms | 426.6 ms | 60.4 ms |
| Withdrawal / 撤回 / 撤回 | 47.7 ms | 413.4 ms | 16.2 ms |

## Assistant-operated correction submissions / AIが操作した訂正課題の提出 / AI 操作的更正提交

2026-12-17

**English.** The assistant used a working copy of the checkpoint to submit the gateway correction through the interactive terminal, first with per-entry RAG and then with bulk RAG. Both submissions passed all five checks. Each matched all 60 affected entries, excluded the old revision from confirmed search, and returned the original historical citation. Each used seven commands. Both new rows carry timing exclusions for assistant operation. The working copy stops before the withdrawal task, and the original human log and SARA entry remained byte for byte unchanged. The timing report has zero eligible pairs, so the 30% decision remains open.

**日本語。** 保存済みログの作業用コピーを使い、ゲートウェイ訂正を逐次取得RAG、一括取得RAGの順にAIが対話端末で提出した。両方式とも5項目に合格し、影響先60件が完全一致した。確定検索で失効した旧版を除外し、旧版の引用を確認した。操作は各7回。追加した2行はAI操作のため、人手時間の集計から除外した。作業用ログは撤回課題の開始前で停止した。元の人手ログとSARAの採点はバイト単位で変わっていない。有効な計時の対は0件で、30%削減の判定は保留。

**简体中文。** AI 使用原检查点的工作副本，在交互终端依次提交逐项 RAG 和批量 RAG 的网关更正。两次均通过全部五项检查，精确匹配 60 条受影响记录，确认检索排除了失效版本，并核对了历史引用。两种方案各执行七条命令。两条新增记录均标记为 AI 操作，耗时排除在人工计时之外。工作副本在撤回任务开始前停止，原人工日志与 SARA 评分逐字节保持一致。有效配对计时为零，30% 降幅仍待判定。

| Correction workflow / 訂正方式 / 更正方式 | Correct / 合格 / 通过 | Command wait / 応答待ち / 响应等待 | Eligible human time / 有効な人手時間 / 有效人工用时 |
| --- | ---: | ---: | --- |
| Per-entry RAG / 逐次取得RAG / 逐项 RAG | 5/5 | 396.7 ms | Excluded / 除外 / 排除 |
| Bulk RAG / 一括取得RAG / 批量 RAG | 5/5 | 72.5 ms | Excluded / 除外 / 排除 |

## Bulk-ledger-first human session / 一括台帳RAGから始める人手試験 / 从批量台账 RAG 开始的人工试验

| Task / 課題 / 任务 | Order group 2 / 実施順グループ2 / 顺序组 2 |
| --- | --- |
| Gateway correction / ゲートウェイ設定の訂正 / 网关配置更正 | Bulk ledger RAG → SARA → Per-entry RAG |
| Pump withdrawal / ポンプ設定の撤回 / 泵配置撤回 | Bulk ledger RAG → Per-entry RAG → SARA |

**English.** A fresh terminal session reached the first ready prompt with the clock idle. An isolated automated preflight passed both tasks in all three arms, with zero obsolete evidence returns. The original SARA score and the assistant-operated rehearsal records were preserved byte for byte. The operator has previously seen the gateway correction, which limits what this session can show about first use. The report records correctness, hands-on time and command wait separately. At the protocol's illustrative rates, it estimates labor at JPY 3,600 per hour and stack cost at JPY 36 per hour, with zero model calls. There were zero new human submissions at setup. The 30% hands-on time decision requires correct, eligible SARA–bulk pairs across all six orders, with the lower bound of the 95% interval at or above 30% to meet the target.

**日本語。** 新しい人手試験をターミナルで開き、最初の課題の計時前まで準備した。隔離環境の予備試験では三方式とも両課題に合格し、失効根拠の返却は0件だった。元のSARAの採点とAI操作によるリハーサルの記録はバイト単位で保持した。担当者はゲートウェイ設定の訂正課題を以前に経験しており、初見時の作業時間を評価するには限界がある。正確性・実作業時間・応答待ちを分けて記録し、手順書の例示単価（人件費3,600円/時、試験環境36円/時）で費用を推計する。モデル呼び出しは0回。準備時点の新規人手提出は0件。30%削減の達成には、全6通りの実施順でSARAと一括台帳RAGの正解かつ有効な計時の組が揃い、95%区間の下限が30%以上になることが必要。

**简体中文。** 新的人工试验已在终端打开，首项任务尚未开始计时。隔离环境中的自动预检显示，三种方案均通过两项任务，失效证据返回次数为零。原有 SARA 评分和由 AI 操作的演练记录均逐字节保留。操作者先前接触过网关配置更正任务，因此本次试验对首次使用耗时的解释有限。报告分别记录正确性、实际操作耗时和命令响应等待。按试验流程的示例费率估算成本，人工为每小时 3,600 日元，试验环境为每小时 36 日元，模型调用为零。准备时新增人工提交为零。达到 30% 目标要求六种执行顺序都具备 SARA 与批量台账 RAG 正确且计时有效的配对，且 95% 区间下限达到 30%。

## Assistant-operated terminal run / AIによるターミナル実行 / AI 操作终端试验

| Workflow / 方式 / 方案 | Correct / 合格 / 通过 | Correction command wait / 訂正の応答待ち / 更正命令等待 | Withdrawal command wait / 撤回の応答待ち / 撤回命令等待 |
| --- | ---: | ---: | ---: |
| SARA | 2/2 | 107.7 ms | 50.1 ms |
| Bulk ledger RAG / 一括台帳RAG / 批量台账 RAG | 2/2 | 75.0 ms | 18.2 ms |
| Per-entry RAG / 逐次取得RAG / 逐项 RAG | 2/2 | 314.4 ms | 254.1 ms |

**English.** The assistant completed all six submissions through a second interactive terminal using order group 2. Each passed all five checks, including the search before reindexing and the historical citation check. Across the run, obsolete evidence returns, missed entries, and extra entries were all zero. The saved SARA score and the existing human session were retained. The waits above are one run's summed command response times for each task and workflow. Human hands-on time, labor cost, and full session cost are unavailable from this run. The workflow made zero model calls. The assistant-operated submissions yield zero eligible human pairs, so the 30% target remains undetermined.

**日本語。** AIが別の対話ターミナルを操作し、実施順グループ2の6件を提出した。各提出は索引更新前の検索と旧版の引用を含む5項目すべてに合格した。失効根拠の返却、影響先の見落とし、過剰抽出はいずれも0件だった。保存済みのSARAの採点と人手セッションは保持した。表は今回1回分のコマンド応答待ちの合計。人手の実作業時間・人件費・試験全体の費用は未計測。試験フローのモデル呼び出しは0回。有効な人手計時の組は0件で、30%削減は判定保留。

**简体中文。** AI 通过独立的交互终端按顺序组 2 完成六次提交。每次均通过全部五项检查，包括索引更新前的检索与历史引文核验。失效证据返回、受影响条目漏报与多报均为零。已保存的 SARA 评分及原人工会话均已保留。表中为本次试验中各任务和方案的命令响应等待总和。人工实际操作耗时、人工成本和完整会话成本尚未计量。试验流程的模型调用次数为零。有效人工计时配对为零，30% 降幅仍待判定。
