# Unnamed duration bounds and response waits / 項目名を省いた上下限と応答待ち / 省略字段名的时长上下限与响应等待

2026-12-26 · [Previous comparison / 前回比較 / 上次对照](g2-context-duration-2026-12-26.md) · [Observations / 照会ログ / 查询记录](g2-bounds-duration-2026-12-26.jsonl.gz)

## Official evidence / 公式資料 / 官方资料

| Source / 出典 / 来源 | Reviewed facts / 確認した値 / 已核验值 | English | 日本語 | 简体中文 |
| --- | --- | --- | --- | --- |
| AWS Application Load Balancer target health checks / ALBターゲットのヘルスチェック / ALB 目标运行状况检查 | Check interval 5–300 s · per-check response wait 2–120 s · default wait for instance 5 s and for Lambda 30 s | [AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html) | [AWS](https://docs.aws.amazon.com/ja_jp/elasticloadbalancing/latest/application/target-group-health-checks.html) | [AWS](https://docs.aws.amazon.com/zh_cn/elasticloadbalancing/latest/application/target-group-health-checks.html) |
| Google Cloud Run request timeout / Cloud Runリクエストのタイムアウト / Cloud Run 请求超时 | Service default wait 5 min · minimum configurable in the console 1 s | [Google Cloud](https://docs.cloud.google.com/run/docs/configuring/request-timeout) | [Google Cloud](https://docs.cloud.google.com/run/docs/configuring/request-timeout?hl=ja) | [Google Cloud](https://docs.cloud.google.com/run/docs/configuring/request-timeout?hl=zh-cn) |

The six URLs enter the development inventory used by the G2 holdout check. / 今後のG2独立評価の重複チェックに使う開発出典一覧へ、6件のURLを収録した。 / 六个 URL 已纳入 G2 独立评估去重使用的开发来源清单。 [Inventory / 出典一覧 / 来源清单](../apps/api/tests/support/g2-bounds-development-sources.json)

**English.** Neither source family appeared in the tracked text or 30 tracked gzip archives of baseline `26aa370`. The corpus uses short paraphrases of the official passages. Each language has eight answerable questions and four required holds. The questions omit the official field names. Held cases cover the ALB default without a target type, the upper bound with interval and response wait both mentioned, a question asking for both ends of a range, and a Cloud Run recurrence for which the corpus provides only response-wait evidence.

**日本語。** 基準コミット `26aa370` の追跡済みテキストとgzipアーカイブ30本に、両方の資料系列のURLがないことを確認した。評価には公式本文を短く言い換えた抜粋を用いた。各言語に回答可能8問と要保留4問があり、質問には公式項目名を入れていない。要保留は、ターゲット種別がないALBの既定値、実行間隔と応答待ちのどちらの上限か曖昧な照会、上下限を同時に求める照会、応答待ちの根拠しかないCloud Runの実行間隔の照会。

**简体中文。** 基准提交 `26aa370` 的已跟踪文本及 30 个 gzip 归档中均未发现这两个来源系列的 URL。语料使用官方段落的简短转述。每种语言有八道可答题和四道应暂缓题，问句均省略官方字段名。应暂缓题包括未指定目标类型的 ALB 默认值、混问执行间隔与响应等待的上限、同时询问范围两端，以及语料只有响应等待证据的 Cloud Run 执行间隔。

## Resolution and protocol / 解決方法と比較条件 / 解析和试验条件

**English.** With a field omitted, the resolver combines the question's subject, duration role and requested operator. A single approved passage must corroborate the subject and distinguish recurrence from response wait. A default requires a default statement, while a minimum or maximum requires the corresponding endpoint of a stated range or a matching explicit bound. The amount and unit must match the reviewed structured assertion. Bounds of one procedure share an ID and remain separately pinned assertions. A question selects its requested operator, and duplicate eligible assertions for that operator cause a hold. The resolver requires one eligible procedure and holds mixed roles, ambiguous subjects and insufficient passages. The fieldless path covers one duration with a recognized role per question.

**日本語。** 項目名がない場合は、質問の対象、時間の種類、既定値・下限・上限のどれかを照合する。承認済みの同じ抜粋に対象と役割が現れ、実行間隔と応答待ちを区別できることを求める。既定値は既定と明記された値から、下限・上限は記載範囲の対応する端点または明記された境界から確認する。抽出した値と単位は承認済みの構造化根拠と一致する必要がある。同じ手順の上下限は共通IDを共有し、各根拠の版は個別に固定する。質問に合う境界の根拠が複数ある場合や、対象・時間の種類・根拠を一意に確定できない場合は保留する。項目名を省いた形式では、1問につき一種類の時間を扱う。

**简体中文。** 省略字段名时，解析器综合核对问题的主体、时长用途及所求类型，即默认值、下限或上限。同一段已审核正文须支持主体，并明确区分执行间隔与响应等待。默认值须有明确表述，下限或上限须与已记载范围的对应端点或明确边界一致。由正文得到的值和单位必须匹配已审核的结构化断言。同一流程的上下限共用 ID，各证据独立固定版本。若所求边界有多个合格证据，或无法唯一确定主体、时长用途及证据，系统暂缓。省略字段名的路径每次处理一种明确用途的时长。

**English.** The three arms use the same corpus, fieldless procedure guard, model and total budgets. The two modes are shared fixed evidence and live confirmed search. Direct and English pivot use the same model for typed judgment and rendering, and the pivot translates non-English inputs. The common-ID arm reads and checks the approved value directly without model generation. The model is `lfm3-omni:latest`, with the previous digest and ceilings of three model calls, 2,304 total context tokens, 144 generated tokens, one query API call and three returned evidence items per question. The measurement is local, with interleaved arm order and the time for each used stage included.

**日本語。** 三方式で同じ資料、項目名を省いた照会の手順照合、モデル、予算を使った。固定根拠を共有する場合と実際の確定検索の二つを比較した。直接・英訳経由は同じモデルで構造化判断と文章化を行い、英訳経由では非英語の質問を翻訳する。共通IDは生成せず、承認済みの値を直接確認して返す。前回の `lfm3-omni:latest` のダイジェストと予算を踏襲し、照会ごとにモデル呼び出し3回、総コンテキスト2,304トークン、生成144トークン、照会API1回、返却根拠3件を上限とした。方式の順序を入れ替えたローカル測定で、実行された各処理の時間を含む。

**简体中文。** 三组使用同一语料、同一套省略字段名的流程校验、同一模型及总预算。比较共享固定证据与在线已确认检索两种模式。直接和英语中转组使用同一模型做结构化判定及表述，中转组还翻译非英语问句。共用 ID 组直接核验并返回已审核的值，无需模型生成。沿用上次 `lfm3-omni:latest` 模型摘要，每题上限仍为三次模型调用、总上下文 2,304 token、生成 144 token、调用查询 API 一次并返回三条证据。测量在本地交替运行并计入实际使用的处理阶段。

## Results / 結果 / 结果

Thirty-six questions, two input modes and three arms yielded 216 observations. / 36問を二つの入力条件と三方式で比較し、216照会を記録した。 / 三十六道题在两种输入模式及三种方案下共记录 216 次查询。

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct value and citation / 正答・引用一致 / 正确值与引文 | Correct holds / 要保留で保留 / 应暂缓且暂缓 | False holds / 回答可能で保留 / 可答却暂缓 | Wrong citations / 誤引用 / 误引 | Model calls / モデル呼出 / 模型调用 | p50 / p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct / 直接 / 直接 | 2/24 | 12/12 | 22 | 0 | 45 | 1,658 / 2,401 ms |
| Fixed / 固定 / 固定 | English pivot / 英訳経由 / 英语中转 | 2/24 | 12/12 | 22 | 0 | 68 | 2,391 / 3,677 ms |
| Fixed / 固定 / 固定 | Common ID / 共通ID / 共用 ID | 24/24 | 12/12 | 0 | 0 | 0 | 313 / 1,502 ms |
| Search / 実検索 / 检索 | Direct / 直接 / 直接 | 2/24 | 12/12 | 22 | 0 | 43 | 1,780 / 3,421 ms |
| Search / 実検索 / 检索 | English pivot / 英訳経由 / 英语中转 | 2/24 | 12/12 | 22 | 0 | 67 | 2,425 / 3,861 ms |
| Search / 実検索 / 检索 | Common ID / 共通ID / 共用 ID | 24/24 | 12/12 | 0 | 0 | 0 | 294 / 891 ms |

**English.** Common ID returned 8/8 correct values and exact pinned citations per language in both modes. It resolved nine minimums, six maximums and nine defaults, covering six interval questions and eighteen response-wait questions. In live search, direct retrieved all 24 expected pins and English pivot retrieved 21. Each model arm released two correct defaults in English. Each held 22 answerable cases, with twelve judgments unverified, five picks of the wrong operator and five renderings unverified. Pins distinguish the setting and boundary even when facts share an official URL. The latencies describe one local run.

**日本語。** 共通IDは固定・実検索とも、各言語8/8件で値と固定版の引用が一致した。内訳は下限9件・上限6件・既定9件で、実行間隔6件と応答待ち18件を区別した。実検索で期待する版を取得できたのは直接24件、英訳経由21件。モデルを使った二方式は各2件の英語の既定値を正しく返した。両方式とも回答可能22件を保留し、内訳は判断の照合不通過12件、境界の取り違え5件、文章化の照合不通過5件だった。同じ公式URLの根拠でも、設定と境界ごとに固定版を区別して採点した。遅延はローカル1回の測定値。

**简体中文。** 固定及在线模式下，共用 ID 每种语言均有 8/8 条正确值及准确的固定版引文。共解析九条下限、六条上限及九条默认值，区分六道执行间隔题和十八道响应等待题。在线模式中，直接组取得全部 24 条预期证据，英语中转组取得 21 条。两个模型组各正确输出两道英语默认值题，各暂缓 22 道可答题，原因分别为十二次判定未通过核验、五次选错边界及五次表述未通过核验。即使官方 URL 相同，评分仍区分设置、边界和固定记录版本。延迟来自一次本地运行。

### Changes before final verification / 最終確認前の変更 / 最终复查前变更

| Change / 変更 / 变更 | Verified response / 確認した応答 / 已核验响应 | Result / 結果 / 结果 |
| --- | --- | ---: |
| Approve a competing minimum interval / 競合する最短間隔を承認 / 审批另一条竞争的最短间隔 | HTTP 200, hold / 保留 / 暂缓 | 3/3 |
| Correct the minimum response wait / 最短の応答待ちを訂正 / 更正最短响应等待 | HTTP 200, hold / 保留 / 暂缓 | 3/3 |
| Withdraw the default response wait / 既定の応答待ちを撤回 / 撤回默认响应等待 | HTTP 200, hold / 保留 / 暂缓 | 3/3 |
| Remove Source access for the maximum response wait / 最長の応答待ちの出典読取権限を縮小 / 移除最长响应等待来源的读取权限 | HTTP 403, null data / データなし / 无数据 | 3/3 |

**English.** The common-ID API first prepared a valid answer to an unnamed question. The harness committed the change before its final verification snapshot, leaving the original chunk indexed. Invalid IDs, values, text and citations served were all zero. Each assertion used a separate local Source copy, including assertions from the same public URL. The sibling bound or default of the same procedure was checked after selective correction and withdrawal, and its own valid citation still returned in all six checks. Obsolete index chunks also remained during the main comparison, where no arm retrieved an obsolete pin.

**日本語。** 共通ID APIで項目名のない質問に対して有効な回答を準備し、最終照合のスナップショット前に変更を確定した。元のチャンクが索引に残っていても、無効な手順ID・値・本文・引用の返却は0件だった。同じ公式URLを使う場合も、試験では各断言に別々のローカルSourceを割り当てた。一方だけを訂正・撤回した後も、同じ手順で影響を受けない別の境界または既定値を照会し、6件すべてで対応する有効な引用を取得した。主比較でも失効版を索引に残し、全方式で失効版を取得しなかった。

**简体中文。** 共用 ID API 先为省略字段名的问题准备合法答案，再于最终复查快照前提交变更，同时保留原索引分块。返回的无效流程 ID、数值、正文及引文均为零。即使来自同一个公开 URL，每项断言也使用单独的本地 Source 副本。选择性更正或撤回后，再查询同一流程另一条未受影响的边界或默认值，六次均返回了对应的有效引文。主对照也保留失效索引分块，所有组都未检索到失效记录版本。

## Reproduce / 再現 / 复现

Use local Ollama and isolated, migrated PostgreSQL and Redis. / ローカル Ollama とマイグレーション済みの隔離 PostgreSQL・Redis を使う。 / 使用本地 Ollama 及隔离且已迁移的 PostgreSQL、Redis。 [Fixture setup / 試験環境の準備 / 试验环境设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_INTEGRATION=1 RUN_G2_BOUNDS_DURATION=1 G2_REAL_DURATION_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-real-duration.integration.test.js apps/api/tests/exact-path.integration.test.js \
    apps/api/tests/health.test.js apps/api/tests/support/duration-procedure.test.js
bun scripts/score-g2-real-duration.js "$run_dir/observations.jsonl"
bun scripts/score-g2-real-duration.js docs/g2-bounds-duration-2026-12-26.jsonl.gz
```
