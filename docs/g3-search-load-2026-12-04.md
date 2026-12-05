# G3 search load and index catch-up / G3検索負荷と索引追従 / G3 检索负载与索引追赶

2026-12-04 · [Raw measurements / 計測データ / 测量数据](g3-search-load-2026-12-04.json)

| Records / 件数 / 记录数 | Path / 経路 / 路径 | HTTP status / 応答 / 状态 | Error / エラー / 错误 | p95 (ms) | Expected title in top 10 / 期待文書の命中 / 目标文档命中 |
| ---: | --- | --- | ---: | ---: | ---: |
| 10,000 | lexical | 200 × 100 | 0% | 7,145.33 | 100/100 |
| 10,000 | hybrid | 200 × 100 | 0% | 144.57 | 100/100 |
| 10,000 | hybrid-vector | 200 × 3, 503 × 17 | 85% | 2,895.50 | 0/20 |
| 100,000 | lexical | 200 × 100 | 0% | 718.67 | 100/100 |
| 100,000 | hybrid | 200 × 100 | 0% | 1,274.04 | 100/100 |
| 100,000 | hybrid-vector | 503 × 20 | 100% | — | 0/20 |

| Records / 件数 / 记录数 | Worker wait / Worker待ち / Worker等待 (ms) | Old version excluded / 旧版除外 / 排除旧版 (ms) | Index and checks / 索引と確認 / 索引及核验 (ms) | Correction to vector visible / 訂正から新版索引反映 / 更正至新向量可见 (ms) | Forbidden old versions / 旧版漏れ / 旧版泄露 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 66.56 | 1,984.27 | 14.52 | 2,036.42 | 0 |
| 100,000 | 414.95 | 99.41 | 22.80 | 163.22 | 0 |

## English

Each staged run had 20 concurrent clients. Lexical and hybrid exact workloads each made 100 calls. The hybrid-vector workload made 20 calls using a one-character deletion to bypass literal matching. Measurements include application and connection-pool time. p95 covers successful responses, and the hit denominator includes failed calls. The synthetic fixture has 100 evenly distributed templates with 425-byte bodies and one indexed chunk per Record. No model is called. PostgreSQL settings and local resource data are in the JSON.

The initial 100k hybrid run recorded 70 HTTP 500 shared-memory failures and 30 HTTP 503 timeouts with a 64 MiB Docker shared-memory segment. The retest used 512 MiB. It also skips vector-only candidates when confirmed literal matches already fill the page. Cosine similarity still orders the literal subset and the original exact vector fallback remains when the literal candidates cannot fill the page. Since infrastructure and query changes occurred together, the timing difference cannot be attributed to either individually.

Both search paths excluded the obsolete version while its old vector chunk was still present and before indexing the replacement. The 100k visibility check included an eligible literal witness to keep it distinct from the vector saturation workload. The replacement could already match lexically after approval. The final check verified a score from its new vector chunk. One correction was measured per scale, after the load phases. The Worker is real. In its single-statement revalidation job, `checked_at` records the transaction/statement start via `now()`. The wait column uses that timestamp minus `queued_at`; it covers this revalidation job only. Publication and vector indexing used the test's explicit API calls. These times are not a queue or indexing percentile.

## 日本語

各規模を20並行で実行した。字句検索と完全字句一致を含む併用検索は各100照会。併用検索のベクトル経路は検索語を1文字欠落させ、字句一致を外した20照会。待受・接続プールの時間を含め、p95は成功応答から計算した。命中の分母には失敗も含めた。データは100の均等な合成テンプレート、本文425バイト、各Recordに1チャンク。モデル呼び出しはない。DB設定と環境はJSONに記録した。

10万件・共有メモリ64 MiBの初回併用検索は、共有メモリ枯渇で500が70件、タイムアウトで503が30件だった。再試験では共有メモリを512 MiBにし、確定字句一致でページが埋まる場合はベクトルのみの候補を採点対象から外した。字句一致内のコサイン順と、件数不足時の厳密ベクトル検索は維持した。環境とクエリを同時に変えたため、時間差をどちらか一方の効果には帰属できない。

両検索で旧版のベクトルが残る間も旧版を除外し、新版の索引前に確認した。10万件の除外確認には有効な字句一致文書も加え、ベクトル専用の飽和試験と分けた。再承認直後は新版が字句で取得でき、索引後に新版のベクトル類似度も返ることを確認した。訂正は各規模の負荷測定後に1回行った。実Workerの再検証Jobは単一SQLで処理し、`checked_at` は `now()` による処理トランザクションの開始時刻。Job待ちはその時刻と `queued_at` の差で、この種類のJobに限る。公開とベクトル登録には試験から明示的にAPIを呼び出した。Job待ち・索引追従の分位値は未計測。

## 简体中文

各规模使用20并发。字面检索与含精确字面命中的混合检索各100次。向量路径通过删除一个字符避开字面匹配，共20次。延迟包含应用及连接池时间，p95基于成功响应，命中率分母包含失败请求。合成语料含100个均匀模板，正文425字节，每条记录一个索引块。没有模型调用。JSON记录数据库配置和运行资源。

首次10万条混合检索使用64 MiB Docker共享内存，发生70次共享内存不足的500响应及30次超时503。复验将共享内存调为512 MiB，并在已确认的字面命中填满结果页时跳过纯向量候选。字面命中仍按余弦相似度排序，数量不足时保留精确向量检索。环境与 SQL 同时调整，无法将时延差归因于单一因素。

两种检索都在旧向量块仍存在且新版尚未索引时排除了旧版。10万条的排除检查加入一份有效的字面匹配文档，与向量饱和测试分开。重新批准后新版可通过字面命中取得，建立索引后确认返回新版的向量相似度。每个规模在负载阶段后测量一次更正。使用实际 Worker，其单语句复核任务通过 `now()` 记录处理事务开始时间。等待指标为 `checked_at` 减去 `queued_at`，仅适用于该任务。发布和索引由测试主动调用 API。尚未测量任务等待及索引追赶的分位数。

The current test runs a 12-Source correction burst after the search workload. / 現行試験は検索負荷の後に12出典を同時に訂正する。 / 当前试验在检索负载之后并发更正 12 个来源。 [Results / 結果 / 结果](g3-correction-burst-2026-12-04.md)

## Reproduce / 再実行 / 复现

Use an isolated PostgreSQL instance with Docker `shm_size: 512m`, Redis and the running SARA Worker. From `apps/api`:

```sh
RUN_G3_SEARCH_LOAD=1 bun test tests/g3-search-load.integration.test.js
RUN_G3_SEARCH_LOAD=1 G3_LOAD_SCALE=100000 bun test tests/g3-search-load.integration.test.js
```
