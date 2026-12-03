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
