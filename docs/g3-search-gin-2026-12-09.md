# G3 search under GIN writes / G3 索引書き込み中の検索 / G3 索引写入期间检索

2026-12-09 · PostgreSQL 16 with pgvector · 100,000 Records · 20 concurrent readers

## Diagnosis and change / 原因と変更 / 原因及变更

**English.** On the previous search code, `EXPLAIN (ANALYZE, BUFFERS)` showed a trigram probe that touched 518 shared buffers with zero matches. An English question repeated such probes across its candidate term pairs. The probe run had 455 pending pages in the trigram index and 123 in the CJK bigram index. With migration `0041`, a sample during the new trial had 19 and 3 pending pages respectively. The samples were taken during correction load.

**日本語。** 従来の実行計画では、一致0件の字句索引照合が共有バッファを518ページ参照した。英語の自然な照会では候補語の組ごとに同様の参照が繰り返された。実行計画を採った回の訂正中には、字句索引に455、CJK二文字索引に123の保留ページがあった。移行 `0041` の適用後の試行ではそれぞれ19、3ページだった。

**简体中文。** 修改前的执行计划显示，一次零命中的三元组索引探测访问了 518 个共享缓冲页。英语自然问题按候选词对重复执行探测。采集执行计划的更正负载测试中，字词索引有 455 个待处理页，CJK 双字索引有 123 个。应用迁移 `0041` 后，在更正负载中抽样测得分别为 19 和 3 页。

**English.** Migration `0041` sets `gin_pending_list_limit=256` KiB on these two indexes. It applies the storage option in place and retains buffered GIN writes, candidate scoring and the final eligibility checks. Cleanup can run more often during bulk ingestion. Existing pending entries are consolidated by normal GIN cleanup. A database owner can use `VACUUM (INDEX_CLEANUP ON) dataset.record_versions` if they need to consolidate them after deployment. [PostgreSQL GIN maintenance](https://www.postgresql.org/docs/16/gin-tips.html) · [Index storage options](https://www.postgresql.org/docs/16/sql-createindex.html#SQL-CREATEINDEX-STORAGE-PARAMETERS)

**日本語。** 移行 `0041` は2索引の `gin_pending_list_limit` を256 KiBにする。索引を作り直さずに設定を更新し、書き込みのバッファリング、候補の採点、最終的な出典・版の有効性確認は同じ方式を使う。大量投入では保留リストの整理が増えることがある。既存の保留項目は通常のGIN整理で統合される。移行直後に整理する場合は、DB所有者が `VACUUM (INDEX_CLEANUP ON) dataset.record_versions` を実行できる。 [PostgreSQLのGIN保守](https://www.postgresql.org/docs/16/gin-tips.html) · [索引設定](https://www.postgresql.org/docs/16/sql-createindex.html#SQL-CREATEINDEX-STORAGE-PARAMETERS)

**简体中文。** 迁移 `0041` 将两个索引的 `gin_pending_list_limit` 设置为 256 KiB。就地修改存储选项，继续使用缓冲写入、候选评分及最终的来源和版本有效性检查。批量导入时待处理列表可能清理得更频繁。迁移前的待处理项由正常的 GIN 清理合并，如需部署后立即整理，数据库所有者可运行 `VACUUM (INDEX_CLEANUP ON) dataset.record_versions`。 [PostgreSQL GIN 维护](https://www.postgresql.org/docs/16/gin-tips.html) · [索引存储选项](https://www.postgresql.org/docs/16/sql-createindex.html#SQL-CREATEINDEX-STORAGE-PARAMETERS)

## Kubernetes correction workload / Kubernetes訂正負荷 / Kubernetes 更正负载

**English.** Both settings use the same 18 real-document summaries, 99,982 synthetic distractors, encoder, API and pool settings. Twenty readers continue through six waves of three Source corrections with 12 seconds between waves. The control resets the two index options to the local PostgreSQL default of 4 MiB. Hits accept any language edition of the intended operation. Index visibility includes the index request and the first successful search probe. The obsolete-version check covers successful searches started after a Source correction committed. Its corresponding old chunk is also checked before indexing the replacement.

**日本語。** 両設定とも実文書の要約18件、合成の妨害文書99,982件、同じエンコーダー・API・接続プール設定を使う。20並行で読み続けながら、3出典ずつ6波、12秒間隔で訂正する。対照は2索引をローカルPostgreSQLの既定値4 MiBに戻す。想定操作のいずれかの言語版を返せば命中とする。索引追従は登録リクエストから新版を初めて検索できるまで。Source訂正のコミット後に開始した成功照会で旧版の除外を判定し、新版索引の登録前に対応する旧チャンクの残存も確認する。

**简体中文。** 两种配置均使用 18 条真实手册摘要、99,982 条合成干扰记录、同一编码器、API 和连接池配置。20 个客户端持续检索，分六波每波更正三个来源，波次间隔 12 秒。对照组将两个索引恢复为本地 PostgreSQL 默认的 4 MiB。任一语言版本命中预期操作即记为命中。索引可见性从索引请求计算到首次搜索到新版。旧版排除统计更正提交后发起的成功查询，同时在索引新版前确认相应旧分块仍在。

| Metric / 指標 / 指标 | 4 MiB control / 対照 / 对照 | 256 KiB, trial 1 / 試行1 / 第1次 | 256 KiB, trial 2 / 試行2 / 第2次 |
| --- | ---: | ---: | ---: |
| Top-ten hits per language / 言語別の上位10件命中 / 各语种前十命中 | 96/96 | 96/96 | 96/96 |
| Top-one hits / 1位命中 / 首位命中 | 288/288 | 288/288 | 288/288 |
| No-answer false hits at steady state / 平常時の誤ヒット / 稳态无答案误命中 | 0/72 | 0/72 | 0/72 |
| Steady search p95 / 平常時のp95 / 稳态搜索 p95 | 99.4 ms | 32.7 ms | 33.7 ms |
| Background load transaction / 妨害文書の投入トランザクション / 干扰数据写入事务 | 22.45 s | 22.18 s | 22.13 s |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 101.2 ms | 41.0 ms | 35.2 ms |
| Throughput during corrections / 訂正中の毎秒照会数 / 更正期间每秒查询数 | 339 | 664 | 696 |
| Top-ten hits during corrections / 訂正中の上位10件命中 / 更正期间前十命中 | 8,398/8,416 | 16,232/16,259 | 16,979/17,003 |
| No-answer false hits during corrections / 訂正中の誤ヒット / 更正期间无答案误命中 | 0/2,060 | 0/4,040 | 0/4,220 |
| Index request p95 / 索引APIのp95 / 索引 API p95 | 10.0 ms | 17.3 ms | 8.2 ms |
| Index request to search visibility p95 / 索引登録から新版取得までのp95 / 索引请求至可检索 p95 | 97.6 ms | 61.4 ms | 44.7 ms |
| Replacements retrieved / 新版取得 / 检索到新版 | 18/18 | 18/18 | 18/18 |
| Obsolete returns after commit / コミット後の旧版返却 / 更正提交后返回旧版 | 0/20,932 | 0/40,574 | 0/42,422 |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/20,952 | 0/40,595 | 0/42,445 |

**English.** All 18 old chunks were present when tested before indexing each replacement. Search latency and index visibility improved in both trials. The index API alone varied across trials, and bulk loading took about 22 seconds in each configuration. Trial 1 used the index change alone. Trial 2 also included the English corroboration change below. The workload uses a local DB, repeated queries and roughly one minute of corrections per run.

**日本語。** 18件すべてで新版索引の登録前に旧チャンクが残っていた。検索と索引追従は両試行で短縮した。索引API単体の時間にはばらつきがあり、一括投入はどの設定も約22秒だった。試行1は索引設定のみ、試行2は下記の英語照合も適用した。ローカルDBで照会を反復し、訂正中の測定時間は各回約1分。

**简体中文。** 18 次更正均确认新版写入索引前旧分块仍在。两次试验的检索及索引可见性延迟都下降。单独的索引 API 时延有波动，批量写入在各配置下均约为 22 秒。第 1 次试验只调整索引，第 2 次也应用下文的英语检索校验。测试在本地数据库重复查询，每次更正负载持续约一分钟。

Run the control in a fresh test database with both option overrides reset before loading. Run the tuned trial in another fresh database with the migration applied. / 対照は新規の試験DBで妨害文書の投入前に下記を実行する。変更後は別の新規DBに移行を適用する。 / 对照组在另一个空白测试库中加载语料前执行下列重置，优化组使用应用迁移的独立空白库。

```sql
ALTER INDEX dataset.record_versions_lexical_idx RESET (gin_pending_list_limit);
ALTER INDEX dataset.record_versions_cjk_bigrams_idx RESET (gin_pending_list_limit);
```

```sh
RUN_G3_KUBERNETES_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 G3_WAVE_PAUSE_MS=12000 \
  bun test apps/api/tests/g3-kubernetes-vector-overlap.integration.test.js
```

## Cross-corpus search / 別コーパスでの検索 / 跨语料检索

**English.** A separate test fixes 18 answerable and six no-answer queries in three languages against summaries of nine Pro Git pages and 99,991 synthetic distractors. It repeats each query eight times with 20 clients. The no-answer signing question matched a merge-conflict document through cosine alone. Its two topical English words shared the same prefix, leaving no independent term pair. Recognized current English questions with no such pair now return only literal matches. The regression test confirms that a forced cosine collision is excluded and a literal match still returns. [Source inventory](../apps/api/tests/support/g3-git-development-sources.json)

**日本語。** 別コーパスでは三言語のPro Git 9ページの要約と合成の妨害文書99,991件を使い、正解あり18種類と正解なし6種類を20並行で各8回実行した。署名に関する正解なしの英語照会が、コサイン類似度だけでマージ競合文書に命中した。候補となった英単語2つが同じ接頭部を持ち、別々の主題語として使えなかったためである。現在時点の英語の自然照会と認識し、独立した語の組を得られない場合は字句一致だけを返す。意図的に類似度をそろえた回帰試験でも無関係な文書を除外し、字句一致は取得できた。 [出典一覧](../apps/api/tests/support/g3-git-development-sources.json)

**简体中文。** 独立语料使用九个三语 Pro Git 页面的摘要和 99,991 条合成干扰记录。20 个客户端将 18 种有答案和六种无答案查询各执行八次。一道关于签名的无答案英语查询仅凭余弦相似度返回了合并冲突文档。两个主题词共享词首，无法构成独立词对。识别为当前时间的英语自然问题且缺少独立词对时，现在只返回字面匹配。回归测试确认，即使强制将无关文档的余弦相似度设得很高也会被排除，字面匹配仍能返回。 [来源清单](../apps/api/tests/support/g3-git-development-sources.json)

| Metric / 指標 / 指标 | Before corroboration fix / 修正前 / 修复前 | After / 修正後 / 修复后 |
| --- | ---: | ---: |
| English top-ten hits / 英語の命中 / 英语命中 | 48/48 | 48/48 |
| Japanese top-ten hits / 日本語の命中 / 日语命中 | 40/48 | 40/48 |
| Simplified Chinese top-ten hits / 簡体字中国語の命中 / 简体中文命中 | 16/48 | 16/48 |
| No-answer false hits / 正解なしの誤ヒット / 无答案误命中 | 8/48 | 0/48 |
| Search p95 / 検索p95 / 检索 p95 | 52.5 ms | 47.7 ms |
| HTTP errors / HTTPエラー / HTTP 错误 | 0/192 | 0/192 |

**English.** Five answerable variants missed on every repetition. The Chinese segmenter split terms such as `克隆` and `嵌套` into individual characters, which are dropped when forming topical cues. For the Chinese stash and bisect questions, the intended Chinese chunks had scores of 0.117 and 0.075 in a direct scoring check, below the existing 0.15 threshold despite overlapping terms. The Japanese branch-switch question also remains open. The corpus now forms part of the development source inventory. Further calibration needs fresh documents and questions.

**日本語。** 正解ありの5種類は全反復で未命中だった。中国語の語分割では `克隆` や `嵌套` が一文字ずつになり、主題語の抽出で落ちた。stashとbisectの中国語照会は、関連語が重なる正解チャンクでも直接採点の類似度が0.117と0.075で、現行しきい値0.15を下回った。日本語のブランチ切替も未命中が残る。このコーパスは開発出典に加えた。次の調整では未使用の文書と照会で評価する。

**简体中文。** 五种有答案查询在所有重复试验中均未命中。中文分词将 `克隆` 和 `嵌套` 等词拆成单字，在选取主题线索时被丢弃。中文 stash 和 bisect 查询与正确分块存在词项重合，直接评分分别为 0.117 和 0.075，低于当前的 0.15 阈值。日语切换分支问题也仍未命中。这批语料已纳入开发来源清单，继续校准应使用此前未参与的文档及查询。

```sh
RUN_G3_GIT_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-git-vector.integration.test.js
```

The migration also passed a populated 0040-to-0041 upgrade preserving both index OIDs and physical files. Twelve targeted database tests and 28 G2 review and scoring tests passed. / 既存データを入れた0040から0041への移行で、両索引のOIDと物理ファイルを維持した。対象のDB試験12件とG2のレビュー・採点試験28件が成功。 / 在已有数据的 0040 至 0041 升级中，两个索引的 OID 和物理文件均得到保留。12 项数据库回归及 28 项 G2 审核与评分测试通过。
