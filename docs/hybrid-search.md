# 版固定チャンクと併用検索 / Versioned chunks and hybrid search / 版本化分块与混合检索

🟢 [Done] `PUT /api/v1/search/records/:id/versions/:versionId/index` でRecord Versionを明示して索引登録する。Recordの読取・書込権限が必要。チャンクはRecord Version ID、Encoder名、チャンク番号で固定し、再登録で重複しない。入力は題名・プレーンテキスト・JSON本文で、最大32,768文字。現行方式 `char-ngram-hash/1` はNFKC正規化後の文字n-gramを256次元へ変換する。外部モデルは不要。

`GET /api/v1/search/hybrid?q=…&mode=candidate|confirmed&limit=…` はRecordの字句一致を優先し、空き枠を最大コサイン類似度で補う。時点指定のある照会は厳密比較、通常の大規模検索はHNSWと検索語を使った候補抽出を行う。字句一致や入力ミス補完は、ベクトル未登録のRecordにも適用する。現行Record Versionだけを利用し、確定モードでは出典の版と撤回状態を照会時に判定する。SQLは3秒で打ち切る。

隔離DBで全migration、重複登録、類似度を含む結果、出典訂正直後の除外を確認した。実コーパスでの品質・遅延の比較、索引の自動生成、学習済みEncoderは今後の評価対象。

English. The index binds chunks to a Record Version and encoder. Hybrid search prioritizes literal matches and fills remaining slots with cosine-ranked results. Date-aware lookups use exact retrieval. Large, current lookups use HNSW and query terms to select candidates and report exact cosine scores for those chunks. Confirmed search rechecks provenance at query time.

简体中文。分块绑定记录版本及编码器。混合检索优先返回字面命中，再按余弦相似度补充结果。带日期的查询使用精确检索；大规模当前查询通过 HNSW 和查询词筛选候选，并返回候选分块的精确余弦分值。已确认模式在查询时复核来源。

For long prose with paragraph breaks, indexing also adds deduplicated paragraph passages. Call the same index endpoint again to add them to an existing version. / 段落区切りがある長文には重複を除いた段落チャンクも登録する。既存版に追加するには同じ索引APIを再度呼ぶ。 / 对有段落边界的长文，建立索引时也会补入去重后的段落分块。再次调用同一接口即可为既有版本补齐。 [Details / 詳細 / 详情](g3-long-passages-2026-12-09.md)

When JSON contains only an exact copy of the plain text, new indexes skip windows starting in that copy. The endpoint reports the number of stored chunks, including existing windows retained on retry. / JSONがプレーンテキストの完全な複製だけの場合、新規索引では複製部分から始まるチャンクを省く。索引APIは、再登録時に保持する既存チャンクを含め、実際に保存済みの件数を返す。 / JSON 仅包含纯文本的完整副本时，新建索引会省略起点位于副本内的分块。接口返回实际保存的分块数，包含重试时保留的原有分块。 [Details / 詳細 / 详情](g3-mirrored-prose-2026-12-10.md)

With additional JSON fields, new indexes skip only windows wholly inside the mirrored value when its serialized location is unique. The windows covering the other fields and the original text remain available. / JSONに他のフィールドがある場合は、複製値の位置を一意に特定できるときに、複製値だけに収まるチャンクを省く。元の本文や固有フィールドを覆うチャンクは索引に含める。 / JSON 含其他字段时，若能唯一确定重复值的位置，仅省略完全落在重复值内的分块。仍为覆盖原文及其他字段的分块建立索引。 [Details / 詳細 / 详情](g3-mixed-prose-2026-12-11.md)

## Typo recovery / 入力ミス補完 / 拼写补全

**English.** If eligible literal hits are empty and the NFKC-normalized query is a single identifier of up to 32 characters with at least five ASCII letters followed by at least three digits, hybrid search tries substrings with one extra character after an input letter. The numeric suffix is matched as supplied and narrows the indexed search. Eligible results in this tier set `typo_match` to true. `lexical_match` identifies literal hits and `similarity` remains the cosine score when available. Remaining slots use vector ranking. Typo candidates follow the same current revision, scope, approval, Source pin, and effective-day checks as other hits.

**日本語。** 適格な字句一致が0件で、NFKC正規化後の検索語がASCII英字5文字以上と後続の数字3文字以上から成る32文字以内の識別子なら、英字の直後に1文字を補った部分文字列を探す。数字の末尾部分を入力どおりに照合し、索引の候補を絞る。この経路の結果には `typo_match: true` を返す。`lexical_match` は字句一致、`similarity` は利用可能な場合のコサイン類似度。残りの枠はベクトルで補う。版・権限・承認・出典固定・適用日の判定は他の候補と同じ。

**简体中文。** 无符合条件的字面命中时，如果 NFKC 规范化后的输入是至多 32 个字符的标识符，且由至少 5 个 ASCII 字母和后续至少 3 个数字组成，则查找在任一字母后多出一个字符的子串。数字后缀按原输入匹配，用于缩小索引候选范围。该类结果返回 `typo_match: true`。 `lexical_match` 表示字面命中，`similarity` 仍表示可用的余弦相似度。剩余位置由向量排序补足。拼写补全采用与其他候选相同的当前版本、权限、批准、来源绑定及生效日检查。

## Effective-day search / 指定日に有効な版の検索 / 按生效日检索版本

`GET /api/v1/search/hybrid?q=…&mode=confirmed&as_of=2024-09-30` は、Record版の `metadata.effective_from` 以上、任意の `metadata.effective_until` 未満の版を対象にする。日付は `YYYY-MM-DD`。開始日が不明または日付の形式・値が無効な版は除外する。文書の版ごとに別のRecordとSourceを登録して承認する。現在の `sources:read` と `records:read`、現在の承認、現在有効なSourceピンが必要。撤回・訂正で無効になった出典は、過去日を指定しても返らない。応答には出典ID・版・URLと最大2,000文字のプレーンテキストを含む。これは文書の適用日を検索する方式で、当日にDBが知っていた内容を復元する方式は今後の対象。

With `as_of=YYYY-MM-DD`, confirmed hybrid search returns independently registered editions effective on that day. The immutable Record Version metadata defines the half-open interval `[effective_from, effective_until)`. The end may be omitted. Missing or invalid start dates and invalid end dates are excluded. Historical queries enforce current read scopes, approval and Source pins, and never expose corrected or withdrawn Sources. Results include the source ID, revision, URL and up to 2,000 characters of plain text. The date represents edition applicability. Reconstructing what the database knew on that date is a separate capability.

指定 `as_of=YYYY-MM-DD` 时，已确认的混合检索返回该日适用的独立登记版本。不可变记录版本的元数据定义半开区间 `[effective_from, effective_until)`，结束日可省略。缺少有效开始日或日期无效的版本会被排除。查询要求当前读取权限、审批与有效来源引用。订正或撤回的来源即使指定过去日期也不会返回。结果含来源 ID、版本、URL 和最多 2,000 字符的纯文本。日期表示版本的适用时间。查询数据库当时已掌握的信息属于另一项功能。

### Edition boundary / 版の切替日 / 版本切换日

**English.** When a question specifies an edition change, pass `edition_boundary=YYYY-MM-DD` together with `as_of` in confirmed mode. Eligible versions must start or end on the named boundary and be effective on the requested day. A version ending on the boundary is excluded on that day. The boundary is echoed in response metadata. Vector fallback can rank all indexed chunks of eligible editions up to the result limit, even if their cosine score is negative. It stays inside the boundary scope when there are no matches.

**日本語。** 質問が版の切替日を指定している場合は、確定モードで `as_of` と `edition_boundary=YYYY-MM-DD` を指定する。切替日に開始または終了し、照会日に適用される版を対象にする。切替日に終了する版は当日から除外される。応答のメタデータには切替日を返す。ベクトル補完では適格な版の索引チャンクをコサイン類似度が負の場合も比較し、件数上限を適用する。一致がない場合も切替日の範囲を広げない。

**简体中文。** 问题明确指定换版日期时，在已确认模式中同时传入 `as_of` 和 `edition_boundary=YYYY-MM-DD`。仅检索在指定切换日开始或结束，且在查询日期有效的版本。在切换日结束的版本当日已失效。响应的元数据中会返回切换日。向量补充会对合格版本的已索引分块排序，允许负余弦分数，并遵守结果上限。无匹配时也不会扩大切换日范围。

### Edition series / 版系列 / 版本系列

**English.** To search registered operating-note editions when the cutoff is unknown, use confirmed mode with `as_of=YYYY-MM-DD&edition_scope=series`. Set `metadata.edition_series` on each immutable Record version to the same nonblank string for editions of one procedure. Use distinct identifiers for different procedures that share a cutoff. The response returns `edition_series` on each result and `edition_scope` in metadata. Adding `edition_boundary` restricts results to registered editions on that boundary. The existing effective interval, approval, Source pin, current scopes and limit apply to both options. This API ranks Records and leaves answer selection to the caller.

**日本語。** 切替日が不明な運用メモを探す場合は、確定モードで `as_of=YYYY-MM-DD&edition_scope=series` を指定する。同じ手順の各Record版に、共通の空でない文字列を `metadata.edition_series` として登録する。切替日が同じでも、別の手順には異なる識別子を使う。各結果に `edition_series`、応答メタデータに `edition_scope` が返る。`edition_boundary` を併用すると、指定の切替日に該当する登録済みの版に絞る。適用期間、承認、Sourceの版、現在の権限と上限の条件は両方に適用される。APIはRecordの検索順位を返し、回答の選択は呼び出し側が行う。

**简体中文。** 切换日未知时，可在已确认模式下使用 `as_of=YYYY-MM-DD&edition_scope=series` 查询已登记的操作说明版本。同一操作流程各不可变 Record 版本的 `metadata.edition_series` 应为相同的非空字符串，同日切换的不同流程应使用不同标识。每条结果返回 `edition_series`，响应元数据返回 `edition_scope`。同时使用 `edition_boundary` 则限定到该切换日的已登记版本。两种选项均受有效期、当前审批、来源绑定、现有权限及条数上限约束。API 返回记录排名，答案由调用方选择。

### Overlapping editions / 適用期間が重なる版 / 有效期重叠的版本

**English.** After choosing a series, call `GET /api/v1/search/editions?edition_series=…&as_of=YYYY-MM-DD&limit=10` before generation. This lookup checks current approval, current Source pins and read scopes against the effective day and reads the selected series without using the search score, index or edition boundary. Store a reviewed `metadata.edition_assertion` with a `key` for a policy field that takes one value and a canonical string `value`. If effective editions assign different values to the same key, the response sets `meta.answer_guard.reason` to `conflicting_evidence`. Its `edition_conflicts` references Record IDs for each value in `data`, whose entries carry the pinned Record Version and Source revision. Pass the guard and the same response evidence to `runAnswerFlow` to cite the editions without dispatching generation. If an overlap lacks comparable assertions, or the result is truncated without a demonstrated conflict, the guard returns `incomplete_evidence`.

**日本語。** 版系列を選んだ後、生成前に `GET /api/v1/search/editions?edition_series=…&as_of=YYYY-MM-DD&limit=10` を呼ぶ。検索順位・索引・切替日を使わず、照会日の適用期間と現在の承認・Source版・読取権限から、有効な版を取得する。単一の値を取る方針項目を `key`、比較用の文字列を `value` として、レビューした `metadata.edition_assertion` を登録する。同じ項目の値が食い違う場合、`meta.answer_guard.reason` は `conflicting_evidence` となる。`edition_conflicts` には値ごとに `data` 内のRecord IDが入り、各Recordには固定されたRecord版とSource版が含まれる。同じ応答の判定と根拠を `runAnswerFlow` に渡せば、モデルを呼ばずに該当する版を引用できる。重複する版に比較用の記録がない場合や、件数上限で切れて取得分から矛盾を確認できない場合は `incomplete_evidence` で保留する。

**简体中文。** 确定系列后，在生成前调用 `GET /api/v1/search/editions?edition_series=…&as_of=YYYY-MM-DD&limit=10`。该接口根据查询日的有效期及当前审批、来源绑定与读取权限直接获取有效版本，无需使用搜索排名、索引或切换日。经审核的 `metadata.edition_assertion` 使用 `key` 表示只取一个值的策略字段，`value` 表示用于比较的规范字符串。同一字段在有效版本中的值不一致时，`meta.answer_guard.reason` 为 `conflicting_evidence`。`edition_conflicts` 按值引用 `data` 中的 Record ID，对应数据包含固定的记录版本和来源版本。将同一响应的判定及证据传给 `runAnswerFlow`，即可不调用模型而呈现相关版本。重叠版本缺少比较字段，或结果被截断且已取得部分无法证实冲突时，判定为 `incomplete_evidence`。

`edition_context_ids` lists the evidence for an allowed generation. Versions with identical assertions and excerpts share one model input. / 生成可能な場合は `edition_context_ids` にモデルへ渡す根拠を返す。比較項目・値と抜粋が同一の版は入力を1件にまとめる。 / 允许生成时，`edition_context_ids` 列出发送给模型的证据，断言及摘录相同的版本只输入一条。

### Prose assertions / 自由記述の方針項目 / 自由文本中的策略断言

**English.** Add `assertion_key=request-timeout`, `maximum-retries`, or `automatic-retry` to the edition lookup to compare a named setting in English, Japanese or Simplified Chinese. The lookup uses a reviewed assertion for the same key first. Otherwise it recognizes explicit prose declarations and normalizes durations to whole milliseconds, retry counts to integers, and automatic retry to `enabled` or `disabled`. The response exposes the origin as `reviewed` or `prose`. Illustrative, conditional, ambiguous or capped excerpts can leave the setting unresolved. The guard holds when required values cannot be determined, and cites both current editions when a mismatch is established. The rules cover the three named settings and their supported phrasing.

**日本語。** 版系列APIに `assertion_key=request-timeout`、`maximum-retries`、または `automatic-retry` を指定すると、英語・日本語・簡体字中国語の自由記述から対象項目を比較する。同じ項目のレビュー済み記録があれば優先する。明示的な記述は、時間を整数ミリ秒、再試行回数を整数、自動再試行を `enabled` または `disabled` にそろえる。根拠の種別は `reviewed` または `prose` で返す。例示・条件付き・曖昧な記述、上限で切れた抜粋などから値を確定できない場合は保留し、食い違いを確認した場合は両方の有効版を引用する。対象はこの三項目と対応する記述形式である。

**简体中文。** 在版本系列查询中指定 `assertion_key=request-timeout`、`maximum-retries` 或 `automatic-retry`，可比较英语、日语和简体中文的对应设置。优先使用同字段已审核的断言，否则从明确的文本声明中提取，将时长统一为整数毫秒、重试次数统一为整数、自动重试统一为 `enabled` 或 `disabled`。响应标记来源为 `reviewed` 或 `prose`。遇到示例、条件、歧义或截断片段而无法确定值时保留回答，确认冲突时引用两份当前有效的版本。规则覆盖上述三项设置及其支持的表述。

### Exact procedure scope / 手順IDによる検索範囲 / 按操作流程标识限定检索

**English.** When a request is bound to a known procedure, pass its stable `procedure_id` to confirmed hybrid search with `as_of`. Register the same string in `metadata.procedure_id` on the procedure's reviewed Records and successors. The filter applies to literal, typo and vector candidates before the result limit. Current approval, source pin, effective interval and both read scopes apply. If there is no eligible evidence, the API returns an empty array and an `insufficient_evidence` answer guard. Forward that guard to the answer flow to abstain without generation. The caller supplies the procedure ID from its catalog or workflow. Broader unscoped retrieval remains available for discovery.

**日本語。** 問い合わせの手順が特定済みなら、確定併用検索に安定した `procedure_id` と `as_of` を渡す。レビュー対象のRecordや後継版には、同じ文字列を `metadata.procedure_id` に登録する。字句一致・入力ミス補完・ベクトル補完のすべてで、件数上限を適用する前にIDを照合する。現在の承認、Sourceの版、指定日の適用期間、両方の読取権限も確認する。適格な根拠がなければ空配列と `insufficient_evidence` の判定を返す。呼び出し側はこの判定で、モデルを呼ばずに回答を保留できる。手順IDは呼び出し側の手順表や業務フローから渡す。手順を探す段階では範囲指定のない検索も使える。

**简体中文。** 查询已绑定已知操作流程时，在已确认混合检索中传入稳定的 `procedure_id` 与 `as_of`。将同一字符串登记到该流程的已审核 Record 及后继版本的 `metadata.procedure_id`。在应用条数上限前，对字面、拼写补全与向量候选均限定流程，并检查当前审核、来源绑定、生效范围及两种读取权限。没有合格证据时，接口返回空数组及 `insufficient_evidence` 判定，调用方可直接保留回答而无需调用模型。流程 ID 由调用方的目录或业务流程提供。发现未知流程时可使用未指定范围的搜索。

**English.** Confirmed hybrid results with `as_of` return the procedure ID of eligible Records when registered. Once a procedure is selected, read its eligible Records using `GET /api/v1/search/editions?procedure_id=…&as_of=YYYY-MM-DD&limit=10`. Supply one of `procedure_id` and `edition_series`. The procedure lookup uses the same applicability, current-Source and read-scope checks and includes eligible counterevidence outside the ranked results. Consume the returned answer guard before generation. Confirmed conflicting assertions hold with citations for each value. If the lookup is truncated and the returned subset cannot establish a conflict, it holds as incomplete evidence.

**日本語。** `as_of` を使う確定併用検索は、適格なRecordに登録済みの手順IDを返す。手順の選択後は `GET /api/v1/search/editions?procedure_id=…&as_of=YYYY-MM-DD&limit=10` で適格な根拠を直接取得する。`procedure_id` と `edition_series` のどちらか一方を指定する。適用期間、現行Source版と権限を同じ条件で確認するため、順位外の適格な反証も取得できる。生成前に応答の判定を使い、レビュー済みの記録に矛盾があれば値ごとの出典を付けて保留する。件数上限で切れ、取得分で矛盾を確認できない場合は根拠不足として保留する。

**简体中文。** 带 `as_of` 的已确认混合检索会为已登记的合格 Record 返回流程 ID。确定流程后，通过 `GET /api/v1/search/editions?procedure_id=…&as_of=YYYY-MM-DD&limit=10` 直接读取该流程的有效证据。`procedure_id` 和 `edition_series` 只能指定一项。查询继续核对有效期、现行来源版本及权限，可以取得排名之外的有效反证。生成前应用返回的判定。已审核的断言发生冲突时，保留回答并附上各取值的来源。如果条数上限导致截断，且返回部分无法证实冲突，则因证据不完整而保留。

## G3 missing-character load test / G3 文字欠落の負荷試験 / G3 缺字负载测试

2026-12-04 · PostgreSQL 16.16, 20 concurrent clients / 20並行 / 20 并发

| Records / レコード数 / 记录数 | Lexical p95 / 字句 / 字面 | Hybrid p95 with literal hit / 字句一致あり / 有字面命中 | Missing-character p95 / 文字欠落 / 缺字 | Target in top 10 / 上位10件命中 / 前十命中 | Missing-character timeouts / 文字欠落のタイムアウト / 缺字查询超时 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 4,906 ms | 4,816 ms | 2,084 ms | 20/20 | 0/20 |
| 100,000 | 350 ms | 456 ms | 2,265 ms | 20/20 | 0/20 |

**English.** The earlier run of this fixture used vector fallback for a single missing character and hit 0/20 targets at 3,902 ms p95. The new path uses LIKE predicates with one internal wildcard against the existing lexical index expression. Broader whole-word similarity and regular-expression candidates each timed out on all 20 requests during development. At 100,000 Records the final approach excluded the corrected revision from both search paths while one old chunk was still indexed. Across the 10,000- and 100,000-Record runs, revalidation started 258–278 ms after enqueueing and the replacement vectors were observed 99–159 ms after correction. Each scale used one correction. Exact-query p95 met the 500 ms development target at 100,000 Records but both paths exceeded it in the separate 10,000-Record run, where one exact hybrid request also timed out. The local timings vary across runs. Mixed-script typos, general vector quality, and job/correction lag percentiles remain open. [Prior run](g3-search-retest-2026-12-04.md)

**日本語。** 同じ合成データの前回試験では、1文字欠落の照会をベクトルで補完し、上位10件命中は0/20件、p95は3,902 msだった。今回は既存の字句索引と同じ式に対し、途中1文字をワイルドカードとするLIKE条件を使った。開発中に試した単語類似度と正規表現は、それぞれ20件すべてがタイムアウトした。10万件の最終方式では、旧チャンクが1件残る状態で両検索から旧版を除外した。1万件と10万件の再検証開始待ちは258〜278 ms、訂正から新版ベクトルの確認までは99〜159 msだった。訂正は各規模1回。字句検索と字句一致ありの併用検索は10万件で開発目標のp95 500 msを満たした。別に実行した1万件では両方が目標を超え、併用検索は1件がタイムアウトした。遅延にはローカル実行間のばらつきがある。多言語の入力ミス、汎用ベクトル補完の品質、Job待ちと訂正追従の分位値は引き続き検証する。[前回試験](g3-search-retest-2026-12-04.md)

**简体中文。** 此前在同样的合成数据中使用向量补充处理缺一个字符的查询，前十命中为 0/20，p95 为 3,902 毫秒。本次在现有字面索引表达式上使用含一个内部通配符的 LIKE 条件。开发中的整词相似度及正则表达式候选方案各有 20/20 次超时。最终方案在十万条记录下，当旧分块仍有一条在索引中时，两条检索路径均排除了更正前的版本。在一万和十万条记录的试验中，再验证入队后 258–278 毫秒开始，更正后 99–159 毫秒观察到新版向量，每个规模只进行一次更正。两条精确查询路径在十万条时都达到 p95 500 毫秒的开发目标，在独立运行的一万条试验中则均超出目标，且混合检索有一次超时。本地时延存在运行间波动。多语言拼写错误、通用向量补充质量及任务等待和更正传播分位数仍待验证。[上次试验](g3-search-retest-2026-12-04.md)

[Reproduction commands / 再現コマンド / 复现命令](g3-search-load-2026-12-04.md#reproduce--再実行--复现)

## Exact vector fallback / 厳密ベクトル補完 / 精确向量补充

2026-12-05 · 100,000 Records, 20 concurrent clients / 10万件・20並行 / 十万条、20 并发

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After / 変更後 / 修改后 |
| --- | ---: | ---: |
| Vector-only p95 / ベクトルのみのp95 / 纯向量 p95 | 3,512 ms | 553 ms |
| HTTP 200 | 20/20 | 20/20 |
| Target in top 10 / 上位10件命中 / 前十命中 | 0/20 | 0/20 |

**English.** Filter chunks below the cosine cutoff before computing maximum similarity per version. Check current Record, approval, and Source and effective-day eligibility before applying the result limit. The paired local runs used the same synthetic two-term queries and exercise a workload with few qualifying chunks. Search timings come from one run per version. The baseline completed the search phase but later failed a separate Worker assertion, returning 11 of 12 verified Relations to candidate status. Verification used the API clock while the enqueue timestamp came from PostgreSQL. Both now use the database clock. After the changes, the Worker returned all 12 Relations to candidate and the obsolete-version count was zero. The fix applies to new verification writes. Historical jobs were not backfilled. Integration tests covered max cosine, below-threshold chunks, stale and withdrawn sources, and effective-day retrieval.

**日本語。** 版ごとの最大コサイン類似度を集計する前に、しきい値未満のチャンクを除く。現行Record・承認・Source・適用日の条件を満たす版から上位件数を選ぶ。前後各1回のローカル試験では、合成の2語照会で基準を満たすチャンクが少ない場合を測った。変更前は検索計測後、再検証Workerが検証済みRelationを12件中11件しか候補に戻さず、試験が失敗した。検証時刻はAPI、Job登録時刻はPostgreSQLで記録していたため、両方をDBの時計にそろえた。修正後は12件すべてが候補に戻り、旧版返却は0件だった。時刻修正は新規の検証操作に適用し、過去のJobは再処理していない。統合試験では最大コサイン、しきい値未満の除外、訂正・撤回、適用日検索も確認した。

**简体中文。** 按版本聚合最大余弦相似度前，先排除低于阈值的分块。应用结果数上限之前，检查当前记录、审批状态、来源及生效日条件。修改前后各运行一次本地试验，使用相同的合成双词查询，符合阈值的分块较少。修改前的搜索阶段完成，但 Worker 只将 12 个已验证关系中的 11 个恢复为候选，导致后续断言失败。验证时间原由 API 记录，入队时间由 PostgreSQL 记录，现统一使用数据库时钟。修正后 12 个关系均恢复为候选，旧版返回数为零。时钟修正适用于新的验证操作，历史任务未补跑。集成测试验证了最大余弦值、阈值过滤、来源更正和撤回，以及生效日查询。

## Indexed procedure and series scope / 手順・版系列の索引 / 规程与版本系列索引

2026-12-09 · 100,000 Records · 20 concurrent clients

| Search p95 / 検索p95 / 检索 p95 | Before / 変更前 / 修改前 | After 1 / 変更後1回目 / 修改后第1轮 | After 2 / 変更後2回目 / 修改后第2轮 |
| --- | ---: | ---: | ---: |
| Exact procedure / 手順の完全一致 / 规程精确匹配 | 340.8 ms | 33.7 ms | 31.4 ms |
| Exact edition series / 版系列の完全一致 / 版本系列精确匹配 | 179.4 ms | 152.1 ms | 14.3 ms |
| Procedure-scoped vector fallback / 手順指定のベクトル補完 / 规程内向量补充 | 341.2 ms | 29.3 ms | 28.4 ms |

**English.** Migration `0038` adds partial hash indexes on procedure ID and edition series for current versions with a pinned Source. Hybrid search applies the known procedure to literal and typo candidates before ranking. It retains exact cosine scoring, approval and Source revision checks, and the effective-date window. The migration builds the indexes inside the normal migration transaction and can block writes during the build.

**日本語。** マイグレーション `0038` は、Sourceを固定した現行版の手順IDと版系列に部分ハッシュ索引を追加する。併用検索では既知の手順を字句・入力ミスの候補にも先に適用する。厳密なコサイン採点、承認・Source版の確認、適用期間の条件は維持する。通常の移行トランザクションで索引を作成するため、作成中は書き込みが待たされる場合がある。

**简体中文。** 迁移 `0038` 为固定了来源的当前版本添加规程 ID 与版本系列的部分哈希索引。混合检索在排序前将已知规程约束应用于字面命中及输入纠错候选。保留精确余弦评分、审核状态和来源版本检查及生效时段条件。索引在常规迁移事务中构建，构建期间写入可能等待。

**English.** The local PostgreSQL 16.16 fixture used 20,000 scopes with five Records each and one vector chunk per Record. Four editions per scope were effective, and the fifth had expired. English, Japanese and Simplified Chinese query templates routed to vector fallback without literal or typo matches. In all three runs each path returned the full expected edition set on 100/100 requests. After the Source correction, each path returned zero obsolete editions while all 100,000 old chunks remained. The measurements use a sparse synthetic scope with three text templates. Series p95 varied between repeats. Workloads without a known scope and Worker or index catch-up time were outside this measurement.

**日本語。** ローカルのPostgreSQL 16.16で、2万の範囲に各5件、各Recordに1チャンクを用意した。各範囲で4版が指定日に有効、1版が期間外となる。英語・日本語・簡体字中国語のベクトル照会は字句・入力ミス補完に一致しない条件とした。全3回、各経路100/100照会で期待する有効版の集合を取得した。Source訂正後、旧チャンク10万件が残る間も各経路で旧版返却は0件だった。合成データは3種類の本文と少数件ずつの範囲に限られ、版系列のp95は反復間でばらついた。範囲指定のない検索とWorker・索引の追従時間は今回の計測対象外。

**简体中文。** 在本地 PostgreSQL 16.16 中构建 20,000 个范围，每组 5 条记录，每条有一个向量块。每组 4 版在查询日有效，另 1 版已过期。英语、日语和简体中文模板触发向量补充，避开字面及输入纠错命中。三轮测试中，各路径 100/100 次请求均返回完整的预期有效版本集合。来源更正后，旧向量块仍有 100,000 个，各路径返回旧版均为零。语料是三种文本模板构成的小范围合成数据，版本系列 p95 在两次复测间有波动。本次未测无范围搜索、Worker 或索引的追赶时间。

Run on an isolated, migrated database with the integration administrator and Redis available. / 移行済みで試験用管理者とRedisを用意した隔離DBで実行する。 / 在已迁移、且具备测试管理员和 Redis 的隔离数据库上运行。

```sh
RUN_G3_SCOPED_SEARCH_LOAD=1 G3_LOAD_SCALE=100000 bun test apps/api/tests/g3-scoped-search-load.integration.test.js
```

## Unscoped vector fallback / 範囲指定なしのベクトル補完 / 无范围向量补充

2026-12-09 · 100,000 Records · 20 concurrent clients

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After 1 / 変更後1回目 / 修改后第1轮 | After 2 / 変更後2回目 / 修改后第2轮 |
| --- | ---: | ---: | ---: |
| p50 | 273.6 ms | 28.4 ms | 25.3 ms |
| p95 | 438.0 ms | 58.9 ms | 50.4 ms |
| Top-10 hit / 上位10件の命中 / 前十命中 | 50/84 | 79/84 | 79/84 |
| English / 英語 / 英语 | 28/28 | 28/28 | 28/28 |
| Japanese / 日本語 / 日语 | 11/28 | 23/28 | 23/28 |
| Simplified Chinese / 簡体字中国語 / 简体中文 | 11/28 | 28/28 | 28/28 |
| Negative queries with hits / 正解なしで結果あり / 无答案但返回结果 | 6/16 | 6/16 | 6/16 |
| HTTP 503 | 0/100 | 0/100 | 0/100 |
| Obsolete versions after correction / 訂正後の旧版返却 / 更正后返回旧版 | 0/20 | 0/20 | 0/20 |

**English.** For current queries with room after literal and typo matches, extract an approximate nearest-chunk pool through HNSW, plus candidates from up to 128 eligible versions that contain an intact query term. Score those candidates with exact cosine similarity, aggregate the best score per version and keep the existing eligibility checks. The normal similarity cutoff is 0.5. For multi-term queries the cutoff is 0.3 if the chunk contains an intact qualifying term, consisting of at least five ASCII identifier characters starting with a letter or at least three Han or kana characters. The candidate pool from HNSW is capped at `max(64, 8 × limit)`. Searches with at most 128 chunks for the active encoder or an explicit date keep exact retrieval. Migration `0039` builds the HNSW index in a transaction and can delay writes to the chunk table during the build.

**日本語。** 現在の検索で字句・入力ミス候補の後に空きがあれば、HNSWで近傍チャンクを取り、完全に一致する検索語を含む有効版を最大128件追加する。候補チャンクを厳密なコサイン類似度で採点し、版ごとの最高点を使う。有効性の判定は従来どおり。しきい値は原則0.5で、複数語のうち英字で始まる5文字以上のASCII識別子、または漢字・かな3文字以上の完全一致語がチャンクにある場合は0.3とする。HNSWの取得候補数は `max(64, 8 × limit)` が上限。使用中のエンコーダのチャンクが128件以下の場合と、適用日を指定した場合は厳密検索を使う。マイグレーション `0039` はトランザクション内でHNSWを構築するため、構築中はチャンクへの書き込みが待たされる場合がある。

**简体中文。** 当前查询在字面及纠错命中后仍有空位时，用 HNSW 取得近邻分块，再补充最多 128 个含完整查询词的有效版本。按精确余弦相似度为候选分块评分，按版本取最高分，并沿用资格校验。通常阈值为 0.5；多词查询中，分块若含一个完整匹配的有效词项，阈值降为 0.3。有效词项为字母开头、至少 5 字符的 ASCII 标识符，或至少 3 个汉字或假名。HNSW 候选上限为 `max(64, 8 × limit)`。当前编码器的分块不超过 128 个或显式指定日期时，使用精确检索。迁移 `0039` 在事务中构建 HNSW，构建期间分块表写入可能等待。

**English.** The fixture uses 12 synthetic target Records and 768 distractor templates for the other 99,988 Records, with one chunk per Record. It repeats 24 positive query variants with spelling or wording changes and three no-answer variants. Each positive variant keeps an intact term. The HNSW-only prototype had zero target hits on this skewed fixture, which is why the final query includes the term-matched candidates. The combined method still missed one Japanese variant five times, and the six no-answer responses with hits persisted. These measurements do not establish recall for questions with no intact term. After correcting the shared Source, all 12 old target chunks were still present during 20 successful concurrent probes, and none of those versions returned. The exact cosine controls for G2 used the same persisted embeddings, and the G2 retrieval lifecycle and manual-corpus tests passed.

**日本語。** 合成対象12件と、768種類のテンプレートから作った紛らわしいRecord 99,988件を各1チャンクで用意した。表記揺れ・誤記のある24通りの正解あり照会と、正解のない3通りの照会を反復した。正解あり照会には完全一致する検索語が少なくとも一つある。この偏りのあるデータではHNSWだけの試作は命中0件だったため、検索語で選んだ候補を併用した。改善後も日本語1通りの5照会が未命中で、正解なしの6照会に結果が返った。完全一致語がない照会の命中率は未測定。共通Sourceの訂正後、旧チャンク12件が残ったまま20並行の照会がすべて成功し、旧版は返らなかった。G2の厳密コサイン対照は同じ保存ベクトルを使い、訂正・撤回と実文書の検索試験が通過した。

**简体中文。** 语料含 12 条合成目标记录，其余 99,988 条使用 768 种干扰模板，每条记录一个分块。重复执行 24 种含拼写或措辞变化的有答案查询，以及 3 种无答案查询。有答案查询至少保留一个完整词项。在这种偏斜分布下，仅使用 HNSW 的原型没有命中目标，因此最终查询也纳入匹配词项的候选。改进后仍有一种日语查询的 5 次执行未命中，有 6 次无答案查询返回了结果。无完整词项的查询命中率尚未测量。更正共享来源后，12 个旧分块仍在，20 次并发查询均成功，旧版返回为零。G2 的精确余弦对照沿用相同的已存向量，生命周期和实际手册检索测试通过。

Use the benchmark on the pre-change and migrated versions in isolated databases with an integration administrator and Redis. / 変更前と移行済みの版それぞれで、試験用管理者とRedisを用意した隔離DBを使う。 / 使用具备测试管理员和 Redis 的隔离数据库，分别运行修改前及迁移后的版本。

```sh
RUN_G3_UNSCOPED_VECTOR_LOAD=1 bun test apps/api/tests/g3-unscoped-vector-load.integration.test.js
```

[pgvector index ordering and scan limits](https://github.com/pgvector/pgvector/tree/v0.8.7#hnsw)

## Manual search with no intact terms / 完全一致語のない実文書検索 / 无完整词项的实文档搜索

2026-12-09 · 100,000 Records · 20 concurrent clients

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After 1 / 変更後1回目 / 修改后第1轮 | After 2 / 変更後2回目 / 修改后第2轮 |
| --- | ---: | ---: | ---: |
| Top-ten hits with no intact term / 完全一致語なしの上位10件命中 / 无完整词项的前十命中 | 0/72 | 72/72 | 72/72 |
| No-answer queries with hits / 正解なしの誤ヒット / 无答案误命中 | 16/48 | 0/48 | 0/48 |
| Steady search p95 / 平常時検索p95 / 稳态检索 p95 | 47.2 ms | 61.1 ms | 82.6 ms |
| Search p95 during correction / 訂正中の検索p95 / 更正期间检索 p95 | 32.1 ms | 49.4 ms | 112.0 ms |
| Positive discovery hits during correction / 訂正中の正解あり照会の命中 / 更正期间的有答案命中 | 0/115 | 46/64 | 55/75 |
| Obsolete versions in guarded probes / 訂正後の旧版返却 / 提交更正后返回旧版 | 0/324 | 0/188 | 0/219 |
| Indexed replacements retrieved / 新版の検索確認 / 检索到的新版本 | 2/3 | 3/3 | 3/3 |
| Index request to visibility / 索引登録から検索可能まで / 建索引请求至可检索 | 28.9–57.6 ms | 54.1–87.5 ms | 86.3–162.9 ms |
| Correction commit to visibility / 訂正コミットから新版取得まで / 提交更正至新版可检索 | 192.9–215.8 ms | 298.5–341.3 ms | 470.2–649.1 ms |

**English.** Current search adds candidates that contain two exact fragments of a noisy query. For multiple words, the fragments must come from different words. For one sufficiently long word, they must come from different, nonoverlapping parts. The trigram index finds possible Record versions, and exact cosine scoring checks the same pair again within a chunk. With such fragment pairs available, a hash-vector score alone cannot qualify a result. The full-word path remains available. Fragment pairs usually require cosine ≥ 0.25. Two three-character fragments from separate Han or kana terms of at most six characters qualify at ≥ 0.15. The historical path retains exact retrieval.

**日本語。** 通常検索で入力に完全一致しない語がある場合、検索語から切り出した2つの断片が一致する版を候補に加える。複数語なら異なる語から、十分に長い1語なら互いに重ならない位置から取る。トライグラム索引で候補を絞り、同じチャンク内で2断片の一致を再確認して厳密コサインで採点する。断片を抽出できる照会は、ハッシュベクトルの値だけでは採用しない。完全一致語を使う既存の経路も利用できる。断片経路の類似度は原則0.25以上で、漢字・かなが6文字以内の別々の2語から3文字ずつ一致する場合は0.15以上。適用日を指定した検索は厳密比較を維持する。

**简体中文。** 当前搜索将同时匹配两个精确字符片段的版本加入候选。多词查询中的两个片段必须来自不同词项；单个足够长的词项则要求片段在该词项中互不重叠。先用三元组索引筛选候选，再在同一个分块中验证两个片段并计算精确余弦分数。查询可生成片段对时，仅凭哈希向量分数无法入选。完整词项匹配路径仍可用。片段匹配通常要求余弦值至少 0.25；来自两个各不超过六字的汉字或假名词项、各匹配三个字时，阈值为 0.15。指定生效日的查询继续使用精确检索。

**English.** The benchmark uses nine short MDN reference excerpts for three browser operations across English, Japanese and Simplified Chinese. The other 99,991 Records are synthetic distractors generated from 768 templates. Each of nine positive and six no-answer variants is used eight times in the steady phase. No complete term of any positive query occurs in the corpus. A hit means the expected operation appears in the top ten. A false hit means a no-answer query returns any result. The same 20 readers remain active while three Sources are corrected, repinned, approved and indexed via the API. Correction probes start after the Source update has committed and verify that the old chunks still exist. Index-to-visible time runs from the explicit index request to the first successful retrieval of the new version.

**日本語。** 英語・日本語・簡体字中国語のMDN公式リファレンスから、3つのブラウザー操作について計9箇所を抜粋した。残る99,991件は768種類のテンプレートから生成した合成の妨害文書。平常時は正解あり9種類・正解なし6種類を各8回照会した。正解あり照会の完全な語は一つもコーパスに現れない。期待する操作が上位10件にあれば命中、正解なしの照会に何か返れば誤ヒットと数えた。20並行の照会を続けながら、3つのSourceを訂正し、Recordの出典を固定し直して承認した後、APIで索引を登録した。訂正のコミット後に旧チャンクの残存と旧版の除外を確認した。索引追従時間は、明示的な索引登録リクエストから新版を検索できるまで。

**简体中文。** 从英语、日语和简体中文的 MDN 参考手册中，抽取三种浏览器操作的九段真实摘录。其余 99,991 条为根据 768 个模板生成的合成干扰记录。在稳态阶段，九种有答案查询和六种无答案查询各执行八次。任何有答案查询的完整词项均未出现在语料中。预期操作出现在前十即记为命中，无答案查询返回任何结果即记为误命中。20 个并发读者持续查询，同时通过 API 更正三个来源、重新绑定来源、批准并建立索引。来源更新提交后，验证旧分块仍存在且旧版已被排除。索引可见延迟从显式索引请求发出算至新版首次被检索到。

**English.** Each improved run hit 24/24 per language. The baseline failed to retrieve the Chinese replacement within ten probes, so its visibility ranges cover two observed replacements. The correction workload has a variable request count and includes the window in which a corrected operation can have no eligible replacement. All search requests succeeded. The p95 rose with the extra matching work. These results measure a small set of manual excerpts with repeated workload and three corrections per run. Independent relevance evaluation and a longer operational workload remain open.

**日本語。** 改善後は両試行とも各言語24/24で命中した。変更前は簡体字中国語の新版を10回の照会で取得できず、追従時間の範囲は観測できた2件分。訂正中の照会数は訂正の所要時間に応じて変わり、有効な新版がまだない期間を含む。検索リクエストは全件成功し、照合を追加した結果、p95は上昇した。少数の実文書抜粋を反復し、各試行で3件を訂正した結果であり、独立した関連性評価と長時間の運用負荷試験は残る。

**简体中文。** 改进后的两轮测试中，每种语言均命中 24/24。修改前，简体中文新版在十次探测中未被检索到，因此修改前的延迟范围仅涵盖已观测的两个新版。更正期间的请求数随更正用时而变化，包含尚无合格新版的时间段。所有检索请求均成功。新增匹配计算后，p95 有所上升。本结果基于少量真实摘录的重复查询，每轮三次更正，独立相关性评估及更长的运行负载测试仍待完成。

The short reference extracts are by Mozilla Contributors, used under CC BY-SA 2.5 with inline formatting removed and some material omitted. / 参考文書の抜粋はMozilla Contributorsによるもので、書式と一部の記述を省略し、CC BY-SA 2.5に基づき利用する。 / 参考摘录由 Mozilla Contributors 编写，移除了行内格式及部分文字，按 CC BY-SA 2.5 使用。 [Sources / 出典 / 来源](../apps/api/tests/support/g3-manual-vector-development-sources.json) · [MDN attribution and license](https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license)

```sh
RUN_G3_MANUAL_VECTOR_LOAD=1 bun test apps/api/tests/g3-manual-vector-overlap.integration.test.js
```

## Natural queries during repeated corrections / 自然な照会と連続訂正 / 自然查询与连续更正

2026-12-09 · 100,000 Records · 20 concurrent clients

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After 1 / 変更後1回目 / 修改后第1轮 | After 2 / 変更後2回目 / 修改后第2轮 |
| --- | ---: | ---: | ---: |
| Top-ten hits / 上位10件命中 / 前十命中 | 117/192 | 144/192 | 144/192 |
| English / 英語 / 英语 | 37/64 | 64/64 | 64/64 |
| Japanese / 日本語 / 日语 | 48/64 | 48/64 | 48/64 |
| Simplified Chinese / 簡体字中国語 / 简体中文 | 32/64 | 32/64 | 32/64 |
| No-answer queries with results / 正解なしの誤ヒット / 无答案误命中 | 11/72 | 0/72 | 0/72 |
| Steady search p95 / 平常時検索p95 / 稳态检索 p95 | 2,145.5 ms | 385.8 ms | 105.0 ms |
| Steady HTTP errors / 平常時HTTPエラー / 稳态 HTTP 错误 | 20/264 | 0/264 | 0/264 |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 406.3 ms | 100.8 ms | 128.7 ms |
| Index request duration p95 / 索引登録APIのp95 / 索引 API p95 | 321.8 ms | 10.6 ms | 13.2 ms |
| Index request to visibility p95 / 索引登録から新版取得までのp95 / 索引请求至新版可检索 p95 | 569.2 ms | 109.6 ms | 194.3 ms |
| Replacements retrieved / 新版取得 / 检索到新版 | 12/12 | 12/12 | 12/12 |
| Obsolete versions in guarded probes / コミット後の旧版返却 / 更正提交后返回旧版 | 0/1,246 | 0/1,281 | 0/1,247 |

**English.** Search latency covers successful responses including connection waits. Errors count in the hit-rate denominators and are reported separately. Timing varied between the repeated runs. During the correction waves all queries succeeded, and each old chunk was still present at the pre-index exclusion check. The observed quality gain came from English. The lower Japanese and Simplified Chinese hit rates remain open. The fixture is a separate set of source pages from earlier work and was used to guide this implementation. It represents seconds of local load and a small number of real sources.

**日本語。** 検索遅延はプールの待ち時間を含む成功応答から集計した。エラーは命中率の分母に含め、件数も別に示した。反復間で速度にばらつきがあった。訂正4波の最中は全照会が成功し、索引更新前の確認では各旧チャンクが残っていた。今回の命中改善は英語で確認でき、日本語・簡体字中国語の未命中が残る。出典は前回の試験と独立し、照会セットは今回の実装改善に使用した。少数の実文書と数秒間のローカル負荷試験の結果である。

**简体中文。** 检索时延根据成功响应计算，包含连接等待。错误计入命中率分母并单独报告次数。复测之间的时延存在波动。更正四波期间所有查询均成功，在更新索引之前仍可确认旧分块存在。此次命中提升来自英语，日语和简体中文仍有未命中。来源与以前的测试独立，本次查询集用于指导实现。数据来自少量真实文档和数秒的本地负载测试。

The earlier MDN fixture still retrieved 72/72 expected results with 0/48 false hits and 0/85 obsolete versions after correction. / 前回のMDN試験を再実行し、命中72/72、誤ヒット0/48、訂正後の旧版返却0/85を確認した。 / 复测原 MDN 语料仍命中 72/72、误命中 0/48，更正后 85 次探测未返回旧版。

**English.** A current search that requires textual corroboration checks whether all matching eligible Record versions fit the 128-version candidate budget. In that case it scores their chunks directly. Larger candidate sets can also use HNSW. Chunks that pass the lowest applicable score cutoff are normalized once before the individual checks. For long ASCII questions, vector candidates must match a topical word and a word-start prefix from a different topical word. Current hybrid lookups use at most half the configured per-process connection budget, with a minimum of one, and disable JIT for their transactions. The date-aware path retains exact retrieval. Index construction reuses a gram's hash within one Record build, including overlapping chunks. The existing encoder and vector values are preserved.

**日本語。** 現在の検索で文字列の裏付けが必要な場合は、適格な版が128件以内にすべて収まるかを調べ、収まればそのチャンクを厳密採点する。候補が上限を超える場合はHNSWも使う。最低しきい値を通過したチャンクは一度だけ正規化する。長いASCIIの疑問文では、主題を表す1語の完全一致と、別の主題語の語頭一致をベクトル候補に求める。現在の併用検索が同時に使う接続はプロセスの接続プール上限の半分、最低1枠とし、検索トランザクションのJITを無効にした。過去時点の照会は引き続き厳密比較を行う。索引登録では同一Record内で文字n-gramのハッシュを再利用する。エンコーダとベクトル値は従来と同じ。

**简体中文。** 当前检索在需要文字佐证时，先判断符合条件的记录版本是否全部落在 128 个版本的预算内。若能全部纳入，则直接进行精确分块评分；候选数较大时也使用 HNSW。先按最低适用阈值筛选分块，再对每个分块统一规范化一次。较长的 ASCII 疑问句要求向量候选匹配一个完整的主题词及另一个主题词的词首。当前混合检索最多使用进程连接池容量的一半，至少并行处理一个请求，并在查询事务中禁用 JIT。指定日期的查询仍采用精确检索。构建索引时在同一条记录内复用字符 n-gram 哈希，编码器及向量值保持一致。

**English.** The fixed workload uses 12 excerpts and localized summaries from Kubernetes documentation, separate from the MDN and G2 sources. It combines 24 natural questions with expected results and 9 no-answer questions. Each is repeated eight times. The other 99,988 Records are synthetic distractors derived from 768 templates. The same 20 readers stay active during four successive waves of three Source corrections, including the 1.2-second intervals between waves. Each correction uses the API to update the Source, repin and approve the Record, and register the new index. The index-to-visible metric starts at the explicit index request. Guarded probes start after the corresponding Source update has committed.

**日本語。** 前回のMDNとG2の出典から分けたKubernetes公式文書12ページの抜粋・要約を使った。正解ありの自然な照会24種類と正解なし9種類を各8回反復した。残る99,988件は768種類のテンプレートによる合成の妨害文書。20並行の読み取りを続け、3出典ずつ4波に分けて訂正した。各波の間の1.2秒も検索を継続した。各訂正でSource更新、出典の再固定、レビュー承認、索引登録をAPIから実行した。索引追従は明示的な索引登録リクエストから新版取得まで。旧版の除外は、対応するSourceの訂正コミット後に開始した照会で確認した。

**简体中文。** 固定工作负载使用 Kubernetes 官方文档 12 页的短摘录和本地化摘要，来源与 MDN 及 G2 语料独立。24 种有答案的自然查询和 9 种无答案查询各重复八次。其余 99,988 条为基于 768 个模板的合成干扰记录。20 个读者持续查询，同时分四波更正来源，每波三个，波次之间的 1.2 秒也继续查询。每次更正通过 API 更新来源、重新绑定、批准记录并建立索引。索引可见时间从显式索引请求开始计算。只用来源提交后开始的探测验证旧版排除。

The Kubernetes source texts are attributed to The Kubernetes Authors under CC BY 4.0. / Kubernetesの出典本文はThe Kubernetes Authorsによるもので、CC BY 4.0に基づく。 / Kubernetes 来源文本由 The Kubernetes Authors 编写，按 CC BY 4.0 使用。 [Source inventory / 出典一覧 / 来源清单](../apps/api/tests/support/g3-kubernetes-development-sources.json) · [Kubernetes website license](https://github.com/kubernetes/website/blob/main/LICENSE)

```sh
RUN_G3_KUBERNETES_VECTOR_LOAD=1 bun test apps/api/tests/g3-kubernetes-vector-overlap.integration.test.js
```

## Japanese and Chinese question segmentation / 日本語・中国語の自然な照会の語分割 / 日语和中文自然查询分词

For current Japanese and Chinese context scoring, see [the three-language report](g3-cjk-context-2026-12-09.md). / 現行の日本語・簡体字中国語の文脈採点は[三言語の実測](g3-cjk-context-2026-12-09.md)を参照。 / 当前日语及简体中文上下文评分见[三语实测](g3-cjk-context-2026-12-09.md)。

2026-12-09 · 100,000 Records · 20 concurrent clients

| Metric / 指標 / 指标 | Before / 変更前 / 修改前 | After / 変更後 / 修改后 |
| --- | ---: | ---: |
| English top-ten hits / 英語の上位10件命中 / 英语前十命中 | 96/96 | 96/96 |
| Japanese top-ten hits / 日本語の上位10件命中 / 日语前十命中 | 64/96 | 96/96 |
| Simplified Chinese top-ten hits / 簡体字中国語の上位10件命中 / 简体中文前十命中 | 48/96 | 96/96 |
| No-answer queries with results / 正解なしの誤ヒット / 无答案误命中 | 0/72 | 0/72 |
| Steady search p95 / 平常時の検索p95 / 稳态检索 p95 | 102.1 ms | 283.5 ms |
| Sustained correction test / 継続訂正試験の測定時間 / 持续更正测量时间 | 61.7 s | 65.9 s |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 96.0 ms | 237.6 ms |
| Requests during corrections / 訂正中の照会総数 / 更正期间查询总数 | 23,468 | 8,857 |
| Top-ten hits during corrections / 訂正中の正解あり照会の命中 / 更正期间的有答案命中 | 6,507/9,393 | 3,511/3,545 |
| No-answer queries with hits during corrections / 訂正中の正解なし誤ヒット / 更正期间无答案误命中 | — | 0/884 |
| Index request to visibility p95 / 索引登録から新版取得までのp95 / 索引请求至新版可检索 p95 | 128.9 ms | 206.3 ms |
| Replacements retrieved / 新版取得 / 检索到新版 | 18/18 | 18/18 |
| Obsolete versions in guarded probes / コミット後の旧版返却 / 提交更正后返回旧版 | 0/23,448 | 0/8,832 |

**English.** The previous space-based split treated much of a Japanese or Chinese sentence as one search term. For example, the Japanese namespace question had only one usable full term and its original cosine was about 0.28, below the 0.3 cutoff for that path. The Chinese readiness question had a cosine of about 0.14 and no usable full term. The replacement uses ICU word segmentation for current sentence-like queries. Kana selects Japanese, and Han-only queries use Chinese segmentation. It removes common conversational words and embeds the remaining terms with the existing encoder.

**日本語。** 従来は空白で区切っていたため、日本語や中国語の長い文の多くが一つの検索語として扱われた。名前空間の日本語照会では使える完全一致語が一つで、元のコサイン類似度は約0.28としきい値0.3を下回った。中国語の就緒探針の照会は約0.14で、使える完全一致語がなかった。現在時点の文形式の照会をICUで語に分け、かながあれば日本語、漢字のみなら中国語の分割を使う。会話で一般的な語を除き、残りを既存エンコーダでベクトル化する。

**简体中文。** 原有空格切分经常将日语或中文长句的大部分当成同一个检索词。日语命名空间问题仅有一个可用的完整词项，原余弦相似度约为 0.28，低于该路径的 0.3 阈值。中文就绪探针问题的相似度约为 0.14，且没有可用的完整词项。对当前时间的句式查询使用 ICU 分词，含假名时按日语分词，仅含汉字时按中文分词。移除常见会话词后，继续使用原编码器。

**English.** The search looks for two distinct topical cues in the same chunk. An explicit mixed-case API identifier can also use the existing exact-name path. A partial GIN index on generated CJK bigrams finds two-character cues without scanning every version. Each informative CJK cue contributes up to 16 eligible candidates, with the text candidate pool ranked by the number of matching cues and capped at 128 versions. The text and cosine checks still run on each chunk. Migration `0040` backfills the stored column and builds its index in a transaction. Adding the stored column rewrites `record_versions`, so writes can wait during migration.

**日本語。** 同じチャンクに異なる主題語が2つあることを照合する。照会に大文字・小文字を含むAPI名があれば、既存の完全一致名の経路も使う。CJKの2文字列を生成列に保持し、部分GIN索引で候補を取得する。主題語ごとに適格な候補を最大16件取り、一致語数で並べて128版まで採点する。採点時にチャンク内の文字列とコサイン類似度を確認する。移行 `0040` は生成列の既存行を埋め、同じトランザクションで索引を作る。生成列追加時に `record_versions` が書き換わるため、移行中は書き込みが待つことがある。

**简体中文。** 在同一分块内验证两个不同的主题词。查询中的大小写混合 API 名称也可通过原有精确名称路径匹配。生成列保存 CJK 双字串，部分 GIN 索引可直接查找双字线索。每个主题词最多贡献 16 个合格候选，按匹配词数排序，最多对 128 个版本评分，仍在分块中验证原词及余弦值。迁移 `0040` 在一个事务中回填生成列并构建索引。添加存储生成列会重写 `record_versions`，迁移期间写入可能等待。

**English.** The expanded workload uses 18 Kubernetes pages, adding the Horizontal Pod Autoscaling and ConfigMap topics in three languages. It repeats 36 answerable and nine no-answer questions eight times each. The other 99,982 Records are synthetic distractors. Twenty clients continue searching through six waves of three corrections, spaced 12 seconds apart. The test uses the same startup configuration in isolated databases before and after the change. Post-commit probes verify old-version exclusion and check that the old chunks still exist. Index follow-up is the elapsed time from the index API request to the first retrieval of the new version.

**日本語。** 水平Pod自動スケーリングとConfigMapの3言語版を加え、実文書を18ページに拡充した。正解あり36種類、正解なし9種類を各8回照会した。残る99,982件は合成の妨害文書。20並行の検索を続けながら、3出典ずつ6波、波の間隔12秒で訂正した。変更前後で同じ設定の隔離DBを使用した。訂正のコミット後、旧チャンクが残ることと旧版が返らないことを確認した。索引追従時間は索引APIの呼び出しから新版を初めて取得するまで。

**简体中文。** 新增 Pod 水平自动扩缩和 ConfigMap 的三语页面，真实文档扩充到 18 页。36 种有答案和九种无答案查询各重复八次，其余 99,982 条为合成干扰记录。20 个并发客户端持续检索，分六波更正来源，每波三个，相隔 12 秒。修改前后使用同样设置的隔离数据库。更正提交后验证旧分块仍在、旧版未返回。索引追赶时间从索引 API 请求计算到首次查到新版。

**English.** A hit means that any language edition of the expected operation appears in the top ten. All searches succeeded. Before reindexing, each corrected Source's old chunk was present. The added language processing increased tail latency and reduced completed requests per second in the closed-loop load test. The baseline measured no-answer false hits in the steady phase. This is a development set with repeated queries and six waves, so an independent corpus and longer pilot workload remain useful. The final migration also backfilled a preexisting Japanese and Chinese Record in an upgrade test.

**日本語。** 期待する操作を扱ういずれかの言語版が上位10件にあれば命中とした。検索は全件成功した。各出典の訂正後、索引更新前に旧チャンクの残存を確認した。語の照合追加によりp95は上がり、照会完了後に次を送る方式の負荷試験では毎秒の完了数も減った。変更前の誤ヒットは平常時に測定した。合成の妨害文書を含み、同じ照会を反復した開発試験のため、独立コーパスとより長いpilotでの検証は残る。最終移行版で、既存の日本語・中国語Recordの2文字列を生成できることも確認した。

**简体中文。** 预期操作的任一语言版本进入前十即记为命中。所有检索请求均成功。每个来源更正后、重建索引前，均确认旧分块仍存在。新增词项匹配提高了尾部时延，也降低了闭环负载测试中每秒完成的请求数。修改前的无答案误命中仅在稳态测量。测试使用合成干扰记录和重复查询，仍需独立语料和更长的试点负载。最终迁移版本也通过了对已有日语和中文记录的双字串回填验证。

[Kubernetes sources / 出典 / 来源](../apps/api/tests/support/g3-kubernetes-development-sources.json) · [Kubernetes website license](https://github.com/kubernetes/website/blob/main/LICENSE)

```sh
RUN_G3_KUBERNETES_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 G3_WAVE_PAUSE_MS=12000 \
  bun test apps/api/tests/g3-kubernetes-vector-overlap.integration.test.js
```
