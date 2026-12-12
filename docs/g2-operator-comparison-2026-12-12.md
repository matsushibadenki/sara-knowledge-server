# G2 correction and evidence investigation / G2 訂正と根拠調査 / G2 更正与证据调查

2026-12-12 · [Success criteria / 成功基準 / 成功标准](success-criteria.md#g2-operations)

## Workflow / 試験方法 / 试验流程

**English.** Two synthetic tasks use a relay setting correction and a sensor setting withdrawal. Each arm starts with the same manual text, a similar training example, version pins, and nine downstream entries including unaffected items. Both use the same editor, reviewer and viewer roles, source mutation, approval, indexer, encoder, as-of date and ten-result cap. SARA uses confirmed hybrid search and Source impact. Simple RAG uses exact pgvector cosine ranking with current approved revisions and an unfiltered ledger of the same pinned references. Both expose that ledger and the old version history. The study uses evidence retrieval with zero model calls. Historical Snapshot and Run rows are fixtures for lineage, so timed tasks do not depend on object storage.

**日本語。** 中継設定の訂正とセンサー設定の撤回を模擬する。両方式に同じマニュアル本文、紛らわしい訓練例、固定した版、影響を受けない項目を含む下流9件を用意する。編集者・承認者・閲覧者の役割、出典更新、承認、索引、Encoder、基準日、上位10件をそろえる。SARAは確定併用検索と出典の影響追跡を使う。単純RAGは現行承認版を対象にpgvectorの厳密コサイン順で検索し、同じ固定参照の台帳から影響先を調べる。台帳と旧版履歴は両方式で閲覧できる。試験は根拠の取得までで、モデル呼び出しは0回。SnapshotとRunの履歴行は試験データとして用意し、計時中はオブジェクト保管に依存しない。

**简体中文。** 两个模拟任务分别更正中继设置和撤回传感器设置。两种方案以相同的手册文本、相似的培训示例、固定版本及九个下游条目开始，其中包括未受影响的条目。编辑者、审核者、查看者角色，以及来源更新、审核、索引、编码器、基准日期和前十条上限均相同。SARA 使用确认后的混合检索及来源影响追踪。简单 RAG 用 pgvector 精确余弦距离检索当前已批准版本，并从含相同固定引用的未筛选台账中查找受影响条目。两种方案均可查阅台账和旧版历史。试验只检索证据，模型调用为零。快照和训练运行的历史行是血缘关系测试数据，计时任务无须访问对象存储。

**English.** Operators read the notice, apply the change, search before indexing, publish and search the replacement when applicable, and submit the affected entry labels and current and historical citations. Correctness requires the exact affected set, a correct current passage or abstention, the historical passage with its original revision and citation URL, and exclusion of the old revision while an old chunk remains. Each arm creates fresh labels. Assign different operators alternating order groups to counterbalance practice effects. Hold the checkout, task suite and host settings fixed.

**日本語。** 担当者は通知を読み、訂正または撤回を適用し、索引更新前に検索する。訂正では新版を公開して再検索し、影響先の番号と現在・過去の根拠を提出する。影響集合の完全一致、新版の該当箇所または保留、旧版の該当箇所・版番号・引用URL、旧索引が残っている間の除外を確認する。両方式で番号を振り直し、担当者ごとに実施順を交互に割り付ける。比較に使うコード、課題、ホスト設定をそろえる。

**简体中文。** 人员阅读通知、执行变更并在建立新版索引前检索。更正时发布新版并再次检索，然后提交受影响条目的编号以及当前和历史证据。正确完成要求影响集合完全匹配、当前段落正确或暂缓回答、历史段落及原版本和引用 URL 正确，以及旧分块仍在时排除旧版。两种方案分别重新分配编号，操作人员交替分配两种顺序，以平衡练习效应。固定代码版本、任务集和主机设置。

## Measurement and decision / 計測と判定 / 计量与判定

**English.** Active time starts when the notice is shown and ends at submission. It includes reading, choosing commands, typing and rework. Command response time and explicit pauses are excluded from active time. The report prices active time at the supplied labor rate and active time plus command wait at the supplied dedicated stack rate. Cost is an allocation based on those rates. Shared hosting charges, energy, background worker resource use and initial fixture setup are outside this estimate. The report includes attempts, correctness, omitted and extra IDs, elapsed system wait, actions, API and SQL calls, and estimated cost per 1,000 attempts.

**日本語。** 通知表示から提出までのうち、読解・操作選択・入力・手戻りを実作業時間として計る。コマンドの応答待ちと明示的な一時停止は除く。実作業時間に人件費の時間単価、実作業と応答待ちの合計に専用環境の時間単価を掛ける。金額は指定単価による配賦額で、共有基盤の請求、電力、バックグラウンドWorkerの資源消費、試験データの準備は含まない。集計は試行数、正確性、見落とし・過剰抽出、システム待ち、操作、API・SQL回数、1,000試行あたりの見積費用を含む。

**简体中文。** 人工计时从显示通知到提交，包含阅读、选择操作、输入和返工，扣除命令响应等待和明确暂停。人工费用按实际操作时间和输入的人工小时费率估算，环境费用按操作与等待时间之和及专用环境小时费率估算。此金额是费率分摊，不包含共享基础设施账单、电力、后台 Worker 的资源消耗及测试数据准备。报告给出试验次数、正确性、漏报和误报、等待、操作数、API 与 SQL 次数及每千次试验估算费用。

**English.** For correctly completed pairs the reduction is 1 − total SARA active time / total RAG active time. The 95% percentile interval resamples operators with their complete task pairs, using 10,000 draws and seed 42. A lower bound of at least 30% meets the target. An upper bound below 30% falls short. Both order groups must be present with complete, correct pairs and zero old evidence. Other outcomes, including machine-only runs, leave the human-time decision open. The two synthetic tasks establish the workflow. Broader operational evidence and the independent Q&A set remain G2 requirements.

**日本語。** 正しく完了した対について、1 − SARA実作業時間合計 ÷ 単純RAG実作業時間合計を算出する。95%区間は、担当者単位で全課題の対応を保ったまま10,000回再標本化する。seedは42。下限が30%以上なら達成、上限が30%未満なら未達。両方の実施順がそろい、すべての対が完全・正確で、旧根拠の返却が0件であることを求める。自動試験を含むそれ以外の結果は判定保留。2つの模擬課題は計測手順の検証に使い、G2の続行判断には運用事例の拡充と独立QA評価も必要になる。

**简体中文。** 对正确完成的配对计算节省比例，即 1 − SARA 人工总时间 ÷ 简单 RAG 人工总时间。95% 百分位区间以人员为单位重采样，保留该人员的全套配对，抽样 10,000 次，种子为 42。下界至少为 30% 则达到目标，上界低于 30% 则未达标。须包含两种顺序，所有配对完整且正确，旧证据返回为零。其余情况包含纯自动试验，人工时间结论暂缓。两个模拟任务用于验证测量流程，G2 的继续决策还需要更广泛的运维证据与独立问答评估。

## Run / 実行 / 运行

Use an isolated migrated PostgreSQL 16 + pgvector 0.8.7 and Redis, with the integration administrator seeded. The in-process API uses `DATABASE_URL`, `REDIS_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. / 移行・管理者seed済みの隔離PostgreSQL 16 + pgvector 0.8.7とRedisを使う。APIは左記4変数を参照する。 / 使用已迁移并初始化管理员的隔离 PostgreSQL 16 + pgvector 0.8.7 和 Redis。进程内 API 读取以上四个变量。

```sh
RUN_INTEGRATION=1 G2_OPERATOR_SMOKE_LOG=smoke.jsonl \
  bun test apps/api/tests/g2-operator-comparison.integration.test.js -t 'reproduces correct'

G2_OPERATOR_ID=operator-a G2_OPERATOR_ORDER=0 G2_OPERATOR_LOG=operator-a.jsonl \
  bun test apps/api/tests/g2-operator-comparison.integration.test.js -t 'records a timed'

G2_OPERATOR_ID=operator-b G2_OPERATOR_ORDER=1 G2_OPERATOR_LOG=operator-b.jsonl \
  bun test apps/api/tests/g2-operator-comparison.integration.test.js -t 'records a timed'

bun scripts/g2-operator-report.js rates.json operator-a.jsonl operator-b.jsonl
```

The timed command requires a terminal and a new output file per participant. Keep the rates and session logs with the result. The rates below are illustrative. / 計時には端末と担当者ごとの新規出力ファイルが必要。単価と作業記録を結果とともに保管する。下記は単価例。 / 计时需在终端执行，每位参与者使用新输出文件。保留费率和操作记录。以下费率仅供演示。

```json
{"currency":"JPY","labor_per_hour":3600,"stack_per_hour":36}
```

## Results / 結果 / 结果

Local automated run with Bun 1.4.4, PostgreSQL 16 and pgvector 0.8.7. / Bun 1.4.4、PostgreSQL 16、pgvector 0.8.7でのローカル自動試験。 / 使用 Bun 1.4.4、PostgreSQL 16 与 pgvector 0.8.7 的本地自动试验。

| Metric / 指標 / 指标 | SARA | Simple RAG / 単純RAG / 简单 RAG |
| --- | ---: | ---: |
| Correct complete tasks / 正しく完了 / 正确完成 | 2/2 | 2/2 |
| Missed or extra IDs / 見落とし・過剰抽出 / 漏报或误报 | 0 | 0 |
| Obsolete evidence before reindex or afterward / 索引更新前後の旧根拠 / 索引更新前后旧证据 | 0 | 0 |
| Commands / 操作 / 命令 | 12 | 12 |
| API requests / API要求 / API 请求 | 19 | 34 |
| Direct cosine queries / コサインSQL / 余弦 SQL | 0 | 3 |
| System wait / システム待ち / 系统等待 | 0.440 s | 0.485 s |
| Allocated stack cost at illustrative rates / 例示単価での環境配賦額 / 示例费率下的环境分摊额 | ¥0.00440 | ¥0.00485 |
| Measured operator time / 実測人手時間 / 实测人工时间 | — | — |

**English.** Both workflows found the same affected entries and retained historical citations. The automated run validates the commands and scoring. The small wait-time sample and illustrative allocations do not establish a performance or monetary advantage. The human-time decision is pending.

**日本語。** 両方式が同じ影響先を特定し、過去の引用も確認できた。自動試験で操作経路と採点を検証した。待ち時間は少数試行の値で、配賦額は例示単価による。人手時間30%削減の判定は保留。

**简体中文。** 两种流程找到相同受影响条目并核实历史引用。自动试验验证了命令和评分。等待时间来自少量试验，费用按示例费率分摊。人工时间节省 30% 的结论暂缓。
