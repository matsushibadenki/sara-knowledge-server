# G3 strict retrieval load / G3確定根拠取得の負荷試験 / G3 严格证据检索负载

2026-12-04 · [Raw results / 計測データ / 测量结果](g3-retrieval-load-2026-12-04.json)

| Fixture / データ件数 / 数据量 | p50 | p95 | API error / エラー率 / 错误率 | Stale evidence / 旧版漏れ / 旧版本泄露 |
| --- | ---: | ---: | ---: | ---: |
| 10k baseline / 初回 / 初次 | 259.88 ms | 527.08 ms | 0.0% | 0 |
| 100k baseline / 初回 / 初次 | 187.91 ms | 1706.96 ms | 2.0% | 0 |
| 10k updated / 改修後 / 改修后 | 62.07 ms | 435.78 ms | 0.0% | 0 |
| 100k updated / 改修後 / 改修后 | 24.67 ms | 47.81 ms | 0.0% | 0 |

## English

Each run used 20 concurrent clients, 200 strict retrieval calls and one Source correction during the reads. Fixture sizes are 10,000 and 100,000 each of Records, Relations and Evidence rows. Text lengths average 480 bytes and reach 704 bytes. The hot node has 32 outgoing edges and receives 20% of requests. Reads started after the committed correction were checked for retired evidence. p50 and p95 describe successful responses. The development target is p95 at most 500 ms and API error rate below 1%.

Strict retrieval now uses the confirmed-evidence predicate once. It rechecks current Source pins and, when present, Record Version pins. General graph traversal continues using its existing stale-Source filter. The measured path uses an in-process API and a Docker-bridge PostgreSQL connection. Runs were sequential. The 100k updated run used a fresh isolated database with ANALYZE after loading. One earlier attempt on a reused database was aborted and excluded. Timings reflect different local process and storage conditions. JSON records database settings, runtime resources and data shape. Updated runs report stored row bytes for three fixture tables. Total database size includes indexes and pre-existing allocation from earlier runs. Query embedding, reranking, job wait and index refresh were outside this graph-only workload.

## 日本語

Record・Relation・Evidenceをそれぞれ1万件と10万件用意し、20クライアントで回答用根拠を200回取得した。並行読取中に出典を1回訂正。本文は平均480バイト、最大704バイト。照会の20%は出次数32のノードに集中させ、訂正確定後に開始した取得で旧版が混ざらないことを確認した。p50・p95は成功応答の値。開発試験の目標はp95が500 ms以下かつエラー率1%未満。

確定根拠では、Sourceの現行版とRecord版の固定を確認する条件に集約した。通常のGraph探索は従来の失効条件を使う。APIをプロセス内で呼び、Dockerブリッジ経由でPostgreSQLを使用した。順次実行した。10万件の改修後は新しい隔離DBで投入後にANALYZEを実行した。DBを再利用した改修後の途中試行は中止し、比較から除いた。プロセス負荷や保存領域の状態には実行間の差がある。データ形状、DB設定、実行環境をJSONに記録した。改修後は対象3表の行サイズも保存し、DB全体サイズには索引と前の試行で割り当て済みの領域も含まれる。埋め込み・再順位付け・Job待ち・索引追従は別試験。

## 简体中文

每轮分别使用 1 万或 10 万条记录、关系和证据，20 个客户端并发执行 200 次严格检索，并在读取期间更新一次来源。正文平均 480 字节，最大 704 字节。20% 的请求集中在出度为 32 的热点节点。检查了更正提交后开始的请求是否包含旧版证据。p50 与 p95 基于成功响应。开发测试目标为 p95 不超过 500 ms、错误率低于 1%。

严格检索现使用一处确认条件校验当前来源与记录版本引用。普通图遍历继续应用既有的失效来源过滤。应用内调用 API，通过 Docker 网桥连接 PostgreSQL。各轮顺序执行。改修后的10万条测量使用新隔离数据库，并在加载后运行 ANALYZE。一次复用数据库的尝试中止，未计入比较。各轮进程负载与存储状态可能不同。JSON 记录数据形态、数据库设置及运行环境。改修后记录三个目标表的行大小。数据库总大小包含索引及先前分配的空间。嵌入、重排、任务等待及索引追赶留待单独测量。

## Reproduce / 再実行 / 复现

Run from `apps/api` with isolated, migrated and seeded PostgreSQL and Redis. / 隔離DB・Redisを用意して `apps/api` から実行。 / 使用隔离、已迁移并初始化的 PostgreSQL 与 Redis，从 `apps/api` 执行。

```sh
RUN_G3_LOAD=1 bun test tests/g3-retrieval-load.integration.test.js
RUN_G3_LOAD=1 G3_LOAD_SCALE=100000 bun test tests/g3-retrieval-load.integration.test.js
```
