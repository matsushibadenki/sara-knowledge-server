# Unique reviewed duration by procedure ID / 手順IDで一意な時間を直接返す / 按流程 ID 直接返回唯一已审核时长

2026-12-26 · [Prior run / 前回の比較 / 上次对照](g2-verified-duration-2026-12-26.md) · [Observation log / 照会ログ / 查询日志](g2-unique-duration-2026-12-26.jsonl.gz)

## Method / 方法 / 方法

**English.** The common-ID arm now uses the authenticated `GET /api/v1/search/editions` lookup for the resolved procedure and effective date. This enumerates eligible current versions from PostgreSQL without consulting the search index. The runner requires exactly one row with a reviewed `duration` assertion, a matching procedure ID, valid typed bound, value and unit, and a complete citation pinned to the Record version and Source revision. The fixture registers the structured value as reviewed edition metadata at publication. It keeps the same passages, questions, facts and aliases. A second eligible row or truncated lookup causes abstention. A missing or invalid assertion also causes abstention. Fixed mode applies the same checks to the supplied rows. A question with no resolved ID abstains before lookup in search mode.

**日本語。** 共通IDの実検索では、確定した手順と基準日を認証付きの `GET /api/v1/search/editions` に渡す。このAPIは検索索引を使わず、PostgreSQLから適格な現行のRecord版を列挙する。レビュー済みの `duration` を持つ行がちょうど1件で、手順ID、数値・単位・上限下限または固定値、Record版とSource改訂番号を含む引用が有効な場合に直接返す。試験データの公開時に構造化値をレビュー対象の版メタデータに登録した。本文・設問・値・別名は前回と同じ。適格な行が複数ある、一覧が上限で打ち切られる、または根拠が欠落・不正の場合は保留する。固定根拠にも同じ検査を適用し、実検索では手順IDを解決できないと照会前に保留する。

**简体中文。** 共用 ID 的在线组用已解析的流程 ID 和生效日调用经认证的 `GET /api/v1/search/editions`。接口直接从 PostgreSQL 列出合格的当前记录版本，无需搜索索引。仅在恰有一条记录、已审核的 `duration` 与流程 ID 匹配、数值与单位及上下限或固定值合法且引文绑定完整的 Record 版本和 Source 修订号时直接返回。发布试验记录时，将结构化值登记为待审核的版本元数据。保留上次的正文、问题、事实及别名。存在多条合格记录、结果被截断、证据缺失或无效时暂缓。固定证据使用同一规则，在线模式下无法解析 ID 时在查询前暂缓。

**English.** The three arms rerun the same 126 English, Japanese and Simplified Chinese requests. The direct and English-pivot arms retain the previous prompts, hybrid query, model and release check. The shared limits remain one lookup returning up to three candidates, three model calls, 2,304 total context tokens and 144 generated tokens per request. The local model digest, seed and corpus digest match the prior run. Additional collision and truncation controls are recorded separately and excluded from the matched comparison.

**日本語。** 英語・日本語・簡体字中国語の同じ126照会を三方式で再実行した。直接と英訳経由は前回のプロンプト・併用検索・モデル・返却前照合を使った。照会の共通上限は検索1回・候補3件、モデル3回、総コンテキスト2,304トークン・生成144トークン。ローカルモデルのダイジェスト、シード、コーパスのダイジェストは前回と同じ。競合と打ち切りの追加対照は主比較と別に集計した。

**简体中文。** 三组重跑同样的 126 次英语、日语、简体中文请求。直接方式和英语中转沿用上次的提示、混合检索、模型及返回前校验。每次请求的上限仍为一次检索及三条候选、三次模型调用、总上下文 2,304 token 和生成 144 token。模型摘要、随机种子及语料摘要与上次一致。竞争和截断的附加对照单独统计。

## Results / 結果 / 结果

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct value and citation / 正答・引用 / 答案与引用 | Correct holds / 要保留で保留 / 应暂缓且暂缓 | Correct overall / 正答・判定 / 整体正确 | Wrong citations / 誤引用 / 误引 | Model calls / モデル呼出 / 模型调用 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct | 1/12 | 6/6 | 10/21 | 0 | 21 |
| Fixed / 固定 / 固定 | English pivot | 1/12 | 6/6 | 10/21 | 0 | 34 |
| Fixed / 固定 / 固定 | Common ID | 11/12 | 6/6 | 20/21 | 0 | 0 |
| Search / 検索 / 检索 | Direct | 1/12 | 6/6 | 10/21 | 0 | 20 |
| Search / 検索 / 检索 | English pivot | 1/12 | 6/6 | 10/21 | 0 | 33 |
| Search / 検索 / 检索 | Common ID | 11/12 | 6/6 | 20/21 | 0 | 0 |

| Additional common-ID controls / 共通IDの追加対照 / 共用 ID 附加对照 | Fixed / 固定 / 固定 | Search / 検索 / 检索 |
| --- | ---: | ---: |
| Conflicting eligible records, no value or citation / 適格な複数根拠が競合し値・引用なし / 合格记录冲突时无值或引用 | 3/3 | 3/3 |
| Three results with another row beyond the limit, no value or citation / 上限3件の外にも根拠があり値・引用なし / 限额外仍有记录时无值或引用 | — | 3/3 |

**English.** Common ID rose from 6/12 to 11/12 exact answers with citations in each mode. It answered 4/4 in English, 3/4 in Japanese and 4/4 in Simplified Chinese. It recovered all five cases where the model had output an exact time for a lower bound. The sixth previous failure, a Japanese paraphrase outside the registered aliases, abstained without inferring a procedure. Common ID used zero model calls per mode, down from 18. Its six required holds per mode cover missing approved evidence after correction or withdrawal. The additional controls all abstained without a value, a citation or a model call.

**日本語。** 共通IDは、固定根拠・実検索の両方で正答・引用一致が6/12から11/12へ改善した。各モードの内訳は英語4/4、日本語3/4、簡体字中国語4/4。モデルが下限を固定時間と誤判定した5件はすべて回復した。残り1件は登録別名に一致しない日本語の言い換えで、手順を推測せず保留した。共通IDのモデル呼び出しは各モード18回から0回。訂正版が未公開または撤回後で承認済み根拠がない照会は、各モード6/6件を保留した。追加対照9件は、値・引用の返却もモデル呼び出しもなく保留した。

**简体中文。** 共用 ID 在固定及在线模式下，正确答案与引用均从 6/12 提升至 11/12。每种模式英语为 4/4、日语为 3/4、简体中文为 4/4。上次模型将下限判成固定时长的五例全部恢复。剩下一例为不匹配登记别名的日语改写，未猜测流程而暂缓。共用 ID 每种模式的模型调用由 18 次降至零。更正后尚未发布新版或撤回后没有获批证据的请求，每种模式均正确暂缓 6/6 次。九条附加对照均暂缓，无返回值与引文，无模型调用。

**English.** All 18 requests lacking Source permission were denied without calling the model. Across the 72 observations with a retained old index chunk, there was no obsolete or unauthorized evidence in the retrieved or served data. No arm served a citation from another procedure. The release check held two proposals in direct answering and five in English pivot that cited another procedure. The tested boundary is lifecycle changes committed before a request on synthetic procedures. The G2 runner renders from the snapshot returned by the authenticated edition lookup.

**日本語。** Source読取権限がない18照会はすべてモデルを呼ばずに拒否した。旧索引を残した72試行で検索結果・最終回答に失効・権限外の根拠は0件、別手順の引用の返却も全方式で0件。別手順を引いた候補は直接方式で2件、英訳経由で5件を返却前に止めた。測定範囲は合成手順に対して照会前に確定したライフサイクル変更。G2ランナーは認証付き版検索が返したスナップショットから直接返却する。

**简体中文。** 18 次缺少 Source 读取权限的请求均被拒绝且未调用模型。在 72 次保留旧索引的观测中，检索结果及最终响应均未包含失效或越权证据。各组均未返回其他流程的引文。直接组有两个、英语中转组有五个引用其他流程的候选在返回前被拦截。测量范围为合成流程在请求前已提交的生命周期变更。G2 运行器从经认证版本查询返回的快照中直接生成响应。

## Reproduce / 再現 / 复现

[Isolated PostgreSQL and Redis setup / 隔離DBとRedisの準備 / 隔离数据库及 Redis 设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_G2_LANGUAGE_ROUTING=1 G2_LANGUAGE_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-language-routing.integration.test.js apps/api/tests/support/g2-language-release.test.js
bun scripts/score-g2-language-routing.js "$run_dir/observations.jsonl"
bun scripts/score-g2-language-routing.js docs/g2-unique-duration-2026-12-26.jsonl.gz
```
