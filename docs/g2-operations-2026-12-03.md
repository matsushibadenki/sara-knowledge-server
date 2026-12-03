# G2 operations and completion decision / G2運用計測と完了判定 / G2 运维测量与完成判定

2026-12-03 · [測定データ / Measurements / 测量数据](g2-operations-2026-12-03.json)

| Metric / 指標 / 指标 | 1,000 queries / 照会 / 查询 | 1,000 corrections / 訂正 / 更正 |
| --- | ---: | ---: |
| API calls / API操作 / API 调用 | 1,000 | 7,000 |
| Total wall time / 経過時間 / 总耗时 | 35.44 s | 243.07 s |
| Cycle p50 / p95 / 1件あたり / 单次 | 22.33 / 91.83 ms | 131.19 / 803.04 ms |
| Application/test CPU / アプリ・試験CPU / 应用及测试 CPU | 22.54 s | 137.92 s |

| Retained row bytes / 保存行のバイト数 / 保留行字节数 | Before / 前 / 之前 | After / 後 / 之后 | Δ |
| --- | ---: | ---: | ---: |
| Source revisions / 出典版 / 来源版本 | 608 | 624,608 | 624,000 |
| Record versions / Record版 / 记录版本 | 542 | 526,542 | 526,000 |
| Search chunks / 検索チャンク / 检索分块 | 1,316 | 323,736 | 322,420 |

## English

The isolated PostgreSQL test repeatedly corrected one versioned manual record. Each cycle patched the Source, checked that the old pin was excluded, pinned a fresh Record Version, submitted and approved it with distinct API roles, indexed it and queried the replacement. The seven calls include two verification reads. No stale pin was returned. From issuing the correction to confirming exclusion, latency was 27.77 ms p50 and 160.28 ms p95. The initial 1,000 reads were separate from the correction checks.

The benchmark used in-process HTTP handlers and a containerized database. CPU includes the application and test process. Retained bytes cover the specified rows and omit physical indexes, WAL, audit and backup storage. Automated role simulation provides elapsed time and operation counts. Human reading, decision time, database CPU, electricity and production charges were not measured. No paid model calls were made in this operations workload. The Graphiti diagnostic ran on the same host during part of the run, so treat wall time as an observation under that load.

**G2 remains pending.** The 300-question packet is unreviewed and covers one task type. The Graphiti diagnostic used preconstructed edges after native extraction timed out. The previous real-manual comparison tied SARA with flat RAG on exact grounded accuracy and neither returned ineligible evidence. That leaves no basis for the required improvement in stale-answer rate or operator time. The measured operation counts do not establish the 30% human-time target.

## 日本語

隔離PostgreSQLで、運用マニュアルの1件のRecordを反復訂正した。1サイクルはSource更新、旧版の除外確認、新Record版への出典の再固定、提出、別権限による承認、索引登録、新版の照会の7 API操作で、うち2操作は確認用の読み取り。失効した版は0件だった。訂正リクエストから除外確認完了まではp50 27.77 ms、p95 160.28 ms。最初の1,000照会は訂正確認と別に計測した。

アプリ内でAPIハンドラーを呼び、コンテナのDBを使用した。CPU時間はアプリ・試験プロセスの合計。保存量は対象3種の行を測定し、物理索引、WAL、監査ログ、バックアップは含めていない。承認は別権限で自動実行したため、人の読解・判断時間、DB側CPU、電力、本番費用は未計測。この負荷試験で有料モデル呼び出しはなかった。計測の一部は同じホストでGraphiti診断と重なった。

**G2は未完了。** 300問は1種類のタスクからなる未承認候補。Graphitiは標準抽出が時間上限に達したため、登録済みエッジで診断した。先の実文書比較ではSARAと単純RAGの正答が同数で、両方式とも失効根拠の誤用は0件。旧情報の誤用削減率や、人手時間30%削減を裏付ける測定は得られていない。

## 简体中文

在隔离 PostgreSQL 中对一条手册记录反复执行更正。每轮有七次 API 操作：更新来源、确认旧引用已排除、重新固定新记录版本、提交、以不同角色批准、建立索引及查询替换版本，其中两次为核验读取。失效版本返回次数为零。从发出更正请求到确认排除的延迟为 p50 27.77 ms、p95 160.28 ms。开始的 1,000 次查询单独计量。

测试直接调用应用内的 API 处理器并使用容器数据库。CPU 耗时包含应用与测试进程。保留大小只统计三类目标行，不包含物理索引、WAL、审计和备份。审批由不同权限的测试角色自动执行，尚未测量人工阅读与决策时间、数据库 CPU、电力及生产费用。本轮没有付费模型调用。部分测量期间同一主机也运行了 Graphiti 诊断。

**G2 尚未完成。** 300 道候选题只覆盖一种任务类型，尚未经过人工批准。Graphiti 的原生抽取超时后，使用预建边进行诊断。之前的真实文档对比中，SARA 与简单 RAG 的答案和引用准确数相同，双方均未使用失效证据。现有结果无法证明旧信息误用率降低或人工耗时下降 30%。

## Reproduce / 再実行 / 复现

After migrating and seeding an isolated PostgreSQL and Redis database, run from `apps/api`:

```sh
RUN_G2_OPERATIONS=1 bun test tests/g2-operations.integration.test.js
```

[Review packet / レビュー候補 / 复核题包](g2-manual-review-2026-12-03.md) · [Graphiti comparison / 比較 / 对比](g2-graphiti-2026-12-03.md)
