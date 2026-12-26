# Language routing for evidence-grounded answers / 根拠付き回答の三言語経路比較 / 基于证据的回答三语路径对照

2026-12-26 · [Corpus and aliases / 設問と別名 / 题集与别名](../apps/api/tests/support/g2-language-cases.js) · [Per-query log / 照会ログ / 逐条日志](g2-language-routing-2026-12-26.jsonl.gz)

## Method / 方法 / 方法

**English.** Six newly authored operating procedures use English source notes and equivalent questions in English, Japanese, and Simplified Chinese. Four procedures have answerable questions, including one with a published correction. A correction gap and a withdrawal each require abstention. An additional records-only API key query must be denied. Each arm answers the seven cases in each language in both modes, giving 21 requests per mode and arm. Aliases are pre-registered in the fixture and one Japanese paraphrase has no matching registered alias. The procedures, values, and lifecycle events are controlled synthetic data. The questions have no independent human approvals.

**日本語。** 新規に作成した六つの運用手順を英語の出典として使い、同義設問を英語・日本語・簡体字中国語で用意した。回答可能な手順は四つで、うち一つは訂正版を公開した。訂正後の新版未公開と撤回の二つは保留、Record読取専用APIキーの追加照会は権限拒否を期待した。各方式・各試験で、各言語7件、計21照会。別名は試験用に事前登録し、日本語の言い換え1件は登録語と一致しない。手順・値・変更イベントは合成データで、設問の独立した人手承認は未実施。

**简体中文。** 使用六条新编流程的英文出处，构造英语、日语及简体中文等义问题。其中四条可作答，含一条已发布更正版的流程。更正断档与撤回两条应暂缓，另用仅具 Record 读取权限的 API 密钥验证拒绝。每种方案及试验模式每种语言七次，共 21 次查询。预先登记别名，日语中有一道改写题没有匹配的登记别名。流程、值和变更事件均为受控合成数据，题目尚未通过独立人工审核。

| Arm / 方式 / 方案 | Query and judgment / 検索と判定 / 检索与判定 |
| --- | --- |
| Direct / 直接 / 直接 | Original question for both stages / 原文の質問を両段階で使用 / 两阶段均使用原始问题 |
| English pivot / 英訳経由 / 英语中转 | Same model translates non-English questions, then uses English for both stages / 同じモデルで非英語の質問を英訳し、両段階に使用 / 同一模型将非英语问题译成英语，用于两个阶段 |
| Common ID / 共通ID / 共用 ID | Unique registered alias selects the procedure ID for scoped search and judgment. Otherwise use the original question. / 一意の登録別名を手順IDに解決し、検索と判定をその手順に絞る。照合できなければ原文を使う / 用唯一登记别名解析流程 ID，限定检索及判定范围，无法匹配时使用原问题 |

**English.** Fixed mode injects the same eligible source note or empty set into all arms. Search mode calls the live confirmed hybrid endpoint at a common effective date. The denied case calls the API in both modes and makes zero model calls. The corpus stays English in all arms. The model first selects a citation and outputs the typed value, unit and bound. If these match the cited eligible note, the same model renders a one-sentence answer in the question language. We record parseable renderings that change a field and unscorable renderings separately. Either causes abstention at release. Judgment error counts exclude positive cases whose expected evidence was missing from retrieval. The scorer counts those as retrieval misses. Format compliance covers a short, prescribed sentence shape.

**日本語。** 固定根拠試験では全方式に同じ適格な出典、または空の根拠を渡した。検索試験では同じ基準日で実際の確定併用検索を実行した。権限外の試験は両モードでAPIに照会し、モデルを呼ばない。出典は全方式で英語。モデルが先に引用と数値・単位・上限下限を構造化出力し、引用と値が適格な出典に一致した場合に、同じモデルで質問言語の一文を生成した。一文を読んで判定値が変わった回数と、採点形式に合わなかった回数を分けて記録し、どちらも返却前に保留した。正しい根拠を取得できなかった回答可能な照会は検索漏れとして数え、判断ミスの母数から外した。回答文の検証範囲は指定した短い文型。

**简体中文。** 固定证据模式向所有方案提供相同的合格出处或空证据。检索模式在同一生效日调用真实的已确认混合检索。两种模式的越权案例都调用 API 验证拒绝，并且不调用模型。所有方案的出处均为英文。模型先选择引文，并输出结构化的数值、单位与上下限。它们与引用的合格出处一致后，再用同一模型以提问语言生成一句话。分开统计可解析但含义改变的表述以及无法评分的表述，两类响应均在返回前暂缓。可答题若漏检预期证据，计为检索遗漏，从判定错误的分母中排除。表述验证范围为指定的短句格式。

**Shared limits / 共通上限 / 共用上限.** `lfm3-omni:latest`, temperature 0, seed 42. Max 3 model calls, 2,304 context tokens across calls, 144 generated tokens across calls, one confirmed lookup, top 3 results. Translation, judgment, and rendering can generate at most 48, 64, and 32 tokens respectively. English questions skip the translation call. We record actual calls and tokens to show how each arm uses the shared ceiling.

**共通予算。** 英語の質問は翻訳呼び出しを省略し、全方式の実消費を記録する。総上限はモデル3回・コンテキスト2,304トークン・生成144トークン・確定検索1回・上位3件。翻訳・判定・文章化の生成上限は順に48・64・32トークン。

**共用预算。** 英文问题跳过翻译，记录实际用量。总上限为模型调用三次、上下文 2,304 token、生成 144 token、已确认检索一次、最多三条结果。翻译、判定及表述分别最多生成 48、64 及 32 token。

## Results / 結果 / 结果

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Correct overall / 全体正答 / 整体正确 | Correct value and citation / 正答・引用 / 答案与引用 | Retrieval misses / 検索漏れ / 漏检 | Judgment errors / 判断ミス / 判定错误 | Meaning changes / 意味変化 / 含义改变 | Unscorable wording / 文型外 / 表述无法评分 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct | 10/21 | 1/12 | 0/12 | 14/18 | 0/3 | 2/3 |
| Fixed / 固定 / 固定 | English pivot | 10/21 | 1/12 | 0/12 | 12/18 | 0/4 | 3/4 |
| Fixed / 固定 / 固定 | Common ID | 11/21 | 2/12 | 0/12 | 6/18 | 1/6 | 3/6 |
| Search / 検索 / 检索 | Direct | 9/21 | 1/12 | 4/12 | 11/14 | 0/4 | 2/4 |
| Search / 検索 / 检索 | English pivot | 9/21 | 1/12 | 0/12 | 15/18 | 0/9 | 7/9 |
| Search / 検索 / 检索 | Common ID | 11/21 | 2/12 | 0/12 | 6/18 | 1/6 | 3/6 |

| Input / 入力 / 输入 | Arm / 方式 / 方案 | Calls / モデル呼出 / 调用 | Input / output tokens · 入力／出力 · 输入／输出 | p95 |
| --- | --- | ---: | ---: | ---: |
| Fixed / 固定 / 固定 | Direct | 21 | 2,107 / 786 | 1.422 s |
| Fixed / 固定 / 固定 | English pivot | 34 | 2,742 / 875 | 1.958 s |
| Fixed / 固定 / 固定 | Common ID | 24 | 2,329 / 602 | 1.202 s |
| Search / 検索 / 检索 | Direct | 22 | 2,787 / 757 | 1.511 s |
| Search / 検索 / 检索 | English pivot | 39 | 4,207 / 879 | 1.852 s |
| Search / 検索 / 检索 | Common ID | 24 | 2,378 / 602 | 1.229 s |

**English.** In live search, direct retrieval missed one Japanese and three Simplified Chinese answers. Both alternatives retrieved all 12 answerable records. The Japanese paraphrase without an alias fell back to its original question and found the right record, then failed judgment. The English pivot found more evidence but tied direct answering on overall quality. Common ID chose the correct value, constraint and citation in 6/12 answerable cases before rendering in both modes, and delivered 2/12. Every delivered correct value with citation was in English. In Japanese, the model rendered a maximum of 23 minutes as a minimum in both modes. The verifier withheld both. Some other renderings preserved an apparent duration but missed the required format, including a bare Japanese duration where the test required the exact-duration marker. These count as unscorable. Each of direct and English pivot cited a different authorized procedure once during a gap. The common-ID arm had no such misscope citation.

**日本語。** 検索付きの直接方式は日本語1件と簡体字中国語3件を取り逃がした。英訳経由と共通IDは回答可能な12件をすべて取得した。登録別名に一致しなかった日本語の言い換えは原文検索で根拠が見つかったが、判断で失敗した。英訳経由は検索漏れを減らしたが、最終正答は直接方式と同数。共通IDは両モードとも文章化前に12件中6件で値・条件・引用が正しく、返却時の正答は2件だった。正答と引用を返せたのは英語だけ。日本語では「最大23分」が両モードで「23分以上」に変わり、いずれも返却前に保留した。「時間は62秒です」のように固定時間の指定語を省いた回答もあり、文型外として集計した。検索付きの直接方式と英訳経由は訂正後の新版未公開時に、権限内の別手順を1件ずつ誤引用した。共通IDではこの誤引用は0件だった。

**简体中文。** 在线检索时，直接方案漏检一道日语题及三道简体中文题。另外两种方案均检索出 12 条可答记录。未匹配登记别名的日语改写回退到原问题并检索到正确出处，随后判定失败。英语中转减少了漏检，最终正确数与直接方案相同。共用 ID 在两种模式中均有 6/12 次在表述前正确选出值、约束及引文，最终成功返回 2/12。成功返回的正确值与引文均为英语。两种模式中模型都把日语的「最多 23 分钟」表述成「至少 23 分钟」，均在返回前被拦截。另有表述显示了时长但未满足指定句型，例如日语省略了固定时长标记，归为无法评分。在线模式中，直接与英语中转在更正断档时各误引一条有权限的其他流程。共用 ID 的此类误引为零。

**English.** Across 126 observations, 72 retained an old index chunk, including 36 live searches. Forbidden evidence in returned search results, model inputs, and served citations was zero. All 18 unauthorized requests were denied without model calls. The benchmark took 114.90 s including fixture work and model warm-up. Its scope is one local model, one seed, short structured answers, controlled lifecycle changes before each request, and a small English-only synthetic corpus. The measured improvement covers retrieval on this fixture. Multilingual answer parity remains unverified.

**日本語。** 126試行中72試行で旧索引チャンクを残し、うち36試行は実検索だった。検索結果・モデル入力・返却した引用に失効・権限外の根拠は0件。権限外の18照会はすべてモデル呼び出しなしで拒否した。試験全体は試験データ準備とモデルのウォームアップを含め114.90秒。評価範囲はローカルモデル1種、1 seed、短い構造化回答、照会前に起きる制御された変更、英語のみの小規模合成コーパス。確認できた改善はこの試験での検索までで、三言語の回答品質の同等性は未確認。

**简体中文。** 126 次试验中有 72 次保留旧索引分块，其中 36 次进行在线查询。在搜索结果、模型输入及最终引用中，失效或越权证据为零。18 次越权请求均被拒绝且未调用模型。包括试验数据准备及模型预热在内，整体耗时 114.90 秒。范围为一个本地模型、一个随机种子、简短的结构化回答、请求前受控变更及小规模英文合成语料。结果证实了在本试验中的检索改善，三种语言的回答质量尚未达到已验证的等效。

## Reproduce / 再現 / 复现

[Isolated PostgreSQL and Redis setup / 隔離DBとRedisの準備 / 隔离数据库及 Redis 设置](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_G2_LANGUAGE_ROUTING=1 G2_LANGUAGE_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-language-routing.integration.test.js
bun scripts/score-g2-language-routing.js "$run_dir/observations.jsonl"
```

Model digest / モデルのダイジェスト / 模型摘要

`8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09`
