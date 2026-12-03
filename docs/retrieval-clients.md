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
