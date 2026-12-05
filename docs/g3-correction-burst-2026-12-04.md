# G3 correction bursts / G3 訂正バースト / G3 批量更正

2026-12-04 · [Raw measurements / 計測データ / 测量数据](g3-correction-burst-2026-12-04.json)

| Records / 件数 / 记录数 | Old version excluded / 旧版除外 / 排除旧版 | Job wait / Job待ち / 任务等待 | Refresh and verify / 再承認・索引・確認 / 刷新与验证 | Index and verify / 索引と確認 / 索引与验证 | Correction to new vector / 訂正から新版検索まで / 更正至新版向量可见 | Sampled backlog peak / 観測最大滞留 / 采样积压峰值 | Relations returned to candidate / 候補に戻った件数 / 恢复候选数 | Forbidden versions / 旧版返却 / 旧版返回 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 79.3 / 100.5 | 100.0 / 119.9 | 307.6 / 367.1 | 117.1 / 133.8 | 484.8 / 544.2 | 11 | 12/12 | 0 |
| 100,000 | 114.8 / 186.0 | 351.4 / 366.1 | 277.9 / 311.7 | 146.3 / 169.4 | 745.7 / 779.6 | 12 | 12/12 | 0 |

**English.** Each local run seeded the same synthetic search workload and then corrected 12 distinct Sources concurrently. Each backed one verified Relation via Evidence pinned to revision 1. Confirmed lexical and hybrid reads excluded every corrected Record while its old vector chunk remained. All 12 actual Worker jobs per run reported exactly one affected Relation and returned it to candidate status. The table reports p50/p95 in milliseconds. With 12 samples, the nearest-rank p95 is the maximum. Job wait is the database transaction start (`checked_at`) minus enqueue time. Backlog counts visible unchecked jobs in this burst, sampled every 50 ms, and is an observed lower bound on the peak. The replacement phase began after all exclusion and Worker checks and used explicit API calls for version creation, approval and indexing. The correction-to-vector metric includes this barrier; it is a synthetic workflow measurement. Search saturation preceded the correction burst. Production query mix and concurrent read/write workload remain open.

**日本語。** 同じ合成データを使い、各規模で異なる12件のSourceを同時に訂正した。各Sourceの第1版に固定したEvidenceで、検証済みRelationを1件ずつ支持した。旧ベクトルチャンクが残る間に、字句・併用の確定検索から訂正対象の旧版がすべて除外された。実Workerは各規模で12件のJobを完了し、各Jobが影響先を1件と報告して対象Relationを候補へ戻した。表の時間はp50/p95（ミリ秒）。各12標本の順位法p95は最大値に当たる。Job待ちはDBのトランザクション開始時刻（`checked_at`）からキュー登録時刻を引いた値。滞留は今回の未検査Jobを50ミリ秒間隔で観測した最大件数で、真のピークの下限に当たる。除外とWorker処理を全件確認した後、明示的なAPI呼び出しで新版作成・再承認・索引登録を行った。訂正から新版検索までの時間にはこの待機を含む。検索負荷試験は訂正より先に実施した。実運用の照会分布や読み書きが同時に集中する場合は今後の測定対象。

**简体中文。** 两种规模使用同一合成检索负载，各并发更正 12 个不同的来源。每个来源均以绑定第 1 版的证据支持一个已验证关系。旧向量分块仍在索引期间，确认模式的字面和混合检索均排除了所有被更正的旧版。每轮的实际 Worker 完成 12 个任务，每个任务报告一个受影响的关系，并将其恢复为候选。表列时延为 p50/p95（毫秒），每组 12 个样本的最近秩 p95 即最大值。任务等待时间为数据库事务开始时间（`checked_at`）减去入队时间。每隔 50 毫秒采样本批未检查任务数，采样峰值是真实峰值的下界。完成全部旧版排除和 Worker 检查后，通过显式 API 调用创建新版、重新批准及建立索引。从更正到新版向量可见的时间包含这段等待。检索压力测试先于批量更正。实际查询分布和读写同时集中时的表现仍待测量。

[Reproduction / 再現手順 / 复现步骤](g3-search-load-2026-12-04.md#reproduce--再実行--复现)

The 10,000-Record search phase had lexical and exact-hybrid p95 of 77 and 190 ms. At 100,000 Records they reached 772 and 694 ms, both above the 500 ms development goal. All search requests returned HTTP 200 in these runs.

1万件の字句検索と字句一致ありの併用検索のp95は77 msと190 msだった。10万件では772 msと694 msとなり、ともに開発目標の500 msを超えた。今回の検索は全件HTTP 200だった。

一万条时，字面检索和有字面命中的混合检索 p95 分别为 77 和 190 毫秒。十万条时分别为 772 和 694 毫秒，均超过 500 毫秒的开发目标。本轮所有检索请求均返回 HTTP 200。
