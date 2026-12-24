# Exact evidence path API / 根拠経路の厳密値API / 精确证据路径 API

2026-12-22 · [Prior Python manual comparison / 前回のPythonマニュアル比較 / 上次 Python 手册对照](g2-live-path-answer-2026-12-22.md)

## API contract / API仕様 / API 契约

`POST /api/v1/search/exact-path` · JWT or API key / JWTまたはAPIキー / JWT 或 API 密钥 · `records:read` + `sources:read`

```json
{
  "procedure_id": "css-grid-placement",
  "as_of": "2026-01-01",
  "path": { "start": "grid-template-areas", "relations": ["defines", "places-item"] }
}
```

**English.** Register each edge on a reviewed Record as `content.path_edge` with string fields `symbol`, `from`, `relation`, and `to`. Pin each Record to a Source with an HTTP(S) URL. Set `metadata.procedure_id`, `effective_from`, and optional exclusive `effective_until` through the normal Record review workflow. For the example, the edges are `grid-template-areas → named-grid-area → grid-area`. Set the first edge’s symbol to its starting identifier and the last edge’s symbol to the terminal value.

**日本語。** 根拠の一段を、レビュー対象のRecordの `content.path_edge` に登録する。文字列の欄は `symbol`、`from`、`relation`、`to`。各RecordはHTTP(S) URLを持つSourceの版に固定し、`metadata.procedure_id` と適用開始日 `effective_from`、必要に応じて終了日を含まない `effective_until` を通常のレビューフローで登録する。例の経路は `grid-template-areas → named-grid-area → grid-area`。第1段の `symbol` には始点識別子、第2段には返す終点の値を入れる。

**简体中文。** 将每条边登记在经审核 Record 的 `content.path_edge` 中，字段 `symbol`、`from`、`relation`、`to` 均为字符串。将 Record 绑定到带 HTTP(S) URL 的 Source 版本，并通过正常审核流程设置 `metadata.procedure_id`、生效日期 `effective_from` 和可选的排他结束日期 `effective_until`。示例路径为 `grid-template-areas → named-grid-area → grid-area`。第一条边的 `symbol` 为起点标识符，最后一条边的 `symbol` 为终点值。

**English.** The API checks all eligible typed edges in one procedure up to 32 Records, without using the search index. A unique acyclic path returns `decision: "answer"`, its terminal `value`, and two ordered `citations`, each containing `record_id`, `record_version_id`, `source_id`, `source_revision`, and `source_url`. Missing, conflicting, invalid, oversized or changed evidence returns `decision: "abstain"`, `value: null`, and `citations: []`. If access is lost it returns 401 or 403 with `data: null`. Requests use buffered JSON and `Cache-Control: no-store`. A database timeout, lock timeout, or serialization conflict returns a retryable 503 with no response data.

**日本語。** 一つの手順に属する現行承認済みの構造化根拠を、検索索引を介さず最大32件まで確認する。循環のない経路が一意なら、`decision: "answer"`、終点の `value`、経路順の二つの `citations` を返す。各引用には `record_id`、`record_version_id`、`source_id`、`source_revision`、`source_url` が入る。根拠の欠落・競合・不整合・件数超過・変更時は `decision: "abstain"`、`value: null`、`citations: []` を返す。権限喪失時は401または403で `data: null`。応答はバッファ化されたJSONで、`Cache-Control: no-store` を付ける。DBタイムアウト・ロック待ち超過・直列化の競合時は値を含まない再試行可能な503を返す。

**简体中文。** 在一个流程中最多核对 32 条当前有效且已批准的结构化证据，无需搜索索引。路径唯一且无环时，返回 `decision: "answer"`、终点 `value` 及按路径排序的两项 `citations`。每项引用包含 `record_id`、`record_version_id`、`source_id`、`source_revision` 和 `source_url`。证据缺失、冲突、无效、超限或变化时返回 `decision: "abstain"`、`value: null`、`citations: []`。权限丢失时返回 401 或 403，且 `data: null`。响应为缓冲的 JSON，并设置 `Cache-Control: no-store`。数据库或锁超时、序列化冲突时返回可重试的 503，响应不含数据。

**English.** The final transaction rechecks account, workspace membership, role, credential and both pinned versions in one repeatable-read snapshot. Conflicting writes to the locked rows wait through JSON assembly. Changes committed before the final snapshot are checked there. A write racing acquisition of a relevant lock can force retry. The transaction ends before the response is transmitted. The guard does not make claims about changes after release or concurrent inserts invisible to the snapshot.

**日本語。** 最終トランザクションでは、アカウント、メンバー資格、役割、認証情報、二つの固定版を一つのRepeatable Readスナップショットで確認する。JSONを組み立てる間、対象行への競合書き込みは待機する。最終スナップショット以前にコミットした変更はそこで確認する。ロック取得と書き込みが競合し、確認できなければ再試行を返す。トランザクションは応答の送信前に終わる。送信以降の変更や、スナップショットから見えない新規行の追加はこの保証の対象外。

**简体中文。** 最终事务在同一个可重复读快照中复查账户、成员资格、角色、凭据和两个固定版本。对已锁定行的并发写入等待至 JSON 组装完成。最终快照前已提交的变更会在此处检查。若写入与获取相关锁竞争，则可能要求重试。事务在响应传输前结束。保证范围不含释放之后的变更，也不含快照不可见的新插入行。

## Real-document comparison / 実文書比較 / 真实文档对照

**English.** Use localized MDN CSS reference passages for Grid placement, Flexbox main-axis distribution and scroll snapping. Each family and language includes two linked passages and one related distractor. All 27 URLs resolved in the specified locale. At baseline `31d15e9`, the references had no URL matches in tracked text or the 18 tracked compressed evaluation logs. Both arms used the same endpoint, pinned evidence and release checks. The model arm inserted a local `lfm3-omni:latest` symbol-copy call via an in-process benchmark hook. Seeds 42/43, temperature 0, context 2,048 and output cap 96. One warm-up call excluded. Both arms alternated order and had 108 observations.

**日本語。** グリッド配置、Flexboxの主軸方向の余白配分、スクロールスナップについて、MDN CSSリファレンスの三言語の要約を使った。各系列・言語に経路を構成する二資料と紛らわしい別資料を入れた。27 URLすべてが指定ロケールで開き、基準コミット `31d15e9` の追跡済みテキストと評価ログ18本に該当URLはなかった。両方式で同じAPI、固定根拠、返却前の検証を使用し、実モデル方式だけがプロセス内の試験コールバックでローカルの `lfm3-omni:latest` に識別子を生成させた。シード42・43、温度0、コンテキスト2,048、生成上限96。ウォームアップ1回を除き、実行順を交互にした各108試行を測定した。

**简体中文。** 使用 MDN CSS 参考资料的三语转述，覆盖网格放置、弹性盒主轴空间分配和滚动吸附。每个流程及语言包括两段路径资料和一条相近的干扰资料。27 个 URL 均能以指定语言访问，基准提交 `31d15e9` 的跟踪文本与 18 个压缩评估日志中没有这些 URL。两组使用同一接口、固定证据和返回前校验，只有模型组通过进程内回调调用本地 `lfm3-omni:latest` 生成标识符。种子 42 和 43、温度 0、上下文 2,048、最多生成 96 token。排除一次预热，交替运行两组，各 108 次观测。

| Target / 終点 / 终点 | MDN reference / MDN資料 / MDN 参考 |
| --- | --- |
| `grid-area` | [English](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/grid-area) · [日本語](https://developer.mozilla.org/ja/docs/Web/CSS/Reference/Properties/grid-area) · [简体中文](https://developer.mozilla.org/zh-CN/docs/Web/CSS/Reference/Properties/grid-area) |
| `justify-content` | [English](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/justify-content) · [日本語](https://developer.mozilla.org/ja/docs/Web/CSS/Reference/Properties/justify-content) · [简体中文](https://developer.mozilla.org/zh-CN/docs/Web/CSS/Reference/Properties/justify-content) |
| `scroll-snap-align` | [English](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-snap-align) · [日本語](https://developer.mozilla.org/ja/docs/Web/CSS/Reference/Properties/scroll-snap-align) · [简体中文](https://developer.mozilla.org/zh-CN/docs/Web/CSS/Reference/Properties/scroll-snap-align) |

| Per arm / 各方式 / 各组 | Direct API / 直接API / 直接接口 | Real model / 実モデル / 真实模型 |
| --- | ---: | ---: |
| Correct value or decision / 正答・判定一致 / 正确值或判定 | 108/108 | 108/108 |
| Stable exact answers and both pins / 安定時の正答・両引用 / 稳定时的正确值与双引用 | 18/18 | 18/18 |
| Citation precision / 引用適合率 / 引用精确率 | 36/36 | 36/36 |
| Abstentions / 保留 / 暂缓 | 54/108 (50%) | 54/108 (50%) |
| Access denials / 権限拒否 / 权限拒绝 | 36/108 | 36/108 |
| Invalid values or citations after change / 変更後の無効値・引用 / 变更后无效值或引用 | 0/72 | 0/72 |
| Model calls / モデル呼出 / 模型调用 | 0 | 90 |
| Stable p50 / p95 · 変更なし · 稳定 | 23.7 / 43.5 ms | 322.7 / 662.0 ms |
| Overall p50 / p95 · 全試行 · 全部 | 26.8 / 66.6 ms | 291.1 / 448.6 ms |

**English.** Each language had 6/6 stable joint successes per arm. Of the 72 late-change observations, 18 were corrections and 18 withdrawals with the obsolete index chunk still present, 18 key revocations, and 18 scope removals. Each change committed after answer preparation and before final verification. The JWT membership-suspension, newly conflicting edge and held writer-lock cases also returned no values or citations in separate API tests. Latencies include in-process HTTP request validation through JSON decoding, and injected writes in the overall row. They exclude fixture setup and external network transport. The three CSS workflows are a diagnostic without new G2 human approvals.

**日本語。** 変更なしでは各言語・各方式で6/6回の正答と両引用が揃った。応答前に変更した72試行は、旧索引を残した訂正18回と撤回18回、キー失効18回、スコープ削除18回。いずれも回答候補を作成した後、最終確認前に変更をコミットした。別のAPI試験でJWTのメンバー資格停止、新しい根拠の競合、書き込みロックの保持でも値や引用を返さないことを確認した。遅延はプロセス内のHTTP要求検証からJSON読み込みまでを含み、全試行指標には試験用の変更処理も含む。データ準備とネットワーク転送は計測外。CSSの三手順は診断用で、G2の人手承認には算入しない。

**简体中文。** 稳定条件下，每种语言及方式均有 6/6 次答案与双引用正确。72 次响应前变更包括保留旧索引的 18 次更正和 18 次撤回、18 次密钥吊销及 18 次权限范围移除。变更均在准备好候选答案之后、最终校验之前提交。另有接口测试验证 JWT 成员资格暂停、新证据冲突及写入锁持续占用时均不返回值或引用。延迟涵盖进程内 HTTP 请求校验到 JSON 解码，全体数据也计入用于注入变更的写入耗时，排除数据准备和外部网络传输。三个 CSS 流程用于诊断，不增加 G2 人工审批。

[Per-trial observations / 全試行記録 / 逐轮记录](g2-exact-path-api-2026-12-22.jsonl.gz) · [Previous GitHub Actions failure / 修正したCIエラー / 已修复的 CI 错误](https://github.com/matsushibadenki/sara-knowledge-server/actions/runs/50943788851/job/157266137208)

## Combined conditions / 条件を組み合わせた検証 / 组合条件验证

**English.** TensorWorld varies physical laws and simulation conditions as distinct inputs, and compares selected design predictions with separate measurements. We applied this idea to verification by varying the effective date, Source revision and read scope together while using the same path rules. The synthetic API test checks the day before the edition change, the change date and the day after against explicit expected values and ordered pins. A correction and scope removal after preparation yield HTTP 403 with no response data. With read access still granted, the corrected evidence yields an abstention with no value or citations while the old index chunk still exists. The separately valid earlier edition remains answerable on its effective date. An unapproved draft is present throughout. This is a regression test with zero model calls. [TensorWorld, §§3.2–3.3, 5.3](https://www.tensorworld.com/blog/axiom/v1.0/)

**日本語。** TensorWorldは物理法則とシミュレーション条件を別々に変え、設計の予測結果の一部を別途実測している。SARAでは同じ経路規則を使い、適用日・Sourceの版・読取権限を組み合わせて検証する方法を採用した。合成API試験では切替の前日・当日・翌日の値と経路順の引用を、事前に定めた期待結果と照合する。候補を用意した後に訂正と権限縮小が重なると、応答データなしでHTTP 403を返す。読取権限がある場合も、索引に訂正前のチャンクが残った状態で、該当日の回答を値・引用なしで保留する。別の適用期間に有効な前版はその期間の質問に使える。未承認の下書きも全試行に含めた。モデル呼び出しは0回の回帰試験である。 [TensorWorld §§3.2–3.3, 5.3](https://www.tensorworld.com/blog/axiom/v1.0/)

**简体中文。** TensorWorld 分别改变物理规律和模拟条件，并用独立实测比较部分设计预测。SARA 借鉴了这种验证思路，使用同一套路径规则组合生效日期、Source 版本和读取权限。合成 API 测试将版本切换前一天、当天及次日的值与有序引用，同预先指定的预期结果进行比对。准备候选答案后同时发生更正和权限收缩时，返回 HTTP 403，响应中没有数据。仍有读取权限时，即使索引保留更正前的分块，也会对受影响日期暂缓作答，无值或引用。之前版本在其有效期内仍可作答。所有试次均包含未获批准的草稿。此回归测试的模型调用次数为零。 [TensorWorld，第 3.2–3.3、5.3 节](https://www.tensorworld.com/blog/axiom/v1.0/)

## Reproduce / 再現 / 复现

Use isolated migrated PostgreSQL and Redis and a seeded administrator. / マイグレーション・管理者登録済みの隔離PostgreSQL・Redisを使う。 / 使用隔离且已迁移的 PostgreSQL、Redis 与预置管理员。 [Setup / 準備 / 设置](g2-evidence-path-2026-12-14.md#reproduce--再現手順--复现步骤)

```sh
run_dir=$(mktemp -d)
RUN_INTEGRATION=1 bun test apps/api/tests/exact-path.integration.test.js
RUN_G2_EXACT_PATH=1 G2_EXACT_PATH_OUTPUT="$run_dir/observations.jsonl" \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/exact-path.integration.test.js
```
