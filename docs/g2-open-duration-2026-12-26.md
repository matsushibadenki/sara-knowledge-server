# Discovering procedure IDs from reviewed titles / 承認済みタイトルからの共通ID解決 / 从已审核标题解析共用 ID

2026-12-26 · [Previous comparison / 前回比較 / 上次对照](g2-real-duration-2026-12-26.md) · [Observations / 照会ログ / 查询记录](g2-open-duration-2026-12-26.jsonl.gz)

## Corpus / 資料 / 语料

| Reference / 公式資料 / 官方参考 | Reviewed assertions / 確認した値 / 已核验值 | English | 日本語 | 简体中文 |
| --- | --- | --- | --- | --- |
| Kubernetes probe configuration / プローブの設定 / 探针配置 | `periodSeconds` default 10 s · `timeoutSeconds` default 1 s | [Kubernetes](https://kubernetes.io/docs/concepts/workloads/pods/probes/#probe-configuration) | [Kubernetes](https://kubernetes.io/ja/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/) | [Kubernetes](https://kubernetes.io/zh-cn/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/) |
| AWS Fargate task definition / タスク定義 / 任务定义 | `startTimeout` maximum 120 s · `stopTimeout` default 30 s · `healthCheck.interval` default 30 s | [AWS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definition_parameters.html) | [AWS](https://docs.aws.amazon.com/ja_jp/AmazonECS/latest/developerguide/task_definition_parameters.html) | [AWS](https://docs.aws.amazon.com/zh_cn/AmazonECS/latest/developerguide/task_definition_parameters.html) |
| CORS preflight cache / プリフライトのキャッシュ / 预检缓存 | `Access-Control-Max-Age` absent, default 5 s | [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age) | [MDN](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age) | [MDN](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age) |

**English.** None of the six procedures has an entry in the prior router. In baseline `2949b94`, the six AWS and MDN URLs were absent from tracked text and all 28 tracked gzip archives. The Kubernetes probe guide is from a family used in G3 development. Each language has seven answerable questions, including one without a field name, and three intended holds covering two named fields, an underspecified Fargate setting and an unreviewed lower bound. The two Fargate defaults deliberately share 30 seconds and the same source page. Grading distinguishes their Record versions.

**日本語。** 6手順とも前回の手順別ルーターに項目がない。基準コミット `2949b94` の追跡済みテキストとgzip 28本では、AWSとMDNの6 URLは未使用だった。Kubernetesのプローブ資料はG3の開発評価に使用済みの系列。各言語で回答可能7問と要保留3問を用意した。回答可能のうち1問は項目名を省いた。要保留は二つの項目名を挙げた照会、対象の時間設定が不明な照会、未確認の下限の照会。Fargateの二手順は同じ30秒かつ同じ出典ページなので、採点ではRecord版を区別した。

**简体中文。** 六种流程在上一轮的逐项路由表中均无条目。基准提交 `2949b94` 的已跟踪文本及 28 个 gzip 归档中均未出现 AWS 和 MDN 的六个 URL。Kubernetes 探针指南所属系列曾用于 G3 开发评估。每种语言有七道可答题，其中一道省略字段名，以及三道应暂缓题，分别涉及两个字段、未明确的 Fargate 设置及未审核的下限。两个 Fargate 默认值均为 30 秒且来自同一原文页，评分时区分记录版本。

## API and comparison / APIと比較条件 / API 与对照条件

**English.** `POST /api/v1/search/exact-duration` accepts one of `procedure_id` and `question`, plus the date and language. A question uses the documented field name from an approved version title, with exactly one backticked identifier and no per-procedure routing entries. A generic matcher accepts camel-case expansions and common field separators and distinguishes default, upper and lower bounds in all three languages. Multiple procedure IDs or bounds cause abstention. An unknown field, unsupported bound or scan beyond 128 eligible duration titles also causes abstention. This path expects the field to be named in the question. It uses the current approved Record, the applicability date and the pinned Source as its authority. Final verification repeats discovery and locks the selected evidence and credential during response assembly. A failed release returns neither the discovered ID nor the value or citation.

**日本語。** `POST /api/v1/search/exact-duration` は日付・言語に加えて `procedure_id` または `question` のどちらかを受け付ける。質問モードは承認済みRecord版のタイトルにバッククォートで一つだけ記した公式項目名を読み、共通の規則でキャメルケースの展開や区切り文字の違いを吸収する。手順別の別名リストは不要。項目名は質問中に必要で、IDや求める境界が複数、未検証の境界、候補タイトルが128件を超える場合は保留する。正本の承認済みRecord・適用日・出典版を照合し、応答を組み立てる直前に手順解決をやり直す。組み立て中は返却対象の根拠と資格情報をロックする。確認に通らなければ、解決したID・値・引用は返さない。

**简体中文。** `POST /api/v1/search/exact-duration` 接收日期、语言，以及 `procedure_id` 或 `question` 其中之一。问句模式读取已审核记录版标题中唯一一个用反引号标出的官方字段名，通过通用规则识别驼峰拆分与分隔符差异，无需逐流程配置别名。问句需要包含可识别的字段名。遇到多流程、多边界、未核验边界或超过 128 个合格标题时暂缓。读取已审核记录、适用日和固定来源版，在组装响应前重新解析，并锁定待返回的证据和凭据。复查失败时不返回解析出的 ID、数值或引文。

**English.** Three arms use the same evidence corpus, with a shared fixed packet or live confirmed retrieval. Direct and English pivot use the original question for the release gate and use the same model for typed judgment and rendering. English pivot also translates non-English questions. Common ID sends the original question to the exact-duration API and renders the verified value without a model call. The previous model digest, options and per-request ceilings stay fixed. Each request allows at most three model calls, 2,304 total context tokens, 144 generated tokens, one query API call and three evidence items. The exact API's discovery and verification are included in that one API call. Timing includes translation, lookup, generation and verification where used, and excludes fixture setup and warm-up.

**日本語。** 三方式で同じ資料を使い、固定根拠パックと実際の確定検索を比較した。直接・英訳経由は同じモデルで型付きの判断と文章化を行い、返却の手順照合には元の質問を使う。英訳経由は非英語を先に翻訳する。共通IDは元の質問を時間回答APIに渡し、検証された値をモデル呼び出しなしで返す。モデルのダイジェスト・設定・予算上限は前回と同じ。各照会はモデル3回、総コンテキスト2,304トークン、生成144トークン、照会API1回、根拠3件まで。共通IDの発見と再検証はAPI1回に含む。遅延は実行した翻訳・検索・生成・照合を含み、試験データの準備とウォームアップを除く。

**简体中文。** 三组使用同一语料，分别通过共享的固定证据包和在线已确认检索进行对照。直接与英语中转组用同一模型做结构化判定和表述，并以原始问题核对返回的流程。中转组先翻译非英语的问题。共用 ID 组把原始问句发给时长 API，直接输出已核验的数值，调用模型零次。模型摘要、设置和预算沿用上次试验。每次至多调用模型三次、总上下文 2,304 token、生成 144 token、调用查询 API 一次并获取三条证据。精确 API 内部的发现与复查均计入这次调用。延迟计入实际使用的翻译、检索、生成和复查，排除试验准备与预热。

```json
{
  "question": "FargateのLinux 1.4で依存コンテナの準備を待つ start timeout は、最大で何秒にできますか？",
  "as_of": "2026-12-26",
  "language": "ja"
}
```

**Limits / 適用範囲 / 适用范围.** The question route resolves documented identifiers and explicit duration intent. Semantic-only paraphrases remain out of scope. The check covers changes committed before the final verification snapshot and guards the response while holding the selected rows. / 質問モードは公式項目名と明示された時間条件を解決する。項目名がない意味だけの言い換えは対象外。変更の検証は最終スナップショットまでに確定したものを対象とし、返却時は選択した行のロックで保護する。 / 问句模式解析文档字段名与明确的时长意图。仅含语义、不含字段名的改写不在适用范围内。变更试验覆盖最终快照前已提交的变更，组装响应时锁定选中的记录。

## Results / 結果 / 结果

The final local run measured 180 requests, with interleaved arm order. / 最終版で方式の実行順を入れ替え、ローカルで180照会を測定した。 / 最终版本交替运行各组，在本地测量了 180 次请求。

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct value and citation / 正答・引用 / 正确值与引文 | Correct holds / 要保留で保留 / 应暂缓且暂缓 | False holds / 回答可能で保留 / 可答却暂缓 | Wrong citations / 誤引用 / 误引 | Model calls / モデル呼出 / 模型调用 | p50 / p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct / 直接 / 直接 | 5/21 | 9/9 | 16 | 0 | 40 | 1,591 / 2,118 ms |
| Fixed / 固定 / 固定 | English pivot / 英訳経由 / 英语中转 | 5/21 | 9/9 | 16 | 0 | 62 | 2,312 / 3,572 ms |
| Fixed / 固定 / 固定 | Common ID / 共通ID / 共用 ID | 18/21 | 9/9 | 3 | 0 | 0 | 269 / 1,438 ms |
| Search / 実検索 / 检索 | Direct / 直接 / 直接 | 5/21 | 9/9 | 16 | 0 | 40 | 1,919 / 2,578 ms |
| Search / 実検索 / 检索 | English pivot / 英訳経由 / 英语中转 | 5/21 | 9/9 | 16 | 0 | 64 | 2,405 / 3,894 ms |
| Search / 実検索 / 检索 | Common ID / 共通ID / 共用 ID | 18/21 | 9/9 | 3 | 0 | 0 | 384 / 963 ms |

**English.** The previous router resolved none of the 30 questions. Common ID resolved all 18 answerable questions with a recognizable field name, six per language, in both modes. The three remaining answerable questions omit the field name and were held by all arms. Both model arms retrieved the intended pin in all 21 answerable live questions. Their released answers were five English responses each. Direct lost eight typed judgments and five renderings. English pivot lost three typed judgments and nine renderings, and the procedure guard blocked one selection from another procedure. Timing is local and applies to this model and corpus.

**日本語。** 前回のルーターで解決できた質問は30問中0件。共通IDは項目名を照合できる18問を、両モードとも各言語6件ずつ正答して引用した。項目名を省いた回答可能3件は全方式で保留した。実検索の直接方式と英訳経由は回答可能21件すべてで期待する根拠を取得し、正答を返した各5件はいずれも英語だった。直接方式では型付き判断8件と文章化5件が検証を通らなかった。英訳経由では判断3件と文章化9件が検証を通らず、別手順への選択1件も返却前に止めた。遅延値はこのモデルと資料を用いたローカル測定値。

**简体中文。** 上一轮路由器无法解析这 30 道问句中的任何一道。两个模式下，共用 ID 对含可识别字段名的 18 道可答题均输出正确答案及引文，每种语言六道。各组都暂缓了省略字段名的三道可答题。在线检索中，两个模型组在全部 21 道可答题中均取得预期证据，各自实际发布的五条正确答案都是英语。直接组有八次结构化判定和五次表述未通过复查。英语中转组有三次判定、九次表述未通过复查，另有一次选错流程被拦截。延迟为此模型和语料下的本地测量值。

### Late changes / 応答直前の変更 / 响应前变更

| Change / 変更 / 变更 | Verified response / 検証済みの応答 / 已核验响应 | Result / 結果 / 结果 |
| --- | --- | ---: |
| Source correction / 出典の訂正 / 更正来源 | HTTP 200, hold / 保留 / 暂缓 | 3/3 |
| Source withdrawal / 出典の撤回 / 撤回来源 | HTTP 200, hold / 保留 / 暂缓 | 3/3 |
| Source read scope removed / 出典の読取権限縮小 / 移除来源读取权限 | HTTP 403, null data / データなし / 无数据 | 3/3 |

**English.** The index retained an obsolete version throughout all 180 requests. The common-ID API additionally tested nine late changes across the three languages, committed in the local fixture after answer preparation and before final verification. The target chunk remained indexed in every trial. Invalid returned values, text and citations were all zero. The run also passed the exact-path, OpenAPI and title-discovery checks. The score regenerated from the archived log matched the original.

**日本語。** 主比較180照会の間、旧版を索引に残した。共通ID APIの追加9試行では、回答の準備後から最終照合までの間に三言語のローカル試験データを訂正・撤回するか、読取権限を縮小した。対象チャンクの索引が残る状態でも、無効な値・本文・引用の返却は0件。根拠経路・OpenAPI・タイトル照合の試験も通過し、保存ログから再生成した採点結果は元の結果と一致した。

**简体中文。** 主对照的 180 次请求期间均保留旧版本索引。共用 ID API 另测三种语言共九次后期变更，在准备答案后、最终复查前，对本地试验数据提交更正、撤回或读取权限收缩。每次均保留目标索引分块，返回的无效数值、正文及引文均为零。证据路径、OpenAPI 及标题解析检查也通过，归档日志重放分数与原始分数一致。

## Reproduce / 再現 / 复现

Use local Ollama and isolated, migrated PostgreSQL and Redis. / ローカルの Ollama とマイグレーション済みの隔離 PostgreSQL・Redis を使う。 / 使用本地 Ollama 及隔离且已迁移的 PostgreSQL、Redis。 [Fixture setup / 試験環境の準備 / 试验环境设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_INTEGRATION=1 RUN_G2_OPEN_DURATION=1 G2_REAL_DURATION_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-real-duration.integration.test.js apps/api/tests/exact-path.integration.test.js \
    apps/api/tests/health.test.js apps/api/tests/support/duration-procedure.test.js
bun scripts/score-g2-real-duration.js "$run_dir/observations.jsonl"
bun scripts/score-g2-real-duration.js docs/g2-open-duration-2026-12-26.jsonl.gz
```
