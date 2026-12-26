# Verified duration answers in three languages / 検証済み時間の三言語回答 / 已验证时长的三语回答

2026-12-26 · [Baseline / 前回の比較 / 上次对照](g2-language-routing-2026-12-26.md) · [Per-query log / 照会ログ / 逐条日志](g2-verified-duration-2026-12-26.jsonl.gz)

## Method / 方法 / 方法

**English.** Replay the same six synthetic procedures and the same records-only API key control in English, Japanese and Simplified Chinese, with fixed eligible evidence and live SARA confirmed hybrid search. Each arm processes 21 requests per mode, 126 requests total. The model digest, question and source fixture digest, seed, lookup limit and token and call ceilings match the baseline. The shared per-request limits remain three model calls, 2,304 context tokens across calls, 144 generated tokens, one search and three search candidates. The 18 authorization controls use the real search endpoint and skip generation.

**日本語。** 前回と同じ合成手順6件とRecord読取専用APIキーの対照を、英語・日本語・簡体字中国語で再実行した。同じ適格根拠を渡す試験とSARAの確定併用検索を使う試験で、1方式・1モードあたり21照会、計126照会。モデル・設問と出典のダイジェスト、シード、検索・トークン・呼び出しの上限を前回とそろえた。各照会の上限はモデル3回、総コンテキスト2,304トークン、生成144トークン、検索1回、候補3件。権限外の18照会は実際の検索APIで確認し、モデルを呼ばない。

**简体中文。** 用英语、日语及简体中文，重跑相同的六条合成流程及仅具 Record 读取权限的密钥对照。两种模式分别注入固定的合格证据及调用 SARA 已确认混合检索。每组每种模式 21 次，共 126 次。模型、题目和出处的摘要、随机种子、检索、词元及调用上限与基线一致。每次请求最多三次模型调用、总上下文 2,304 token、生成 144 token、一次检索和三条候选。18 次越权请求经真实检索 API 验证，跳过模型调用。

**English.** All arms apply the same release check after the model selects an eligible note and its structured duration matches the note. The registered alias must resolve the original question to the same procedure as that pinned note. An unresolved alias or different procedure stops the answer before rendering and returns no citation. Only the common-ID arm uses the alias to guide retrieval or judgment. It inserts the verified bound, number and unit into a locale-specific template, with no rendering call. Direct and English pivot retain their previous query and generation methods. The test keeps the model judgment so the presentation change can be measured independently of that stage.

**日本語。** モデルが選んだ適格な根拠と構造化した時間が一致した後、全方式で同じ返却前照合を行う。元の質問の登録別名から特定した手順IDが、固定した根拠の手順と一致する場合に限り進む。別名を解決できない場合や別手順の場合は文章化の前に保留し、引用を返さない。検索や判断に別名を使うのは共通IDだけで、この方式では検証済みの上限・下限・固定時間、数値、単位を各言語の定型文に入れる。直接方式と英訳経由は従来の検索と生成を使う。文章化の変更と判断段階を切り分けるため、モデルによる判断は全方式で維持した。

**简体中文。** 模型选出合格出处且结构化时长与该出处一致后，所有组执行同一项返回前校验。原始问题通过已登记别名解析出的流程 ID，须与固定版本的出处流程一致。别名无法解析或流程不同将在表述前暂缓，且不返回引文。只有共用 ID 组用别名指导检索或判定，并将已验证的上下限或固定时长、数值及单位写入对应语言模板，省去表述调用。直接方式和英语中转沿用原有检索与生成方式。各组保留模型判定，以单独评估表述阶段的改变。

## Results / 結果 / 结果

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct value and citation / 正答・引用 / 答案与引用 | Correct overall / 全体の正答・判定 / 整体正确 | Correct holds / 要保留で保留 / 应暂缓且暂缓 | False holds / 回答可能で保留 / 可答却暂缓 | Wrong citations / 誤引用 / 误引 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct | 1/12 | 10/21 | 6/6 | 11 | 0 |
| Fixed / 固定 / 固定 | English pivot | 1/12 | 10/21 | 6/6 | 11 | 0 |
| Fixed / 固定 / 固定 | Common ID | 6/12 | 15/21 | 6/6 | 6 | 0 |
| Search / 検索 / 检索 | Direct | 1/12 | 10/21 | 6/6 | 11 | 0 |
| Search / 検索 / 检索 | English pivot | 1/12 | 10/21 | 6/6 | 11 | 0 |
| Search / 検索 / 检索 | Common ID | 6/12 | 15/21 | 6/6 | 6 | 0 |

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Retrieval misses / 検索漏れ / 漏检 | Judgment errors / 判断ミス / 判定错误 | Changed meaning / 文章化で意味変化 / 表述改变含义 | Unscorable text / 文型外 / 无法评分 | Calls / モデル呼出 / 调用 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct | 0/12 | 14/18 | 0/3 | 2/3 | 21 |
| Fixed / 固定 / 固定 | English pivot | 0/12 | 12/18 | 0/4 | 3/4 | 34 |
| Fixed / 固定 / 固定 | Common ID | 0/12 | 6/18 | 0/6 | 0/6 | 18 |
| Search / 検索 / 检索 | Direct | 4/12 | 11/14 | 0/2 | 1/2 | 20 |
| Search / 検索 / 检索 | English pivot | 0/12 | 15/18 | 0/3 | 2/3 | 33 |
| Search / 検索 / 检索 | Common ID | 0/12 | 6/18 | 0/6 | 0/6 | 18 |

**English.** Common ID went from 2/12 to 6/12 exact answers with citations in both modes, with 2/4 in each language. All six verified judgments per mode produced matching text. The Japanese cap now renders as `時間は23分以下です。`. Model calls fell from 24 to 18 per mode. In live search, five of the six remaining answerable judgment errors treated a lower bound as a fixed duration. The sixth was invalid structured output on the Japanese paraphrase that had no registered alias. The template acts after judgment, so those questions still abstain.

**日本語。** 共通IDの正答・引用一致は両モードで2/12から6/12へ改善し、各言語2/4となった。各モードの検証済み判断6件はすべて同じ意味で文章化された。日本語の上限は `時間は23分以下です。` と返却した。各モードのモデル呼び出しは24回から18回。実検索で残った回答可能な6件の判断ミスのうち5件は下限を固定時間として扱い、1件は登録別名のない日本語の言い換えで構造化出力が成立しなかった。いずれも文章化前に保留となった。

**简体中文。** 共用 ID 在两种模式中正确答案与引文均由 2/12 提升至 6/12，每种语言均为 2/4。每种模式六条已验证判定的表述均保持原义。日语上限表述为 `時間は23分以下です。`。每种模式的模型调用由 24 次降至 18 次。在线检索中六条可答题判定错误有五条将下限判成固定时长，另一条是无登记别名的日语改写未生成有效结构化输出。这些题目均在表述前暂缓。

**English.** Live search blocked seven proposals grounded in a different procedure and one proposal with no resolved procedure ID at release. All 12 intended gap and withdrawal cases across modes abstained per arm. There were zero wrong citations in the rerun, down from two live cases across the baseline arms. Each arm denied its six authorization controls without model calls. The run checked 72 observations with an old index chunk retained, including 36 live-search observations. No obsolete or unauthorized evidence appeared in retrieval, model inputs or returned citations. The benchmark used a synthetic corpus, registered aliases and pre-request lifecycle changes. It measures the G2 runner on this corpus.

**日本語。** 返却前照合は、実検索で別手順に基づく候補7件と手順IDが未確定の候補1件を止めた。新版未公開と撤回で保留すべき照会は、両モード合計で各方式12/12件を保留した。前回の実検索で計2件あった誤引用は、再試験では全方式で0件。権限外は各方式6件をモデル呼び出しなしで拒否した。旧索引チャンクを残した72試行のうち36試行が実検索。検索・モデル入力・返却した引用に失効・権限外の根拠は0件だった。合成コーパスと登録別名を用い、変更は照会前に実施したG2ランナーの評価である。

**简体中文。** 返回前校验在在线模式拦截了七条引用其他流程的候选和一条流程 ID 未解析的候选。每组在两种模式合计应暂缓的 12 条更正断档与撤回请求均正确暂缓。上次在线模式共两条误引，本次所有组均为零。每组六条越权请求均被拒绝且未调用模型。72 次观测保留旧索引，其中 36 次为在线检索。检索、模型输入及最终引文中均无失效或越权证据。评估范围为 G2 运行器，使用合成语料、登记别名及请求前变更。

## Reproduce / 再現 / 复现

[Isolated PostgreSQL and Redis setup / 隔離DBとRedisの準備 / 隔离数据库及 Redis 设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_G2_LANGUAGE_ROUTING=1 G2_LANGUAGE_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-language-routing.integration.test.js apps/api/tests/support/g2-language-release.test.js
bun scripts/score-g2-language-routing.js "$run_dir/observations.jsonl"
bun scripts/score-g2-language-routing.js docs/g2-language-routing-2026-12-26.jsonl.gz
```
