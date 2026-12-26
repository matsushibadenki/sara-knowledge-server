# Trilingual duration answers on real documents / 三言語の実文書による時間回答比較 / 三语真实文档的时长回答对照

2026-12-26 · [Synthetic comparison / 合成データの比較 / 合成数据对照](g2-resolved-duration-2026-12-26.md) · [Observations / 照会ログ / 查询记录](g2-real-duration-2026-12-26.jsonl.gz)

## Corpus / 資料 / 语料

| Evidence / 根拠 / 证据 | Expected duration / 期待値 / 预期时长 | English | 日本語 | 简体中文 |
| --- | --- | --- | --- | --- |
| Lambda Event Function default / Lambdaイベント関数の既定値 / Lambda 事件函数默认值 | 3 s | [AWS](https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html) | [AWS](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/configuration-timeout.html) | [AWS](https://docs.aws.amazon.com/zh_cn/lambda/latest/dg/configuration-timeout.html) |
| SQS visibility default / SQS可視性の既定値 / SQS 默认可见性超时 | 30 s | [AWS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html) | [AWS](https://docs.aws.amazon.com/ja_jp/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html) | [AWS](https://docs.aws.amazon.com/zh_cn/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html) |
| Kubernetes Pod termination grace default / Pod終了猶予の既定値 / Pod 默认终止宽限期 | 30 s | [Kubernetes](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/) | [Kubernetes](https://kubernetes.io/ja/docs/concepts/workloads/pods/pod-lifecycle/) | [Kubernetes](https://kubernetes.io/zh-cn/docs/concepts/workloads/pods/pod-lifecycle/) |
| Firefox inactive-tab timer, desktop and Android / Firefoxの非アクティブタブのタイマー、デスクトップ・Android / Firefox 非活动标签页定时器，桌面端与 Android | ≥1 s · ≥15 min | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout#timeouts_in_inactive_tabs) | [MDN](https://developer.mozilla.org/ja/docs/Web/API/Window/setTimeout) | [MDN](https://developer.mozilla.org/zh-CN/docs/Web/API/Window/setTimeout) |

**English.** Use five reviewed assertions paraphrased from four official reference pages per locale. All twelve pages were accessible and contained the scoped facts above. Checking baseline `9c843b5` found no source URL matches in tracked text or 27 tracked gzip archives. Two questions require abstention. One omits the Firefox platform and the other asks SQS FIFO retention, which is absent from these excerpts. SQS visibility and Pod termination deliberately share a numeric value. The two Firefox procedures share a page URL but have distinct version-pinned citations and different bounds. The benchmark scores the underlying procedure pin independently of the value.

**日本語。** 各言語で公式資料4ページを使い、五つの事実を要約してレビュー済みの情報として登録した。12ページとも確認でき、上表の条件と値を照合した。基準コミット `9c843b5` の追跡済みテキストとgzipファイル27本に該当URLはなかった。保留対象は、Firefoxの端末種別を省いた設問と、収録した抜粋に記述のないSQS FIFOの保存期間の設問。SQS可視性とPod終了猶予は同じ数値で、Firefoxの二手順は同じページURLを持つが、値と固定したRecord版が異なる。数値の正しさと手順・引用の一致を照合した。

**简体中文。** 每种语言使用四页官方参考文档的转述，登记五条已审核断言。十二页文档均可访问，且包含上表所列的适用条件与数值。基准提交 `9c843b5` 的跟踪文本和 27 个 gzip 文件均未出现对应源 URL。两道题应暂缓，一道省略 Firefox 平台，另一道询问本语料缺少的 SQS FIFO 保留时间。SQS 可见性与 Pod 终止宽限期的数字相同。两个 Firefox 流程使用同一页面 URL，但数值和固定的记录版本不同。评分同时核对数值、流程及引文。

## Method / 方法 / 方法

**English.** Independently load each language's corpus into an isolated fixture. The three arms receive the same language's passages, either through a fixed packet with distractors or SARA's live confirmed search. Direct and English pivot use the same model for typed judgment and localized rendering. The pivot also uses that model to translate non-English questions. All arms check procedure identity before releasing an answer. Common ID uses catalog cues for product, operation and platform, then calls `/search/exact-duration` using typed reviewed metadata and current Source and Record pins. No scope is inferred when the platform is ambiguous. The same model digest and limits from the synthetic comparator apply to all arms. Each mode and arm has 21 requests, with five answerable and two hold cases per language. The per-request ceilings are three model calls, 2,304 context tokens, 144 generated tokens, one lookup and three returned candidates. Measure in-process elapsed request time, including translation, lookup, generation and verification when used. Exclude fixture setup and the single warm-up.

**日本語。** 言語ごとに試験データを作り直して隔離した。同じ言語の資料を、候補を含む固定パックまたはSARAの実際の確定検索で三方式に渡した。直接方式と英訳経由は同じモデルで型付きの判断と質問言語の文章化を行い、英訳経由では非英語の質問の翻訳にもそのモデルを使った。全方式で返却前に手順IDを照合し、共通ID方式はカタログの製品・作業・端末種別の手掛かりで解決してから `/search/exact-duration` を呼ぶ。端末が曖昧なら保留する。モデルのダイジェストと予算は合成試験と同じ。各方式・各試験は21照会、各言語は回答可能5件と要保留2件。各照会はモデル3回、総コンテキスト2,304トークン、生成144トークン、検索1回、候補3件を上限とした。遅延はプロセス内の実時間で、実行した翻訳・検索・生成・照合を含み、データ準備とウォームアップを除く。

**简体中文。** 各语言分别加载到隔离的试验数据中。各组使用同一语言资料，分别通过含干扰项的固定证据包或 SARA 在线已确认检索获取。直接与英语中转使用同一模型做结构化判定及本地化表述，中转组还用它翻译非英语问题。各组在返回前校验流程 ID。共用 ID 用目录中的产品、操作和平台线索解析，再调用 `/search/exact-duration`。平台不明确时暂缓。模型摘要和预算沿用合成试验。每组每种模式 21 次，每种语言五条可答、两条应暂缓。每次上限为模型三次、总上下文 2,304 token、生成 144 token、检索一次、返回三条候选。延迟为进程内实际时间，计入实际执行的翻译、查询、生成及核验，排除数据准备和预热。

## Results / 結果 / 结果

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct value and citation / 正答・引用 / 正确值与引文 | Correct holds / 要保留で保留 / 应暂缓且暂缓 | False holds / 回答可能で保留 / 可答却暂缓 | Wrong citations / 誤引用 / 误引 | Model calls / モデル呼出 / 模型调用 | p50 / p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct | 4/15 | 6/6 | 11 | 0 | 26 | 1,711 / 2,135 ms |
| Fixed / 固定 / 固定 | English pivot | 5/15 | 6/6 | 10 | 0 | 43 | 2,886 / 3,375 ms |
| Fixed / 固定 / 固定 | Common ID | 15/15 | 6/6 | 0 | 0 | 0 | 465 / 994 ms |
| Search / 検索 / 检索 | Direct | 4/15 | 6/6 | 11 | 0 | 29 | 2,090 / 2,476 ms |
| Search / 検索 / 检索 | English pivot | 4/15 | 6/6 | 11 | 0 | 42 | 2,610 / 3,280 ms |
| Search / 検索 / 检索 | Common ID | 15/15 | 6/6 | 0 | 0 | 0 | 469 / 1,032 ms |

**English.** Common ID answered 5/5 in each language in both modes. For example, it distinguished an inactive Firefox tab on a PC (minimum 1 second) from one on Android (minimum 15 minutes), and held the question without a platform. On live search, direct and common ID retrieved the expected Record in all 15 answerable queries. The English-pivot arm missed three, two in Japanese and one in Simplified Chinese. Its release check also blocked four proposals that selected another procedure. Live direct answering failed verification on seven typed judgments and four renderings of answerable questions. The latency figures describe one interleaved local run. Common ID had a reviewed catalog of procedure cues and typed values for these five operations.

**日本語。** 共通IDは両モードとも各言語5/5件で正答と引用が揃った。PCのFirefoxで裏に回したタブは最低1秒、Android版は最低15分と区別し、端末指定がなければ保留した。実検索では直接と共通IDが回答可能15件の根拠をすべて取得し、英訳経由は日本語2件と簡体字中国語1件を取り逃がした。英訳経由では別手順を選んだ4件も返却前に止めた。実検索の直接方式は回答可能な設問のうち、型付きの判断7件と文章化4件が照合を通らなかった。遅延は実行順を入れ替えたローカル1回分。共通IDはこの五手順の解決用語と型付きの値を事前登録している。

**简体中文。** 共用 ID 两种模式下每种语言均有 5/5 条的答案及引文正确。它区分电脑上 Firefox 后台标签页的下限 1 秒与 Android 的下限 15 分钟，在未指定平台时暂缓。在线模式下，直接与共用 ID 两组均找到全部 15 条可答题的预期记录。英语中转漏检日语两条及简体中文一条，返回前还拦截了四条选错流程的候选。直接组在线模式下有七次结构化判定及四次表述未通过校验。延迟来自一次交替执行的本地运行。共用 ID 预先登记了五种流程的解析词及结构化值。

| Late mutation / 応答直前の変更 / 响应前变更 | Expected response / 期待する応答 / 预期响应 | Result / 結果 / 结果 |
| --- | --- | ---: |
| Source correction / 出典の訂正 / 更正来源 | HTTP 200 abstention with no value, text or citation / 値・文・引用なしで保留 / 无值、文本或引文的暂缓 | 3/3 |
| Source withdrawal / 出典の撤回 / 撤回来源 | HTTP 200 abstention with no value, text or citation / 値・文・引用なしで保留 / 无值、文本或引文的暂缓 | 3/3 |
| Remove Source read scope / Source読取権限を削除 / 移除 Source 读取权限 | HTTP 403 with no data / データなしのHTTP 403 / 无数据的 HTTP 403 | 3/3 |

**English.** Every main query ran with the older Lambda pin still indexed. Returned candidates contained zero obsolete pins, and all arms returned zero wrong citations. Nine additional requests prepared a valid answer from the real Lambda clause before an internal test hook committed a local Source correction, withdrawal or credential scope change. The obsolete or access-restricted chunk remained indexed in all nine. Zero invalid values, text or citations were served. The mutations changed the local SARA fixtures. The late-change results cover the common-ID API up to its final verification snapshot and locked response assembly.

**日本語。** 主比較126照会ではLambdaの旧版チャンクを索引に残した。検索候補に失効版は混ざらず、全方式で誤引用0件だった。追加9照会ではLambdaの実資料から有効な候補を用意し、内部の試験フックでローカルSARA上の出典訂正・撤回、またはキーの読取権限縮小を確定してから、最終確認へ進めた。9件すべてで対象の索引チャンクが残っており、無効な値・回答文・引用の返却は0件。競合試験の範囲は共通ID APIの最終スナップショットとロック下の応答組み立てまで。

**简体中文。** 主比较的 126 次请求期间均保留 Lambda 旧版本的索引，候选中失效版本为零，各组误引为零。额外九次请求先以真实 Lambda 条款准备有效候选，再通过内部试验钩子在本地 SARA 提交来源更正、撤回或密钥权限收缩后进入最终复查。九次均保留相关索引分块，返回的无效值、文本及引文为零。竞争试验范围为共用 ID API 的最终验证快照及锁保护下的响应组装。

## Reproduce / 再現 / 复现

[Isolated PostgreSQL and Redis setup / 隔離DBとRedisの準備 / 隔离数据库及 Redis 设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_INTEGRATION=1 RUN_G2_REAL_DURATION=1 G2_REAL_DURATION_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-real-duration.integration.test.js apps/api/tests/exact-path.integration.test.js apps/api/tests/health.test.js
bun scripts/score-g2-real-duration.js "$run_dir/observations.jsonl"
bun scripts/score-g2-real-duration.js docs/g2-real-duration-2026-12-26.jsonl.gz
```
