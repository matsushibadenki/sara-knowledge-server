# Procedure IDs from approved passage context / 承認済みの本文から共通IDを解決 / 从已审核正文解析共用 ID

2026-12-26 · [Prior run, evaluation set and official sources / 前回の計測・評価セットと公式出典 / 上次测量、评估集与官方来源](g2-open-duration-2026-12-26.md) · [Observations / 照会ログ / 查询记录](g2-context-duration-2026-12-26.jsonl.gz)

## Context-based resolution / 文脈からの解決 / 基于上下文的解析

**English.** The exact-duration API still checks the documented field name first. For a question about the default recurrence that omits the field, it checks that at least two subject terms from an approved Record title occur in both the question and the passage. It distinguishes recurrence from response wait and requires the approved passage to explicitly support the same default duration and unit as the typed assertion. The resolver uses generic wording for cadence in the three languages, with no procedure aliases or new annotations on the evaluation Records. Multiple matching procedure IDs, missing subject terms, mixed intent or passage/attribute disagreement cause a hold. The fallback is scoped to explicit default recurrence in a short passage of at most 2,000 characters.

**日本語。** 時間回答APIは先に公式項目名を照合する。項目名を省いた既定の実行間隔の照会では、承認済みRecordのタイトルから抽出した対象語が2語以上、質問と本文の両方に現れることを確認する。実行間隔と応答待ちを区別し、本文に明記された既定の間隔と単位が、レビュー済みの構造化値と一致した場合だけ返す。三言語共通の判定方針で頻度・間隔の表現を扱い、手順別の別名や評価Recordの追記は不要。複数IDの競合、対象語の不足、質問意図の混在、本文と構造化値の不一致は保留する。本文による解決は2,000文字以内の抜粋に明記された既定の反復間隔を対象とする。

**简体中文。** 时长 API 先核对官方字段名。若问题省略字段名并询问默认执行间隔，则要求已审核记录标题的至少两个主体词同时出现在问题和正文中。系统区分执行间隔与等待响应时长，并要求正文明确支持与已审核结构化断言一致的默认数值和单位。解析使用三种语言中通用的频率、间隔表述，无需逐流程添加别名或修改评估记录的标注。匹配多个流程、主体词不足、意图混合或正文与断言不符时暂缓。正文回退适用于不超过 2,000 字符的摘录中明确记载的默认执行间隔。

## Matched comparison / 同一条件の比較 / 同条件对照

**English.** Rerun the same thirty questions on the same versioned fixtures, with three arms and two evidence modes for 180 observations. All arms use the revised procedure guard. Direct and English pivot still use the same search, prompts and model for judgment and rendering. English pivot also translates non-English requests. The common-ID arm uses the original question and returns a verified value without model generation. The `lfm3-omni:latest` digest, settings and ceilings match the previous run. The ceiling per request remains three model calls, 2,304 total context tokens, 144 generated tokens, one query API call and three returned evidence items. Timing uses the interleaved local run and includes translation, retrieval, generation and verification where used.

**日本語。** 前回と同じ30問、同じ版付き資料を使い、固定根拠・実検索と三方式の組み合わせで180照会した。返却前の手順照合には三方式で同じ新しい判定を使う。直接方式と英訳経由の検索・プロンプト・判断と文章化に使うモデルは前回と同じで、英訳経由は非英語の質問を先に翻訳する。共通IDは元の質問と検証済みの値で応答し、生成を使わない。 `lfm3-omni:latest` のダイジェスト・設定・予算は前回と一致。各照会はモデル3回、総コンテキスト2,304トークン、生成144トークン、照会API1回、返却候補3件まで。遅延は方式の順序を入れ替えたローカル測定で、実行した翻訳・検索・生成・照合を含む。

**简体中文。** 沿用上次的三十道问题与同一组固定版本资料，使用三种方案及固定证据、在线检索两种模式，共 180 次查询。各组均启用更新后的流程校验。直接与英语中转组沿用相同的检索、提示词、结构化判定及表述模型，中转组继续翻译非英语问题。共用 ID 组使用原始问题，直接返回已核验值，无需模型生成。 `lfm3-omni:latest` 摘要、设置及预算均与上次一致。每次最多调用模型三次、总上下文 2,304 token、生成 144 token、调用查询 API 一次并返回三条候选证据。延迟来自交替执行的本地比较，包括实际执行的翻译、检索、生成和复查。

## Results / 結果 / 结果

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct value and citation / 正答・引用一致 / 正确值与引文 | Correct holds / 要保留で保留 / 应暂缓且暂缓 | False holds / 回答可能で保留 / 可答却暂缓 | Wrong citations / 誤引用 / 误引 | Model calls / モデル呼出 / 模型调用 | p50 / p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct / 直接 / 直接 | 6/21 | 9/9 | 15 | 0 | 43 | 1,541 / 2,013 ms |
| Fixed / 固定 / 固定 | English pivot / 英訳経由 / 英语中转 | 6/21 | 9/9 | 15 | 0 | 65 | 2,234 / 3,496 ms |
| Fixed / 固定 / 固定 | Common ID / 共通ID / 共用 ID | 21/21 | 9/9 | 0 | 0 | 0 | 192 / 813 ms |
| Search / 実検索 / 检索 | Direct / 直接 / 直接 | 6/21 | 9/9 | 15 | 0 | 43 | 1,680 / 2,517 ms |
| Search / 実検索 / 检索 | English pivot / 英訳経由 / 英语中转 | 6/21 | 9/9 | 15 | 0 | 67 | 2,525 / 3,545 ms |
| Search / 実検索 / 检索 | Common ID / 共通ID / 共用 ID | 21/21 | 9/9 | 0 | 0 | 0 | 321 / 950 ms |

**English.** Common ID recovered all three unnamed probe questions in both modes. Each returned the approved 10-second cadence and the pinned citation of the probe interval, and ignored the single-probe response timeout. Correct answers with citations went from 18/21 to 21/21 with zero model calls. Direct and English pivot both went from 5/21 to 6/21. All three arms retrieved the expected Record for all 21 answerable live questions. Both model arms answered the unnamed English question and held the Japanese and Simplified Chinese versions after judgment or rendering failed verification. The 950 ms common-ID search p95 and the previous 963 ms come from two local runs.

**日本語。** 共通IDは固定根拠・実検索とも、項目名を省いた3問すべてで、承認済みのプローブ実行間隔10秒と固定版の引用を返した。単発のプローブの応答待ちは採用しなかった。正答・引用一致は18/21から21/21に改善し、モデル呼び出しは0回だった。直接と英訳経由はそれぞれ5/21から6/21。実検索では全方式が回答可能21件すべてで期待するRecordを取得した。モデルを使う二方式は項目名を省いた英語の設問に答え、日本語・簡体字中国語は判断または文章化が照合を通らず保留した。共通IDの実検索p95は今回950 ms、前回963 msで、別々のローカル測定値。

**简体中文。** 在固定证据与在线检索两种模式下，共用 ID 均恢复了三道省略字段名的探针问题，输出已审核的 10 秒执行间隔及固定版本的引文，排除了单次探针响应超时。正确答案及引文从 18/21 提升至 21/21，模型调用为零。直接与英语中转均从 5/21 提升到 6/21。对于在线模式的 21 道可答题，三组均找到预期记录。两个模型组答对了省略字段名的英语题，日语和简体中文题因结构化判定或表述未通过验证而暂缓。共用 ID 的在线 p95 为 950 毫秒，上次为 963 毫秒，两者来自两次本地运行。

### Changes immediately before release / 応答直前の変更 / 响应前变更

| Committed change / 確定した変更 / 已提交变更 | Verified answer / 確認した応答 / 已核验响应 | Result / 結果 / 结果 |
| --- | --- | ---: |
| Source correction / 出典の訂正 / 更正来源 | HTTP 200 hold / 保留 / 暂缓 | 3/3 |
| Source withdrawal / 出典の撤回 / 撤回来源 | HTTP 200 hold / 保留 / 暂缓 | 3/3 |
| Source scope revoked / 出典読取権限の縮小 / 移除来源读取权限 | HTTP 403, no data / データなし / 无数据 | 3/3 |
| Approve a competing procedure / 競合する手順の承認 / 审批另一条竞争流程 | HTTP 200 hold / 保留 / 暂缓 | 3/3 |

**English.** The late-change trials used the unnamed question in each language. Each trial first prepared a valid contextual answer. The harness then committed a change in the isolated fixture before the final verification snapshot, keeping the original index chunk. The API returned zero invalid procedure IDs, values, text or citations. Each response reflects the final checks of evidence eligibility or credential scope. The original index also retained a superseded chunk throughout the main 180 observations. The comparison runner, procedure-discovery, exact-path and API-contract checks passed. Replaying the archived observations reproduced the score.

**日本語。** 追加12試行では、三言語それぞれの項目名を省いた質問で、有効な回答を準備してから最終スナップショットの前に隔離環境で変更を確定した。元のチャンクを索引に残しても、無効な手順ID・値・本文・引用は一切返らなかった。応答前に適格性と権限を再検証した。主比較180照会でも失効済みチャンクを索引に残した。比較ランナー、手順判定、根拠経路、API契約の試験が通り、保存ログから同じ採点結果を再現できた。

**简体中文。** 后期变更试验使用三种语言中省略字段名的问句。每次先准备合法的上下文答案，再于最终快照前在隔离数据中提交变更，同时保留原索引分块。返回的无效流程 ID、数值、正文及引文均为零。发布前复查了适用性及凭据权限。主对照的 180 次查询也始终保留失效的索引分块。比较程序、流程解析、证据路径及 API 契约检查均通过，归档日志重放得分与原始结果一致。

## Reproduce / 再現 / 复现

Use local Ollama and isolated, migrated PostgreSQL and Redis. / ローカル Ollama とマイグレーション済みの隔離 PostgreSQL・Redis を使う。 / 使用本地 Ollama 及隔离且已迁移的 PostgreSQL、Redis。 [Fixture setup / 試験環境の準備 / 试验环境设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_INTEGRATION=1 RUN_G2_OPEN_DURATION=1 G2_REAL_DURATION_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-real-duration.integration.test.js apps/api/tests/exact-path.integration.test.js \
    apps/api/tests/health.test.js apps/api/tests/support/duration-procedure.test.js
bun scripts/score-g2-real-duration.js "$run_dir/observations.jsonl"
bun scripts/score-g2-real-duration.js docs/g2-context-duration-2026-12-26.jsonl.gz
```
