# G3 duplicate prose in the search index / G3 検索索引の重複本文 / G3 检索索引中的重复正文

2026-12-10 · PostgreSQL 16 · pgvector 0.8.7 · Bun 1.4.5 · control `1b9d5f2`

## Indexing / 索引登録 / 建立索引

**English.** A Record often has the same prose in its plain-text field and in a JSON object containing only `text`. When the values match exactly, new indexes retain the original overlapping windows whose starts fall inside the title and prose. This includes the window covering the end of the prose. Windows starting in the JSON mirror are skipped. A JSON object with other fields or a different text value keeps its full window coverage. The same input length limit and deduplicated paragraph passages apply.

**日本語。** 同じ本文をプレーンテキストと、単一キー `text` のJSONオブジェクトの両方に保存するRecordがある。値が完全に一致した場合、新規索引では題名と本文の範囲内から始まる従来の重なり付きチャンクを保持する。本文末尾を覆うチャンクも含む。JSONの複製部分から始まるチャンクを省く。別のフィールドを含む、または `text` が本文と異なる場合はJSON全体も対象にする。入力文字数の上限と、重複を除いた段落チャンクの追加は従来どおり。

**简体中文。** 有些记录会在纯文本字段和只有 `text` 键的 JSON 对象中保存相同正文。两者完全一致时，新索引保留从标题或正文范围内开始的原有重叠分块，包括覆盖正文末尾的那块。起点位于 JSON 副本内的分块会被省略。JSON 含有其他字段或文字与正文不同时，仍会覆盖整个 JSON。保留现有输入长度限制及去重段落分块。

**English.** Original window and paragraph ordinals remain compatible. Retrying indexing inserts any missing selected chunks and returns the persisted count for that encoder. Previously indexed versions retain their earlier chunks. The storage figures below apply to fresh indexes. Confirmed queries continue to check the current Record version, approval and current Source revision at read time.

**日本語。** 従来のチャンク番号と段落の番号を保持する。索引を再登録すると不足している対象チャンクが追加され、同じエンコーダーで実際に保存されている件数が返る。既存の索引には従来のチャンクも残る。以下の容量は新規索引での実測。確定検索では照会時に現行Record版・承認・Sourceの現行リビジョンを照合する。

**简体中文。** 保留原窗口和段落编号。重试建立索引只补齐所选分块，返回该编码器实际保存的分块数。已经建立索引的版本保留原有分块。下文的容量来自新建索引。已确认检索在读取时校验当前记录版本、批准状态及当前来源版本。

## Workload / 負荷条件 / 负载条件

**English.** Each run uses a fresh database with 10,000 Records. Nine are original trilingual summaries of MDN pages with shared synthetic sections surrounding the answer. The other 9,991 are long synthetic distractors generated from 96 templates. Both groups mirror the prose into JSON. Twenty clients make eight passes over 18 answerable and six no-answer questions, then continue searching through three correction waves of three Sources each. A wave pauses ten seconds before the next one. The control and revised code run in order A, B, B, A. [MDN source inventory](../apps/api/tests/support/g3-long-manual-development-sources.json)

**日本語。** 1試行につき新規DBに10,000 Recordを登録する。9件はMDNの三言語要約で、正解の段落の前後に共通の合成説明を加えた。残り9,991件は96種類のテンプレートで作った合成の長文で、両方のグループでJSONに本文の複製を持たせた。20並行で正解あり18種類と正解なし6種類を各8回照会し、その後も検索しながら3出典ずつ3波で訂正する。各波の間隔は10秒。旧版・新版・新版・旧版の順で実行した。 [MDNの出典一覧](../apps/api/tests/support/g3-long-manual-development-sources.json)

**简体中文。** 每次试验使用独立新数据库，含 10,000 条记录。其中九条为 MDN 三语摘要，在答案段落前后加入相同的合成说明。其余 9,991 条为从 96 个模板生成的合成长文干扰项。两组正文均复制至 JSON。20 个并发客户端将 18 种有答案查询及六种无答案查询各执行八次，随后在三波更正期间持续检索，每波更正三个来源，波间间隔十秒。执行顺序为旧版、新版、新版、旧版。 [MDN 来源清单](../apps/api/tests/support/g3-long-manual-development-sources.json)

| Component / 構成 / 组件 | VM CPUs / VM CPU番号 / VM CPU 编号 | CPU quota / CPU上限 / CPU 配额 | Memory / メモリ / 内存 |
| --- | --- | ---: | ---: |
| PostgreSQL | 0–2 | 3 CPUs | 2 GiB |
| Bun API and load runner / APIと負荷発生 / API 及负载生成 | 3–4 | 2 CPUs | 1 GiB |
| Redis | 5 | 0.5 CPU | 256 MiB |

PostgreSQL shared buffers were 256 MiB and the API connection pool size was 10. The load generator used in-process Hono requests. Storage is the allocated PostgreSQL relation size after seeding, including the chunk heap, TOAST and indexes. The HNSW column is the vector index alone. / PostgreSQLの共有バッファは256 MiB、API接続プールは10。Honoを同一プロセス内で呼び出した。容量はデータ投入後のPostgreSQL割当量で、チャンク本体・TOAST・索引を含む。HNSW列はベクトル索引単体。 / PostgreSQL 共享缓冲为 256 MiB，API 连接池大小为 10。负载生成器在进程内调用 Hono。容量取载入数据后的 PostgreSQL 已分配空间，包括分块数据、TOAST 和索引。HNSW 列单独统计向量索引。

## Results / 測定結果 / 测量结果

| Metric / 指標 / 指标 | Control A1 / 旧版1 / 旧版1 | Revised B1 / 新版1 / 新版1 | Revised B2 / 新版2 / 新版2 | Control A2 / 旧版2 / 旧版2 |
| --- | ---: | ---: | ---: | ---: |
| Stored chunks / 保存チャンク / 保存分块 | 83,333 | 69,996 | 69,996 | 83,333 |
| Chunk table and indexes / チャンク表と索引 / 分块表及索引 | 169.7 MiB | 133.1 MiB | 151.5 MiB | 169.1 MiB |
| HNSW index / HNSW索引 / HNSW 索引 | 33.2 MiB | 23.7 MiB | 42.1 MiB | 32.6 MiB |
| Steady first hits / 平常時の首位命中 / 稳态首位命中 | 144/144 | 144/144 | 144/144 | 144/144 |
| Steady no-answer false hits / 平常時の誤ヒット / 稳态无答案误命中 | 0/48 | 0/48 | 0/48 | 0/48 |
| Steady search p95 / 平常時の検索p95 / 稳态检索 p95 | 148.3 ms | 153.7 ms | 150.5 ms | 153.7 ms |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 117.6 ms | 111.6 ms | 109.6 ms | 177.2 ms |
| Index API p95 / 索引APIのp95 / 索引 API p95 | 45.7 ms | 41.4 ms | 50.7 ms | 66.8 ms |
| Index request to visibility p95 / 索引登録から新版取得のp95 / 索引请求至新版可查 p95 | 154.6 ms | 149.8 ms | 144.1 ms | 192.8 ms |
| Replacements visible / 新版取得 / 新版可查 | 9/9 | 9/9 | 9/9 | 9/9 |
| Stale returns / 旧版返却 / 返回旧版 | 0/4,506 | 0/4,866 | 0/4,785 | 0/3,884 |
| No-answer false hits during corrections / 訂正中の誤ヒット / 更正期间无答案误命中 | 0/566 | 0/608 | 0/601 | 0/486 |
| HTTP errors during corrections / 訂正中のHTTPエラー / 更正期间 HTTP 错误 | 0/4,528 | 0/4,895 | 0/4,805 | 0/3,904 |

**English.** Both comparisons saved 16.0% of the chunks. Total chunk storage fell by 10.4–21.6%, while HNSW allocation varied between runs. During corrections both revised trials improved search p95 and index catch-up against their adjacent controls. Steady search p95 stayed in the same range. Before indexing each replacement the existing chunks remained present and the corrected revision was excluded. These local measurements use nine corrections per trial and a corpus designed to stress exact JSON mirrors. Larger, mixed corpora remain the next scale test.

**日本語。** 両比較でチャンク数が16.0%減り、チャンク表と索引の容量は10.4〜21.6%減った。HNSW単体の割当量は試行間で変動した。訂正負荷中の検索p95と索引追従は、変更後の両試行でそれぞれ隣接する旧版試行を下回った。平常時の検索p95は同程度だった。新版の索引登録前に旧チャンクが残っていることを確認し、その状態でも訂正済みの旧版を除外した。各試行の訂正は9件で、本文がJSONに複製されるケースを中心にしたローカル計測。次は本文とJSONが異なる文書も含め、規模を拡大する。

**简体中文。** 两组对照的分块数均下降 16.0%，分块表及索引总容量下降 10.4% 至 21.6%。HNSW 索引的分配空间在试验间波动。更正期间，两次新版的检索 p95 及索引追赶均低于各自相邻的旧版。稳态检索 p95 处于同一范围。每次建立新版索引前均确认旧分块仍存在，并排除了已被更正的旧版。每轮仅含九次更正，数据主要用于检验 JSON 正文完全重复的情形。下一步扩大规模，并加入正文与 JSON 不同的文档。

## Regression and G2 / 回帰試験とG2 / 回归测试和 G2

**English.** At 10,000 Records and 20 readers, the existing Observer API, Pro Git and browser API corpora each returned 144/144 first hits, no false hits in 48 no-answer requests, and no HTTP errors. The standard Bun suite passed 57 tests, and the targeted database integration suite passed 14. Coverage includes retrying a previously indexed version, current and historical correction exclusion, historical read permissions and the G2 lifecycle and manual search comparisons. The nine new MDN pages enter the development-source exclusion list. All 28 G2 review and scoring tests passed. The independent review still has 324 eligible candidates and eight eligible human approvals, all in Japanese. [G2 independent review status](g2-independent-review-supplement-2026-12-09.md)

**日本語。** 1万件・20並行で、既存のオブザーバーAPI、Pro Git、ブラウザーAPIはそれぞれ首位命中144/144、正解なし48照会の誤ヒット0件、HTTPエラー0件だった。既定Bun試験57件とDB統合試験14件が通過した。既存版の索引再登録、現在・過去時点の訂正済み旧版の除外、時点検索の読取権限、G2のライフサイクルと実文書検索の比較を検証した。新しいMDN 9ページを開発出典の除外対象に登録し、G2のレビューと採点28件が通過した。独立候補は324問、有効な人手承認は日本語の8件。 [G2独立評価の状況](g2-independent-review-supplement-2026-12-09.md)

**简体中文。** 在一万条记录和 20 并发下，既有观察器 API、Pro Git 及浏览器 API 均实现首位命中 144/144，无答案查询各 48 次、误命中为零，HTTP 错误为零。默认 Bun 套件通过 57 项测试，专项数据库集成通过 14 项。覆盖为既有版本重试索引、更正后当前和历史查询排除旧版、历史查询的读取权限，以及 G2 生命周期和实文档检索对照。将新用到的九个 MDN 页面纳入开发来源排除清单。G2 审核与评分通过 28 项测试。独立候选仍为 324 道，符合条件的人工批准为八道，均为日语。 [G2 独立评估状态](g2-independent-review-supplement-2026-12-09.md)

```sh
RUN_G3_LONG_MANUAL_LOAD=1 G3_LOAD_SCALE=10000 G3_WAVE_PAUSE_MS=10000 \
  bun test apps/api/tests/g3-long-manual-load.integration.test.js
```
