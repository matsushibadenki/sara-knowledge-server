# 根拠と学習バンドルの取得 / Retrieval clients / 检索客户端

🟢 [Done] `/openapi.json` にGraph探索、回答用根拠取得、非同期バンドルの登録・状態照会・ダウンロードの契約を追加した。リクエスト、レスポンス、エラー、必要スコープ、SHA-256ヘッダーを記載する。

Set `SARA_API_URL` and `SARA_API_TOKEN` in the environment. Use the API origin as the URL.  
環境変数にAPIのオリジンを `SARA_API_URL`、トークンを `SARA_API_TOKEN` として設定する。  
在环境变量中将 API 源地址设为 `SARA_API_URL`，令牌设为 `SARA_API_TOKEN`。

```sh
bun scripts/retrieve-context.js record RECORD_ID
bun scripts/download-training-bundle.js DATASET_ID SNAPSHOT_ID OUTPUT.ndjson
```

根拠CLIはサーバーの打ち切り情報を含むJSONを出力する。バンドルCLIはジョブを登録し、最大30分でポーリング・取得を行う。ダウンロードは一時ファイルへストリーミングし、ファイルごとのSHA-256、全体のSHA-256、Snapshot IDを確認してから指定先に保存する。既存ファイルへの上書きは拒否する。

English. The context CLI prints the API reply including stop reasons. The bundle CLI queues and polls a job, streams to a temporary file, and publishes the output only after validating the file digests, bundle digest and Snapshot ID. Existing files are preserved.

简体中文。证据客户端输出 API 响应及停止原因。复现包客户端提交任务并轮询，流式写入临时文件，核对各文件和整个包的 SHA-256 以及快照 ID 后保存。现有文件不会被覆盖。

検証。公開OpenAPIの項目、模擬HTTP APIを使った両CLI、ジョブのポーリング、正常保存、改変拒否、上書き拒否をテストした。既存のOpenAPIの他領域は段階的に整備する。

## Prepare an answer / 回答前の判定 / 回答前的判定

```sh
bun scripts/retrieve-context.js record RECORD_ID --prepare-answer
```

The OpenAPI retrieval response declares all three shapes of `answer_guard`. Use the opt-in CLI mode to prepare context for a downstream caller. It outputs evidence on `allow_generation`, or `ABSTAIN` with the reason and both source groups when evidence conflicts. A missing or inconsistent guard exits with an error. This command performs no model inference.

OpenAPIの回答用取得には `answer_guard` の3つの応答形式を明記した。CLIの追加オプションで回答前の判定を取得できる。`allow_generation` なら根拠を返し、保留なら `ABSTAIN` と理由を返す。矛盾時には支持・反証の両方の出典を含む。判定の欠落や根拠との不一致はエラーにする。このコマンドはモデルを呼ばない。

OpenAPI 的回答检索响应定义 `answer_guard` 的三种结构。可通过命令选项为下游准备上下文。`allow_generation` 返回证据，保留回答时返回 `ABSTAIN` 和原因。发生冲突时包含支持与反证双方来源。判定缺失或与证据不一致时退出并报告错误。此命令不调用模型。

## Procedure and edition lookups / 手順と版系列の取得 / 操作规程和版本系列检索

```sh
bun scripts/retrieve-context.js --procedure PROCEDURE_ID --as-of 2026-12-09 --prepare-answer
bun scripts/retrieve-context.js --edition-series SERIES_ID --as-of 2026-12-09 --assertion-key request-timeout --prepare-answer
```

Specify one known procedure or edition series and its effective date. The token needs `records:read` and `sources:read`. Optional assertion keys are `request-timeout`, `maximum-retries` and `automatic-retry`. Use `--limit` to set 1–100 rows (default 20). The server checks the current approval and Source revision even for past dates. Without `--prepare-answer`, the CLI returns the API envelope.

With `--prepare-answer`, the CLI checks the scope, effective dates, pinned versions and answer decision before returning context. Conflicts return `ABSTAIN` and both sources with Record and Source revisions. If there is no eligible evidence, or too little evidence to resolve the question, the command returns `ABSTAIN` without citations. A mismatched API response or denied request exits nonzero. No model is called.

既知の手順IDまたは版系列IDのいずれかと、適用日を指定する。トークンには `records:read` と `sources:read` が必要。比較項目には任意で `request-timeout`、`maximum-retries`、`automatic-retry` を指定できる。`--limit` は1〜100件で、既定は20件。過去日を照会した場合も、サーバーは現在の承認状態とSource版を確認する。`--prepare-answer` を省くとAPI応答全体を返す。

`--prepare-answer` では、適用範囲・日付・固定された版の識別子と版番号・回答判定を照合してから結果を返す。矛盾時は `ABSTAIN` と両方の出典をRecord・Sourceの版付きで返す。有効な根拠がない場合や、判断に必要な根拠が揃わない場合は出典なしで保留する。応答の不一致や権限拒否は非ゼロで終了する。モデルは呼ばない。

指定一个已知的操作规程或版本系列及其生效日期。令牌需要 `records:read` 和 `sources:read`。可选比较字段为 `request-timeout`、`maximum-retries` 和 `automatic-retry`。`--limit` 可设为 1 至 100 条，默认为 20 条。查询过去日期时，服务器仍会检查当前审核状态和来源版本。省略 `--prepare-answer` 会输出完整 API 响应。

使用 `--prepare-answer` 时，客户端先核验适用范围、日期、固定的版本标识和版本号以及回答判定，再输出结果。发生冲突时，返回 `ABSTAIN` 和双方来源及其记录、来源版本。缺少有效证据或证据不足时，保留回答且不引用来源。响应不一致或权限被拒时以非零状态退出。此命令不调用模型。

- CLI HTTP tests cover eligible context, both pinned conflict sources, empty or incomplete evidence, a mismatched guard or date, and HTTP 403.
- CLIのHTTP試験で、有効な根拠、矛盾時の両出典、根拠なし・不足、不一致の判定や日付、HTTP 403を確認した。
- 客户端 HTTP 测试覆盖有效证据、冲突双方的固定来源、缺少或不足的证据、判定或日期不一致，以及 HTTP 403。

- Four API integration tests passed with PostgreSQL and Redis. They verified that corrected or withdrawn sources are excluded while stale index entries remain, and that requests without Source access are denied.
- PostgreSQL・Redisを使ったAPI統合試験4件が通過した。古い索引が残る間も訂正・撤回された出典を除外し、Sourceの読み取り権限がない照会を拒否することを確認した。
- PostgreSQL 和 Redis 上的 4 项 API 集成测试全部通过。测试确认旧索引尚未清理时也会排除已更正或撤回的来源，并拒绝无来源读取权限的请求。
