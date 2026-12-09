# G3 long-document retrieval / G3 長文からの根拠検索 / G3 长文档证据检索

2026-12-09 · PostgreSQL 16 · pgvector 0.8.7 · Bun 1.4.5 · control `89d9fd7`

## Indexing and candidate selection / チャンク分割と候補選定 / 分块和候选选取

**English.** Explicit indexing retains the existing overlapping chunks and adds separate paragraph passages for multi-chunk prose with paragraph breaks. Exact duplicate paragraphs and duplicate passages are indexed once in the supplemental range. The paragraph source is the Record version's plain text, with a string `content.text` as the fallback. This avoids encoding the same paragraph twice from the prose and its JSON representation in the supplemental range. Long paragraphs still use the existing overlapping splitter. The supplemental range has up to 64 passages, starts at ordinal 43 and uses the existing 256-dimensional encoder. Existing versions keep their original chunks and can gain the supplementary ones by calling the index endpoint again. The range and inputs are deterministic, so retrying the request is idempotent.

**日本語。** 段落区切りがある長文では、既存の重なり付きチャンクを保持し、段落単位のチャンクを追加する。追加範囲では同一段落や同一チャンクを重複登録しない。Record版のプレーンテキストを使い、空の場合は文字列の `content.text` を使う。追加範囲では本文とJSON表現から同じ段落を二重に索引しない。長い段落には従来の重なり付き分割を使う。追加チャンクは番号43から最大64件で、既存の256次元エンコーダーを使う。既存版は索引APIを再度呼ぶと追加チャンクを取得できる。入力と番号が固定されているため、同じリクエストを再試行しても重複しない。

**简体中文。** 显式建立索引时，为具有段落边界的多分块正文保留既有重叠分块，并补入独立的段落分块。补充分块会去重完全相同的段落及分块。段落取自记录版本的纯文本；缺少纯文本时使用字符串 `content.text`。补充范围避免从正文及其 JSON 表示重复索引同一段落。较长的段落仍使用既有重叠切分器。补充范围从编号 43 开始，最多 64 块，继续使用原 256 维编码器。对已索引版本再次调用索引接口可补齐段落；固定的输入和编号保证请求重试幂等。

**English.** English natural questions probe up to five full topical terms separately using the existing trigram index. Keep up to 32 eligible versions per term and read one extra version to detect saturation. Rank by the number of unsaturated probes that include a version, then by the total number of probes that include it. Score up to 128 versions exactly and still require term-pair corroboration within a single chunk. When any probe saturates, HNSW can supply additional candidates. Final approval, version and Source checks still apply. This keeps common terms such as `recorded entries` from filling the only shortlist before a rarer topic is seen.

**日本語。** 英語の自然照会では、最大5つの主題語を既存のトライグラム索引で個別に探す。語ごとに適格な版を最大32件確保し、33件目の有無で候補の飽和を判定する。上限に達しなかった主題語の命中数、次に全主題語の命中数で候補を並べる。最大128版を厳密採点し、語の組による裏づけは同一チャンク内で確認する。いずれかの語で上限に達した場合はHNSWでも候補を補い、承認・現行版・出典を最後に照合する。`recorded entries` などの頻出語で候補枠が埋まる前に、出現頻度の低い主題語の候補も確保できる。

**简体中文。** 英语自然查询使用已有三元组索引分别探测最多五个完整主题词。每词保留最多 32 个合格版本，多读一项判断是否饱和。先按版本命中的未饱和词数量排序，再按命中的全部词数量排序。对最多 128 个版本做精确评分，词对仍须在同一分块内得到印证。任一探测饱和时，HNSW 可补充候选。最终核验批准状态、当前版本及来源。即使 `recorded entries` 等常见词占满候选，也会保留较少见的主题词匹配。

## Fixed resources / 固定した試験資源 / 固定试验资源

| Component / 構成 / 组件 | VM CPUs / VM CPU番号 / VM CPU 编号 | CPU quota / CPU上限 / CPU 配额 | Memory / メモリ / 内存 |
| --- | --- | ---: | ---: |
| PostgreSQL | 0–2 | 3 CPUs | 2 GiB |
| Bun API and load runner / APIと負荷発生 / API 及负载生成 | 3–4 | 2 CPUs | 1 GiB |
| Redis | 5 | 0.5 CPU | 256 MiB |

**English.** Separate Docker containers pin these allocations. Each container sets its swap limit equal to its memory limit. PostgreSQL uses 256 MiB shared buffers. The API pool size is 10 and each test uses a fresh migrated database. The load generator calls Hono in-process and reaches PostgreSQL over the Docker network. The measurements cover local API and database work. Other host workloads can still affect timing.

**日本語。** 専用のDockerコンテナに上記の割当を固定し、スワップ上限はメモリ上限と同じにした。PostgreSQLの共有バッファは256 MiB、APIの接続プールは10。各試行は移行済みの新規DBを使う。負荷発生側は同一プロセスでHonoを呼び出し、Dockerネットワーク経由でPostgreSQLに接続する。ローカルのAPIとDBの処理を計測した。ホストの他プロセスも測定値に影響し得る。

**简体中文。** 独立 Docker 容器固定上述资源分配，交换空间上限与内存上限相同。PostgreSQL 共享缓冲为 256 MiB，API 连接池大小为 10。每个试验使用新迁移的独立数据库。负载生成器在进程内调用 Hono，通过 Docker 网络访问 PostgreSQL。测量覆盖本地 API 及数据库处理。宿主机的其他进程仍可能影响时延。

## Long-document retrieval / 長文の検索品質 / 长文检索质量

**English.** Each corpus has nine real manual summaries and 99,991 synthetic distractors. Twenty readers run the same 18 answerable and six no-answer query variants eight times each. The observer manuals also include repeated synthetic troubleshooting paragraphs. A hit requires a document for the expected operation. A no-answer false hit is any nonempty response to a no-answer question. [Observer sources](../apps/api/tests/support/g3-observers-development-sources.json) · [Pro Git sources](../apps/api/tests/support/g3-git-development-sources.json) · [Other browser API sources](../apps/api/tests/support/g3-browser-api-development-sources.json)

**日本語。** 各コーパスには実文書の要約9件と合成妨害文書99,991件を入れた。20並行で、正解あり18種類と正解なし6種類をそれぞれ8回照会した。オブザーバーAPIの文書には共通する合成トラブルシューティング段落を繰り返し入れた。対象の操作を説明する文書が返れば命中とし、正解なしの照会で結果が返れば誤ヒットと数えた。 [オブザーバーAPIの出典](../apps/api/tests/support/g3-observers-development-sources.json)・[Pro Gitの出典](../apps/api/tests/support/g3-git-development-sources.json)・[他のブラウザーAPIの出典](../apps/api/tests/support/g3-browser-api-development-sources.json)

**简体中文。** 每个语料库有九份真实手册摘要及 99,991 条合成干扰记录。20 个并发读者将 18 种有答案查询和六种无答案查询各执行八次。观察器 API 文档加入重复的合成故障排查段落。返回目标操作的文档计为命中，无答案查询返回任何结果计为误命中。 [观察器来源](../apps/api/tests/support/g3-observers-development-sources.json) · [Pro Git 来源](../apps/api/tests/support/g3-git-development-sources.json) · [其他浏览器 API 来源](../apps/api/tests/support/g3-browser-api-development-sources.json)

| Workload / 試験 / 试验 | Top-ten hits / 上位10件命中 / 前十命中 | First hits / 首位命中 / 首位命中 | No-answer false hits / 正解なしの誤ヒット / 无答案误命中 | HTTP errors / HTTPエラー / HTTP 错误 | Search p95 / 検索p95 / 检索 p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Observer API control / オブザーバーAPI変更前 / 观察器 API 修改前 | 112/144 | 112/144 | 0/48 | 8/192 | 869.0 ms |
| Observer API revised / オブザーバーAPI変更後 / 观察器 API 修改后 | 144/144 | 144/144 | 0/48 | 0/192 | 300.4 ms |
| Pro Git | 144/144 | 144/144 | 0/48 | 0/192 | 262.0 ms |
| MDN browser API / MDNブラウザーAPI / MDN 浏览器 API | 144/144 | 144/144 | 0/48 | 0/192 | 430.8 ms |

**English.** The Japanese child-node removal query and the two Simplified Chinese size queries recovered when paragraph chunks were added. That iteration still timed out on all eight repetitions of the English query about entries recorded before observation began. Replacing the large term-pair candidate query with separate topical-term probes recovered all eight. The final observer run hit 48/48 in each language, with all four formerly missed variants ranking first in all eight repetitions.

**日本語。** 段落チャンクを追加した試行では、日本語の子ノード削除通知と簡体字中国語の寸法2種類が回復した。観測開始前に記録したエントリーを問う英語の照会は、その時点では8回ともタイムアウトした。複数の語の組をまとめて探す候補抽出を主題語ごとの検索に替えると、英語も8回すべて命中した。最終試行は各言語48/48命中し、以前の未命中4種類はいずれも8回すべて首位だった。

**简体中文。** 加入段落分块后，日语的子节点删除通知查询及两种简体中文尺寸查询恢复命中。当时，有关观察开始前记录的条目的英语查询仍然八次全部超时。将批量查询词对改为按主题词分别探测后，这八次查询也全部命中。最终观察器试验每种语言均命中 48/48，先前漏检的四种查询均八次位列首位。

**English.** The nine observer documents grew from 24 to 63 indexed chunks, an extra four to five per document. Each Git, browser API and Kubernetes target in these fixtures stayed at one chunk. The Kubernetes correction load measures query behavior and correction exclusion at scale. The database storage cost and correction timing for a corpus dominated by long documents remain to be measured.

**日本語。** オブザーバーAPIの9文書は、索引チャンクが合計24件から63件に増えた。各文書の増加は4〜5件。今回のGit・ブラウザーAPI・Kubernetesの対象文書はいずれも1チャンクだった。Kubernetesでは大規模での検索と訂正後の旧版除外を計測した。長文が多数を占めるコーパスの索引容量と訂正反映時間は、別途計測が必要。

**简体中文。** 九份观察器文档的索引分块从 24 块增至 63 块，每份增加四至五块。本试验的 Git、浏览器 API 和 Kubernetes 目标文档仍各有一个分块。Kubernetes 试验测量大规模检索及更正后的旧版排除。以长文档为主的语料所需的存储容量和更正时间仍待测量。

## Sustained corrections / 継続訂正負荷 / 持续更正负载

**English.** The Kubernetes fixture uses 18 manual summaries and 99,982 synthetic distractors. Twenty readers keep querying during six waves of three Source corrections, with a 12-second pause between waves. Search p95 includes connection wait and counts successful responses. Catch-up measures the interval from sending the index request until the replacement first appears in confirmed results. Before indexing each replacement, the fixture queries the corrected Source and checks that its old chunks still exist in PostgreSQL.

**日本語。** Kubernetesの実文書要約18件と合成妨害文書99,982件を使った。20並行の検索中に3出典ずつ6波で訂正し、波の間は12秒空けた。検索p95は接続待ちを含む成功応答で算出した。索引追従は、索引登録リクエスト送信から確定検索で新版を初めて取得するまで。新版を登録する前に照会し、旧版が返らず、旧チャンクがPostgreSQLに残っていることを確認する。

**简体中文。** Kubernetes 试验使用 18 份手册摘要和 99,982 条合成干扰记录。20 个读者在六波来源更正期间持续查询，每波更正三个来源，各波间隔 12 秒。检索 p95 根据成功响应计算，包含连接等待。索引追赶从发出索引请求计时，直到已确认检索首次返回新版。每次建立新版索引前都会查询，并核验旧版不再返回而旧分块仍存于 PostgreSQL。

| Metric / 指標 / 指标 | Control first / 旧版・初回 / 旧版首次 | Revised / 変更後 / 修改后 | Control repeated / 旧版・再試験 / 旧版复测 |
| --- | ---: | ---: | ---: |
| Steady first hits / 平常時の首位命中 / 稳态首位命中 | 288/288 | 288/288 | 288/288 |
| Steady false hits / 平常時の誤ヒット / 稳态误命中 | 0/72 | 0/72 | 0/72 |
| Steady search p95 / 平常時の検索p95 / 稳态检索 p95 | 89.5 ms | 416.1 ms | 300.1 ms |
| Search p95 during corrections / 訂正中の検索p95 / 更正期间检索 p95 | 83.2 ms | 233.0 ms | 368.7 ms |
| Index API p95 / 索引APIのp95 / 索引 API p95 | 21.4 ms | 58.4 ms | 129.1 ms |
| Index request to new version visibility p95 / 索引追従p95 / 索引追赶 p95 | 105.5 ms | 264.3 ms | 498.3 ms |
| New versions visible / 取得した新版 / 可检索新版 | 18/18 | 18/18 | 18/18 |
| Stale returns after Source correction / 訂正後の旧版返却 / 来源更正后返回旧版 | 0/20,527 | 0/8,524 | 0/6,953 |
| No-answer false hits during corrections / 訂正中の誤ヒット / 更正期间无答案误命中 | 0/2,043 | 0/809 | 0/685 |
| HTTP errors during corrections / 訂正中のHTTPエラー / 更正期间 HTTP 错误 | 0/20,547 | 0/8,548 | 0/6,978 |
| Correction window / 訂正負荷の継続時間 / 更正负载持续时间 | 62.0 s | 65.5 s | 69.0 s |

**English.** The revised overlap run met the local G3 targets for search p95 (500 ms), API errors (under 1%) and index catch-up p95 (60 s). Its search and catch-up p95 values fell between the two controls. The controls varied even with fixed allocations, so these runs cannot establish a consistent latency gain. For answerable Japanese queries in the steady Kubernetes run, revised p95 was 546.7 ms. All three overlap runs kept old chunks at each correction and returned all 18 replacements. [G3 success criteria](success-criteria.md)

**日本語。** 変更後の訂正中は、検索p95 500 ms、APIエラー率1%未満、索引追従p95 60秒のG3初期目標を満たした。検索と索引追従のp95はいずれも旧版の2試行の間にあり、同じ資源配分でも旧版の値が変動したため、遅延の改善幅は確定できない。Kubernetesの平常時では、正解ありの日本語照会だけを集計した変更後のp95は546.7 msだった。全試行で旧チャンクの残存を確認し、新版18件をすべて取得した。 [G3の成功基準](success-criteria.md)

**简体中文。** 修改后，更正期间的检索 p95、API 错误率和索引追赶 p95 分别达到 G3 的 500 毫秒、低于 1% 和 60 秒初始目标。修改后的检索及追赶 p95 均介于两次旧版测量之间。资源分配相同的旧版试验也有波动，当前结果无法确认稳定的时延收益。Kubernetes 稳态中，修改后仅统计有答案的日语查询时，p95 为 546.7 毫秒。三次试验均确认更正时旧分块仍存在，并检索到全部 18 个新版。 [G3 成功标准](success-criteria.md)

## Integration and G2 / 統合試験とG2 / 集成测试和 G2

**English.** The standard Bun suite passed 55 tests. The targeted integration suite passed 14, including explicit reindexing of a version with legacy chunks, repeated indexing, current and historical confirmed search, historical access without Source scope, and correction before any index change. The G2 lifecycle comparison and historical manual search both passed. Both queries excluded the old version while its original and supplemental chunks remained in storage.

**日本語。** 既定Bun試験55件、対象の統合試験14件が通過した。従来チャンクを持つ版への追加入力、索引登録の再試行、現在と過去時点の確定検索、Source読取権限がない時点検索の拒否、訂正直後の除外を確認した。G2のライフサイクル比較と実文書の時点検索も通過した。現在・過去時点の両経路で、従来チャンクと追加チャンクが残っていても旧版を返さなかった。

**简体中文。** 默认 Bun 套件通过 55 项测试，专项集成测试通过 14 项。验证了为已有旧分块的版本补建索引、重试索引、当前和历史已确认检索、拒绝缺少来源读取权限的历史请求，以及更正后立即排除旧版。G2 生命周期对照及实际手册的历史检索均通过。原分块和补充分块仍存在时，当前与历史查询均未返回旧版。

**English.** The 28 G2 review and scoring tests passed. Reapplying development-source exclusions preserved 324 eligible questions, 108 per language. The review ledger has eight eligible human approvals in Japanese and zero in English and Simplified Chinese. Regenerating the Japanese queue surfaced conflict, effective-date and access questions first. The formal gate still requires at least 100 approvals and coverage of all five lifecycle scenarios in each language. [Review workflow](g2-independent-review-supplement-2026-12-09.md)

**日本語。** G2のレビュー・採点試験28件が通過した。開発出典との重複を再照合し、独立候補は各言語108問、計324問。有効な人手承認は日本語8件、英語と簡体字中国語は各0件だった。日本語のレビュー待ちを再生成し、矛盾・時点・権限が先に並ぶことを確認した。正式評価には、言語ごとに100問以上の承認と5種すべてのライフサイクルの承認が必要。 [レビュー手順](g2-independent-review-supplement-2026-12-09.md)

**简体中文。** 28 项 G2 审核和评分测试通过。重新核对开发来源后，各语种仍有 108 道合格题，共 324 道。合格人工批准为日语八道，英语和简体中文均为零。重建日语待审队列后，冲突、生效日期和权限题排在前面。正式评估仍须每语种至少批准 100 道，并在每个语种覆盖全部五种生命周期场景。 [审核流程](g2-independent-review-supplement-2026-12-09.md)

## Repeat the workloads / 再実行 / 复现实验

```sh
RUN_G3_OBSERVERS_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-observers-vector.integration.test.js
RUN_G3_GIT_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-git-vector.integration.test.js
RUN_G3_BROWSER_API_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 \
  bun test apps/api/tests/g3-browser-api-vector.integration.test.js
RUN_G3_KUBERNETES_VECTOR_LOAD=1 G3_LOAD_SCALE=100000 G3_WAVE_PAUSE_MS=12000 \
  bun test apps/api/tests/g3-kubernetes-vector-overlap.integration.test.js
```
