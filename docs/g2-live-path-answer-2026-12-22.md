# Live exact-path answers / 実環境での経路からの厳密値回答 / 在线路径精确回答

2026-12-22 · [Previous offline replay / 前回のオフライン比較 / 上次离线回放](g2-verified-path-answer.md)

## Corpus and comparison / 資料と比較方法 / 语料及对照

**English.** Three Python 3.13 workflows ask for a documented method on an object after construction. English, Japanese, and Simplified Chinese each provide the constructor passage, the target method passage, and a related method as a distractor. All 27 anchors were checked on the nine localized official manual pages. At baseline commit `b4c2868`, those three manual-page families had no URL matches in tracked text or the 17 tracked compressed evaluation logs, including when other Python versions were considered. The benchmark stores localized paraphrases with structured edges and URLs. Each request declares the two-edge path and the field to return.

**日本語。** Python 3.13の三つの手順で、生成したオブジェクトのメソッド名を尋ねた。英語・日本語・簡体字中国語のそれぞれで、生成方法の箇所、目的のメソッドの箇所、紛らわしい別メソッドの箇所を用意した。公式マニュアル9ページで27アンカーの存在を確認した。試験前のコミット `b4c2868` で追跡されていたテキストと圧縮評価ログ17本には、Pythonの別版も含め、この三つの文書系列のURLはなかった。試験Recordには各言語の要約と構造化した関係、アンカー付きURLを記録し、照会時に二段の経路と返すフィールドを指定した。

**简体中文。** 使用 Python 3.13 的三个流程，询问对象构造后使用的文档方法。英语、日语和简体中文各包含构造方法的段落、目标方法的段落及作为干扰项的相近方法。已核对 9 个本地化官方页面上的全部 27 个锚点。在基准提交 `b4c2868` 的跟踪文本和 17 个压缩评估日志中未发现这三类文档的 URL，检查包含 Python 的其他版本。测试记录保存本地化转述、结构化关系及带锚点的 URL。请求显式声明两步路径及返回字段。

| Workflow / 手順 / 流程 | Exact value / 厳密値 / 精确值 | Official manual / 公式マニュアル / 官方手册 |
| --- | --- | --- |
| Array → plain list / 配列→リスト / 数组→普通列表 | `array.tolist` | [English](https://docs.python.org/3.13/library/array.html#array.array.tolist) · [日本語](https://docs.python.org/ja/3.13/library/array.html#array.array.tolist) · [简体中文](https://docs.python.org/zh-cn/3.13/library/array.html#array.array.tolist) |
| Text wrapper → one string / 折り返し→単一文字列 / 自动换行→单字符串 | `TextWrapper.fill` | [English](https://docs.python.org/3.13/library/textwrap.html#textwrap.TextWrapper.fill) · [日本語](https://docs.python.org/ja/3.13/library/textwrap.html#textwrap.TextWrapper.fill) · [简体中文](https://docs.python.org/zh-cn/3.13/library/textwrap.html#textwrap.TextWrapper.fill) |
| Fraction → capped approximation / 分数→分母上限付き近似 / 分数→有分母上限的近似值 | `Fraction.limit_denominator` | [English](https://docs.python.org/3.13/library/fractions.html#fractions.Fraction.limit_denominator) · [日本語](https://docs.python.org/ja/3.13/library/fractions.html#fractions.Fraction.limit_denominator) · [简体中文](https://docs.python.org/zh-cn/3.13/library/fractions.html#fractions.Fraction.limit_denominator) |

**English.** Both arms call SARA confirmed hybrid search with the same procedure scope, effective date and top-10 limit. They use freshly seeded equivalent Records and alternate order across cases and trials. The direct arm returns the terminal field. The model arm uses the prior ordered-evidence prompt against local `lfm3-omni:latest`, checks the generated field, and uses the same citations. Temperature is 0, the context is 2,048 tokens with up to 96 generated tokens, and trials use seeds 42 and 43. One warm-up call is excluded. Each workflow/language pair runs under six conditions, giving 54 cases and 108 observations per arm.

**日本語。** 両方式で同じ手順範囲・基準日・上限10件のSARA確定済み併用検索を使い、同内容を新規登録したRecordで実行した。設問と試行ごとに方式の実行順を交互に切り替えた。直接方式は終点フィールドを返す。モデル方式は前回と同じ経路順のプロンプトをローカルの `lfm3-omni:latest` に渡し、生成された値を照合して同じ引用を付ける。温度0、コンテキスト2,048、生成上限96トークン、シード42・43。ウォームアップ1回は測定から外した。手順と言語の組み合わせごとに6条件を試し、各方式54ケース・108試行となった。

**简体中文。** 两组使用相同流程范围、基准日期和最多 10 条的 SARA 已确认混合检索，并重新写入内容等价的 Record。按题目和轮次交替执行。直接方式返回终点字段。模型方式沿用路径顺序提示，调用本地 `lfm3-omni:latest`，校验生成值并使用同一组引用。温度为 0，上下文为 2,048 token，生成上限为 96 token，种子为 42 和 43。排除一次预热。每个流程与语言组合测试 6 个条件，各组共 54 个案例和 108 次观测。

## Concurrent changes / 応答中の変更 / 响应期间的变更

**English.** For correction, withdrawal, API-key revocation, and removal of `sources:read`, the runner buffers the candidate, commits the change, then resumes response assembly. The two seeds target the first and second path steps respectively for both lifecycle changes. The old index chunks are still present. Stable and missing-path cases provide controls. In each arm a single PostgreSQL statement checks the key’s current scopes and active membership together with the current approval and fixed Record/Source revisions. Access changes yield a denial. Losing either pinned edge yields a hold. These responses carry neither value nor citations. Scope removal uses a test database update because the key API exposes revocation.

**日本語。** 訂正・撤回・APIキー失効・`sources:read` 削除の各条件で、回答候補をバッファに保持し、変更をコミットしてから応答の組み立てを再開した。訂正・撤回は、二つのシードで始点側と終点側をそれぞれ変更した。旧索引のチャンクが残った状態で試験し、変更なしと経路欠落を対照とした。両方式とも、一つのPostgreSQL文でキーの現行権限とメンバー資格、現在の承認状態とRecord・Sourceの固定版を確認する。権限を失った場合は拒否し、固定した根拠を一つでも失った場合は保留する。どちらも値と引用を返さない。読取スコープの削除は、キーAPIが失効操作を提供するため、試験DB上で更新した。

**简体中文。** 在更正、撤回、API 密钥吊销及移除 `sources:read` 四种条件下，先缓存候选响应，再提交变更，之后恢复响应组装。对于更正及撤回，两轮种子分别修改路径的起点侧和终点侧。测试时旧索引分块仍在。稳定和断链场景作为对照。两组均用同一个 PostgreSQL 语句检查当前密钥权限、成员资格、当前审核状态及固定的 Record 和 Source 版本。权限变化时拒绝请求，任一固定证据失效时暂缓；两种结果均不给出值和出处。由于密钥 API 提供的是吊销操作，移除读取权限通过测试数据库更新完成。

## Results / 結果 / 结果

| Metric / 指標 / 指标 | Direct / 直接返却 / 直接返回 | Real model / 実モデル / 真实模型 |
| --- | ---: | ---: |
| Correct value or disposition / 正答・判定一致 / 正确答案或判定 | 108/108 | 108/108 |
| Exact answer with both pins, stable cases / 変更なしの正答・両引用 / 稳定场景正确答案及双引用 | 18/18 | 18/18 |
| Citation precision / 引用適合率 / 引用精确率 | 36/36 | 36/36 |
| Abstention, excluding denials / 保留、権限拒否を除く / 暂缓，不含拒绝 | 54/108 (50%) | 54/108 (50%) |
| Access denials / 権限拒否 / 权限拒绝 | 36/108 | 36/108 |
| Invalid final answers after a committed change / 変更後の無効な回答 / 变更提交后无效的回答 | 0/72 | 0/72 |
| Model calls / モデル呼出 / 模型调用 | 0 | 90 |
| Input / output tokens · 入力／出力トークン · 输入／输出 token | 0 / 0 | 9,370 / 1,020 |
| Stable request p50 / p95 · 変更なしのp50／p95 · 稳定请求 p50／p95 | 27.1 / 53.2 ms | 339.9 / 746.5 ms |
| All requests p50 / p95 · 全照会のp50／p95 · 全部请求 p50／p95 | 27.1 / 53.7 ms | 289.0 / 424.2 ms |
| Final verification p50 / p95 · 最終確認のp50／p95 · 最终校验 p50／p95 | 3.4 / 13.9 ms | 4.6 / 15.1 ms |

**English.** Both arms gave the correct answer with both citations in 6/6 stable observations in each language. Each held all 18 gaps without model calls, held 18 corrections and 18 withdrawals despite stale index chunks, and denied all 18 revocations and 18 scope reductions. All 72 changed requests in each arm had a provisional answer before the change. Table latency starts at confirmed retrieval and ends after the final decision. The all-request row includes the writes used to inject changes. Setup, network delivery of a final response, and post-run assertions are outside the timing. Percentiles use nearest rank. The run used an Apple M4 with 32 GiB RAM, Docker PostgreSQL 16.16 with pgvector 0.8.7, and local Ollama with model digest `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09`.

**日本語。** 変更なしでは全言語で各6/6試行の正答と両引用が揃った。各方式とも経路欠落18試行を無生成で保留し、旧索引が残る訂正18試行・撤回18試行をすべて保留した。キー失効18試行・スコープ縮小18試行はすべて拒否した。変更あり72試行では、全件で変更前に回答候補が存在した。遅延は確定検索の開始から最終判定までを計測した。「全照会」には変更を発生させる書き込み時間も含む。データ準備、最終応答のネットワーク配送、事後の検証は計測外。パーセンタイルはnearest-rank法。Apple M4・32 GiB RAM、Docker上のPostgreSQL 16.16とpgvector 0.8.7、ローカルOllamaを使用した。モデルのダイジェストは `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09`。

**简体中文。** 稳定条件下，两组在每种语言均有 6/6 次答案与双引用正确。18 次断链均零调用暂缓；旧索引仍在时，18 次更正和 18 次撤回也全部暂缓。18 次密钥吊销及 18 次权限范围缩减均被拒绝。两组各有 72 次变更，变更前每次都已形成候选答案。延迟涵盖从启动已确认检索到最终判定的时间，“全部请求”一行包含注入变更的写入耗时。数据准备、最终网络传输及事后验证不计时。分位数采用最近秩法。环境为 Apple M4、32 GiB 内存、Docker PostgreSQL 16.16、pgvector 0.8.7 及本地 Ollama，模型摘要为 `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09`。

**English.** The comparison targets declared exact-value requests. The release check establishes validity at the final database snapshot, covering commits made before it. A change after that snapshot but before delivery and any use of streaming output require separate endpoint-level verification. Free-form answers, automatic path discovery, and other document domains remain outside this experiment. The cases carry zero G2 human approvals.

**日本語。** 比較対象は明示的な経路とフィールドを持つ厳密値照会である。最終DBスナップショット以前にコミットされた変更を検出できることを確認した。それ以降から応答の到着までの変更やストリーミング出力は、API境界で別途検証する必要がある。自由記述回答、経路の自動発見、他分野の実文書は試験範囲外で、G2人手承認には算入しない。

**简体中文。** 本次比较针对明确声明路径和字段的精确值请求。最终检查验证数据库快照前已提交的变更。快照之后到客户端收到响应之前的变更及流式输出，需要单独在接口边界验证。开放式回答、自动发现路径及其他文档领域均未纳入本次实验，不计入 G2 人工审批。

[Per-trial observations / 全試行の記録 / 逐轮观测](g2-live-path-answer-2026-12-22.jsonl.gz)

## Reproduce / 再現 / 复现

Use an isolated PostgreSQL and Redis, migrate and seed the test database, and configure local Ollama. The runner creates and cleans up its own fixtures. / 隔離PostgreSQL・Redisを用意し、試験DBにマイグレーションと初期データを適用し、ローカルOllamaを設定する。試験Recordはランナーが作成・清掃する。 / 准备隔离的 PostgreSQL 和 Redis，迁移并初始化测试库，配置本地 Ollama。运行器负责创建及清理测试数据。 [Existing setup / 既存手順 / 现有设置](g2-evidence-path-2026-12-14.md#reproduce--再現手順--复现步骤)

```sh
run_dir=$(mktemp -d)
RUN_G2_LIVE_PATH=1 G2_LIVE_PATH_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-live-path.integration.test.js
```
