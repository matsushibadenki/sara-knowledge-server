# Local operator sessions · ローカル人手試験 · 本地人工试验

2027-01-01 · [Bulk-ledger protocol / 一括台帳の試験手順 / 批量台账规程](g2-bulk-ledger-2026-12-16.md) · [G2 decision / G2の判定 / G2 判定](g2-correction-value.md)

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文)

## English

The G2 bulk-ledger study now has a local launcher for starting, resuming and inspecting a participant session and running a rehearsal. The launcher provisions disposable PostgreSQL with pgvector and Redis on random loopback ports, applies all migrations, and seeds a test administrator. Credentials are generated per run. The runner builds the existing synthetic fixture and writes submissions to the chosen log. The containers are removed on exit. Start and resume use a real terminal. Status works without Docker and reports the next task, submitted results and timing eligibility from the log and its exclusion file.

Assign different order groups 0–5 and log files to the participants. At the ready prompt, press Enter when ready to read the notice. Use `pause` for a timed break and `exclude-time` if a task includes assistance or untracked waiting. Resume derives the participant and order from the saved header. An interrupted task can be replayed with a fresh fixture, with its time marked as excluded. Store logs in a private directory. Rehearsal logs use automated mode and do not supply human time to the decision.

The launcher reproduced all six orders on PostgreSQL 16 with pgvector 0.8.7 and Redis 7. Each arm passed 12/12 tasks with no missing or extra impact entries and zero obsolete search results. A separate terminal check reached the ready prompt, interrupted and resumed the same log. The log hash stayed the same and the test submitted zero human observations. Independently eligible human approvals were English 7/100, Japanese 19/100 and Simplified Chinese 0/100. The 30% hands-on reduction remains unmeasured.

## 日本語

G2の一括台帳を主対照とする試験に、開始・再開・進捗確認・自動リハーサルの共通ランナーを追加しました。空いているループバックポートで試験専用のPostgreSQL・pgvectorとRedisを立ち上げ、マイグレーションと試験管理者の登録を行います。認証情報は試行ごとに生成し、試験データと採点には既存の手順を使います。終了時はコンテナを破棄し、指定したログを保持します。開始・再開は実端末で行います。進捗確認はDockerなしで動き、保存済みログと除外票から次の課題、提出数、有効な計時の有無を表示します。

参加者ごとに実施順0〜5と保存先を分けます。課題の準備ができたらEnterで通知を表示し、計時を始めます。記録できる休憩は `pause`、支援や未計時の待ちが入った場合は `exclude-time` を使います。再開時はログから匿名IDと実施順を読み取り、途中まで行った課題は試験データを作り直して計時から除外します。ログは非公開のディレクトリに保管します。自動リハーサルは人手計時と区別して記録します。

PostgreSQL 16・pgvector 0.8.7・Redis 7で全6通りの実施順を再検証しました。各方式は12/12件に合格し、影響先の見落とし・過剰抽出と失効版の検索返却は0件でした。別の実端末試験では、開始待ちから中断して再開し、ログのハッシュが一致することと人手提出が0件であることを確認しました。独立評価に算入できる人手承認は英語7/100、日本語19/100、簡体字中国語0/100です。実作業時間30%削減の判定には、新規の人手計時が必要です。

## 简体中文

以批量台账为主对照的 G2 试验新增共用的本地启动器，可新建、恢复、查看进度并执行自动演练。启动器在随机回环端口创建独立的 PostgreSQL、pgvector 和 Redis，运行迁移并创建测试管理员。每次运行生成独立凭证，沿用已有夹具和评分方式。退出时清理容器，保留指定日志。新建和恢复需要真实终端。查看状态无需 Docker，通过日志及相邻的排除文件显示下一任务、已提交结果及计时是否可用。

为不同参与者分配 0–5 的不同顺序组及日志。准备好后按 Enter 查看通知并开始计时。可明确计时的休息使用 `pause`，存在协助或未计量等待时使用 `exclude-time`。恢复时从日志读取匿名 ID 和顺序。中断的任务用新夹具重做，其用时排除。请在私有目录保存参与者日志。自动演练按自动模式记录，无法用于人工耗时判定。

在 PostgreSQL 16、pgvector 0.8.7 与 Redis 7 上复测了全部六个顺序组。各组均通过 12/12 次试验，受影响项的遗漏、误报以及过期检索结果均为零。另在真实终端到达开始等待提示后中断并恢复，日志哈希一致，人工提交为零。可计入独立评估的人工批准为英语 7/100、日语 19/100、简体中文 0/100。是否减少 30% 人工耗时仍需新的人工作业计时。

## Commands / コマンド / 命令

Run from the repository root with a running local Docker engine and the locked Bun dependencies installed.

ローカルのDockerを起動し、ロック済み依存関係をインストールした状態で、リポジトリ直下から実行します。

启动本地 Docker，并安装锁定的 Bun 依赖后，从仓库根目录运行。

```sh
bun install --frozen-lockfile
bun scripts/g2-operator-session.js start participant-a 0 tmp/g2-operator/participant-a.jsonl
bun scripts/g2-operator-session.js status tmp/g2-operator/participant-a.jsonl
bun scripts/g2-operator-session.js resume tmp/g2-operator/participant-a.jsonl
bun scripts/g2-operator-session.js rehearse 0 tmp/g2-operator/rehearsal-0.jsonl
```
