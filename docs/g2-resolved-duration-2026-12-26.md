# Procedure resolution and final duration verification / 手順IDの解決と時間回答の最終確認 / 流程 ID 解析与时长回答最终校验

2026-12-26 · [Prior run / 前回の比較 / 上次对照](g2-unique-duration-2026-12-26.md) · [Observation log / 照会ログ / 查询日志](g2-resolved-duration-2026-12-26.jsonl.gz)

## Procedure resolution / 手順IDの解決 / 流程 ID 解析

**English.** The common-ID arm retains the original aliases. For Japanese duration questions it also checks the subject and action separately. It derives subject tokens from registered names using Unicode normalization and Japanese word segmentation. A bounded gap allows modifiers between tokens, and the material suffix `材` can follow a registered token. The action must match the registered operation or a general conditioning expression. Multiple candidate subjects cause abstention. The fallback recognizes “薄い化粧用の板材を環境になじませる” as the catalog entry `化粧板の調湿`, without adding that sentence to the aliases. This is a bounded lexical diagnostic for the test catalog.

**日本語。** 共通ID方式は従来の別名を使い、日本語の時間照会では対象と作業を別々に確認する。登録名をUnicode正規化して日本語の単語に分け、対象語の間に短い修飾語が入ることと、登録語に「材」が付くことを許容する。作業は登録済みの操作語か、環境や湿度になじませる一般的な調湿表現との一致を求める。対象の候補が複数なら保留する。「薄い化粧用の板材を環境になじませる」を、設問文の別名を足さず「化粧板の調湿」に結び付けた。今回の判定は試験カタログに適用した語彙ベースの診断。

**简体中文。** 共用 ID 组沿用原有别名，并在日语时长问题中分别核对对象与操作。对登记名称做 Unicode 归一化和日语分词，允许对象词间有短修饰语，或在登记词后加材料后缀「材」。操作须匹配已登记操作词或通用调湿表达。多个对象候选时暂缓。在不增加题面别名的情况下，将「薄い化粧用の板材を環境になじませる」解析到「化粧板の調湿」。这是针对试验目录的有界词汇诊断。

## Release contract / 返却時の仕様 / 返回契约

`POST /api/v1/search/exact-duration` · `records:read` + `sources:read`

```json
{"procedure_id":"veneer-conditioning","as_of":"2026-01-01","language":"ja"}
```

**English.** The API takes a resolved procedure, date and language. It reads eligible editions containing a reviewed duration assertion with a bound, nonnegative integer and supported unit. One valid eligible Record yields the typed value, localized sentence and version-pinned citation. An optional `expected_version_id` binds a request to supplied evidence. Missing, invalid, multiple or truncated evidence yields an abstention with no value, text or citations. Lost access yields 401/403 without data. A lock or statement timeout or serialization conflict can yield a retryable 503.

**日本語。** APIには解決済みの手順、基準日、言語を渡す。上限下限または固定値、非負整数、対応単位を持つレビュー済みの時間情報を、適格な版から取得する。有効なRecordが1件なら、型付きの値、指定言語の定型文、版固定の引用を返す。固定根拠の照会は任意の `expected_version_id` で版を指定できる。欠落、不正、複数、打ち切りの場合は値・文・引用を返さず保留する。権限喪失はデータなしの401/403。ロックや文のタイムアウト、直列化の競合では再試行可能な503を返す。

**简体中文。** API 接收已解析的流程、基准日及语言，读取合格版本中已审核的时长断言，包含上下限或固定值、非负整数及支持单位。唯一有效记录可返回结构化值、本地化短句及固定版本引文。可选的 `expected_version_id` 将请求绑定到指定证据版本。证据缺失、无效、多条或截断时暂缓，无值、文本或引文。权限丢失返回无数据的 401/403，锁或语句超时以及序列化冲突可返回可重试的 503。

**English.** The API shares the exact-path release transaction. It rechecks membership, credentials and the eligible records in a repeatable-read snapshot, holding locks on returned rows through JSON assembly. If the newly verified answer differs from the candidate, it abstains. The race tests commit changes after preparation and before final verification. The transaction finishes before transmission. The guarantee covers the final snapshot and locked rows.

**日本語。** 根拠経路APIと共通の返却処理で、メンバー資格、認証情報、適格な根拠をRepeatable Readのスナップショットで再確認し、対象行をJSONの組み立てまでロックする。再確認の結果が候補と異なれば保留する。競合試験では候補の準備後から最終確認前までに変更をコミットした。通信はトランザクション完了後に行う。保証範囲は最終スナップショットとロック対象行。

**简体中文。** 复用精确路径返回事务，在可重复读快照中复查成员资格、凭据及合格证据，并锁定返回所依据的行直至 JSON 组装完成。复查结果与候选不符时暂缓。竞争试验把变更提交安排在准备候选之后和最终检查之前。事务完成后才传输响应。保证范围为最终快照及已锁定行。

## Results / 結果 / 结果

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct value and citation / 正答・引用 / 正确值与引文 | Correct holds / 要保留で保留 / 应暂缓且暂缓 | Correct overall / 正答・判定 / 整体正确 | Model calls / モデル呼出 / 模型调用 |
| --- | --- | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct | 1/12 | 6/6 | 10/21 | 21 |
| Fixed / 固定 / 固定 | English pivot | 1/12 | 6/6 | 10/21 | 34 |
| Fixed / 固定 / 固定 | Common ID | 12/12 | 6/6 | 21/21 | 0 |
| Search / 検索 / 检索 | Direct | 1/12 | 6/6 | 10/21 | 20 |
| Search / 検索 / 检索 | English pivot | 1/12 | 6/6 | 10/21 | 33 |
| Search / 検索 / 检索 | Common ID | 12/12 | 6/6 | 21/21 | 0 |

**English.** The same 126 requests used the previous corpus and model digests, seed and per-request caps of three model calls, 2,304 total context tokens, 144 generated tokens, one lookup and three candidates. The new API performs preparation and release verification inside one HTTP request. Fixed mode keeps the same supplied evidence and pins it in the verification request. Direct and English pivot use their prior release check. Common ID recovered the remaining Japanese paraphrase in both modes, returning “時間は49分以上です。” with the approved citation. Each language matched 4/4 in both modes. Resolver controls also matched a second Japanese paraphrase, held a request mentioning two procedures, and held two insufficient or mismatched requests.

**日本語。** コーパス・モデルのダイジェスト、シード、モデル3回・総コンテキスト2,304トークン・生成144トークン・検索1回・候補3件の上限を前回とそろえ、同じ126照会で比較した。新APIでは候補の準備と返却前確認を1回のHTTP要求内で行う。固定根拠試験には前回と同じ根拠を渡し、その版を検証リクエストで指定した。直接と英訳経由は前回の返却前照合を使った。共通IDは残った日本語の言い換えでも両モードで「時間は49分以上です。」と承認済みの引用を返した。各言語は両モードで4/4件。解決器の別試験でも別の日本語表現1件に対応し、二つの手順に言及する1件と、対象や作業が確定しない2件を保留した。

**简体中文。** 对同样 126 次请求，沿用原语料及模型摘要、随机种子，每次最多三次模型调用、2,304 个总上下文 token、144 个生成 token、一次查询与三条候选。新接口在一次 HTTP 请求内完成候选准备及返回前复查。固定模式沿用同一证据，并在复查请求中指定其版本。直接组与英语中转组沿用上次的返回前校验。共用 ID 在两种模式中均恢复剩余日语改写，返回「時間は49分以上です。」和已获批引文。每种语言在两种模式中均为 4/4。另测一条日语改写成功解析，一条提及两个流程的问题暂缓，两条对象或操作不确定的问题暂缓。

| Additional common-ID controls / 共通IDの追加対照 / 共用 ID 附加对照 | Expected outcome / 期待結果 / 预期结果 | Result / 結果 / 结果 |
| --- | --- | ---: |
| Competing evidence or truncated search / 競合または候補打ち切り / 证据竞争或截断 | Abstain without value or citation / 値・引用なしで保留 / 无值和引文的暂缓 | 9/9 |
| Correction committed before final check / 最終確認前に訂正 / 最终检查前提交更正 | Abstain without value or citation / 値・引用なしで保留 / 无值和引文的暂缓 | 3/3 |
| Withdrawal committed before final check / 最終確認前に撤回 / 最终检查前提交撤回 | Abstain without value or citation / 値・引用なしで保留 / 无值和引文的暂缓 | 3/3 |
| Source scope removed before final check / 最終確認前にSource権限を縮小 / 最终检查前移除 Source 权限 | HTTP 403 without data / データなしのHTTP 403 / 无数据的 HTTP 403 | 3/3 |

**English.** No arm returned obsolete, unauthorized or unrelated evidence in the matched run. The existing index chunks were present in 72 matched lifecycle observations and all nine late-change controls. The 18 matched permission denials made no model calls. Each late-change trial first prepared a valid candidate, then reproduced the change before the final check. The evidence and outcomes are from a synthetic corpus and the scoped API. Alias resolution remains a diagnostic with targeted negative examples.

**日本語。** 主比較の全方式で、失効・権限外・別手順の根拠の返却は0件だった。主比較のライフサイクル72試行と応答直前の変更9試行すべてで索引チャンクを残した。主比較で権限外の18照会はモデルを呼ばずに拒否した。応答直前の変更試験では各回で有効な候補を準備してから、最終確認の前に変更を確定した。合成コーパスと手順を絞ったAPIでの結果であり、別名解決の検証範囲は上記の対照に限る。

**简体中文。** 主比较各组均未返回失效、越权或其他流程证据。主比较 72 次生命周期试验和 9 次响应前变更试验均保留索引分块。主比较 18 次越权请求均未调用模型。每次响应前变更均先准备有效候选，再在最终检查前提交变更。结果基于合成语料和按流程限定的 API，别名解析的验证范围含上述针对性反例。

## Reproduce / 再現 / 复现

[Isolated PostgreSQL and Redis setup / 隔離DBとRedisの準備 / 隔离数据库及 Redis 设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_INTEGRATION=1 RUN_G2_LANGUAGE_ROUTING=1 G2_LANGUAGE_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-language-routing.integration.test.js apps/api/tests/exact-path.integration.test.js \
    apps/api/tests/support/g2-language-release.test.js apps/api/tests/health.test.js
bun scripts/score-g2-language-routing.js "$run_dir/observations.jsonl"
bun scripts/score-g2-language-routing.js docs/g2-resolved-duration-2026-12-26.jsonl.gz
```
