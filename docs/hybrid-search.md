# 版固定チャンクと併用検索 / Versioned chunks and hybrid search / 版本化分块与混合检索

🟢 [Done] `PUT /api/v1/search/records/:id/versions/:versionId/index` でRecord Versionを明示して索引登録する。Recordの読取・書込権限が必要。チャンクはRecord Version ID、Encoder名、チャンク番号で固定し、再登録で重複しない。入力は題名・プレーンテキスト・JSON本文で、最大32,768文字。現行方式 `char-ngram-hash/1` はNFKC正規化後の文字n-gramを256次元へ変換する。外部モデルは不要。

`GET /api/v1/search/hybrid?q=…&mode=candidate|confirmed&limit=…` はRecordに対して、字句一致を優先し、pgvectorの最大コサイン類似度で順位付けする。字句一致または類似度0.5以上が対象。両指標を返すため、既存の字句検索と比較できる。未登録のRecordでも字句一致なら取得可能。現行Record Versionだけを利用し、確定モードでは出典の版と撤回状態を照会時に判定する。ベクトルは厳密比較を使用し、SQLは3秒で打ち切る。

隔離DBで全migration、重複登録、類似度を含む結果、出典訂正直後の除外を確認した。実コーパスでの品質・遅延の比較、索引の自動生成、学習済みEncoderは今後の評価対象。

English. The index binds chunks to a Record Version and encoder. Hybrid Record search reports the literal match and exact pgvector cosine similarity. Confirmed search rechecks provenance at query time. Indexing is explicit and the hash encoder is a comparison baseline.

简体中文。分块绑定记录版本及编码器。混合检索返回字面匹配及 pgvector 精确余弦相似度，已确认模式在查询时复核来源。索引需显式生成，哈希编码器用于基线比较。

## Effective-day search / 指定日に有効な版の検索 / 按生效日检索版本

`GET /api/v1/search/hybrid?q=…&mode=confirmed&as_of=2024-09-30` は、Record版の `metadata.effective_from` 以上、任意の `metadata.effective_until` 未満の版を対象にする。日付は `YYYY-MM-DD`。開始日が不明または日付の形式・値が無効な版は除外する。文書の版ごとに別のRecordとSourceを登録して承認する。現在の `sources:read` と `records:read`、現在の承認、現在有効なSourceピンが必要。撤回・訂正で無効になった出典は、過去日を指定しても返らない。応答には出典ID・版・URLと最大2,000文字のプレーンテキストを含む。これは文書の適用日を検索する方式で、当日にDBが知っていた内容を復元する方式は今後の対象。

With `as_of=YYYY-MM-DD`, confirmed hybrid search returns independently registered editions effective on that day. The immutable Record Version metadata defines the half-open interval `[effective_from, effective_until)`. The end may be omitted. Missing or invalid start dates and invalid end dates are excluded. Historical queries enforce current read scopes, approval and Source pins, and never expose corrected or withdrawn Sources. Results include the source ID, revision, URL and up to 2,000 characters of plain text. The date represents edition applicability. Reconstructing what the database knew on that date is a separate capability.

指定 `as_of=YYYY-MM-DD` 时，已确认的混合检索返回该日适用的独立登记版本。不可变记录版本的元数据定义半开区间 `[effective_from, effective_until)`，结束日可省略。缺少有效开始日或日期无效的版本会被排除。查询要求当前读取权限、审批与有效来源引用。订正或撤回的来源即使指定过去日期也不会返回。结果含来源 ID、版本、URL 和最多 2,000 字符的纯文本。日期表示版本的适用时间。查询数据库当时已掌握的信息属于另一项功能。
