# SARA Knowledge Server

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [MIT License](LICENSE)

## English

When an AI system's sources are corrected or its model is replaced, it can be difficult to tell which answers or training datasets relied on the old information. **SARA Knowledge Server** is an open-source, PostgreSQL-based knowledge and memory server that keeps records, source versions, evidence, and review decisions together. It gives researchers and AI application developers a way to trace earlier use, find affected records, and reuse reviewed knowledge across models.

- **Traceable knowledge.** Versioned records and sources, evidence links, review history, and impact tracking for corrections and withdrawals.
- **Search and retrieval.** Japanese, English, and Simplified Chinese lexical search, plus a pgvector hybrid Record search. Confirmed search checks source freshness at query time.
- **Reproducible datasets.** Dataset snapshots, retained asset originals, and downloadable bundles with SHA-256 verification. Large bundles can be generated asynchronously and streamed.

The API and worker are at the prototype stage. The [roadmap](docs/roadmap.md) tracks implemented capabilities, retrieval benchmarks, and production validation. See the [documentation index](docs/README.md), [lexical search](docs/lexical-search.md), [hybrid search](docs/hybrid-search.md), and [snapshot bundles](docs/snapshot-bundle.md).

**Local setup.** Use Docker with Compose v2. Run step 1 in the [shared setup](#local-setup), replace the example database, MinIO, JWT and administrator secrets in `.env`, then run step 2. The admin interface defaults to [localhost:3000](http://localhost:3000) and the API to [localhost:4000](http://localhost:4000/health/ready). The example credentials are for local development.

**License.** The project is released under the [MIT License](LICENSE). If you fork it for research, we encourage you to make the resulting work useful to people and AI systems. This is a voluntary request. Please preserve the provenance and applicable license terms of any external data you use.

## 日本語

AIが使った出典が訂正されたり、モデルが入れ替わったりすると、どの回答や学習データが古い情報に依存していたかを追いにくくなります。**SARA Knowledge Server**は、Record・出典の版・根拠・レビュー判断を一緒に保存する、PostgreSQLベースのオープンソース知識・記憶サーバーです。研究者やAIアプリ開発者が、以前の利用をたどり、訂正の影響先を見つけ、レビュー済みの知識を別のモデルでも再利用できるようにします。

- **知識の追跡。** Recordと出典の版、根拠の参照、レビュー履歴を保存し、訂正や撤回の影響を追跡できます。
- **検索。** 日本語・英語・簡体字中国語の字句検索と、pgvectorを併用したRecord検索を提供します。確定検索では照会時に出典版の有効性を確認します。
- **データセットの再現。** Dataset Snapshot、Asset原本の保持、SHA-256で検証できる再現バンドルに対応します。大容量バンドルは非同期生成とストリーミング取得が可能です。

APIとWorkerはプロトタイプ段階です。実装済み機能、検索評価、本番検証の進捗は[ロードマップ](docs/roadmap.md)を参照してください。[ドキュメント索引](docs/README.md)、[字句検索](docs/lexical-search.md)、[併用検索](docs/hybrid-search.md)、[再現バンドル](docs/snapshot-bundle.md)も参照できます。

**ローカル起動。** DockerとCompose v2が必要です。[共通手順](#local-setup)の手順1を実行し、`.env` のDB・MinIO・JWT・管理者の秘密情報を変更してから手順2へ進みます。既定では管理画面が [localhost:3000](http://localhost:3000)、APIが [localhost:4000](http://localhost:4000/health/ready) です。サンプルの認証情報はローカル開発用です。

**ライセンス。** このプロジェクトは[MITライセンス](LICENSE)で公開しています。フォークして研究を進める際には、その成果が人とAIの両方の役に立つよう努めていただけると幸いです。これは任意のお願いです。外部データを使う場合は、出典と適用されるライセンス条件を保持してください。

## 简体中文

当 AI 系统使用的来源被更正或模型被替换时，很难追查哪些回答或训练数据依赖旧信息。**SARA Knowledge Server** 是一个基于 PostgreSQL 的开源知识与记忆服务器，将记录、来源版本、证据和审核结论一并保存。它帮助研究人员和 AI 应用开发者追溯过去的使用情况、查找受影响的记录，并在不同模型间复用通过审核的知识。

- **知识追溯。** 保存记录与来源的版本、证据引用和审核历史，并追踪更正与撤回的影响。
- **检索。** 支持日语、英语和简体中文的字面检索，以及结合 pgvector 的记录检索。已确认模式在查询时核对来源版本的有效性。
- **数据集复现。** 支持数据集快照、资产原件保留和可通过 SHA-256 校验的复现包。大型复现包可异步生成并流式下载。

API 和 Worker 目前处于原型阶段。已实现功能、检索评估和生产验证的进度请见[路线图](docs/roadmap.md)。另见[文档索引](docs/README.md)、[字面检索](docs/lexical-search.md)、[混合检索](docs/hybrid-search.md)与[复现包](docs/snapshot-bundle.md)。

**本地启动。** 需要 Docker 和 Compose v2。先执行[通用步骤](#local-setup)的步骤 1，替换 `.env` 中的数据库、MinIO、JWT 和管理员密钥，再执行步骤 2。管理界面默认为 [localhost:3000](http://localhost:3000)，API 默认为 [localhost:4000](http://localhost:4000/health/ready)。示例凭据仅供本地开发使用。

**许可证。** 本项目采用 [MIT 许可证](LICENSE)。如果您 fork 本项目开展研究，我们希望您努力让成果惠及人类与 AI 系统。这是一项自愿倡议。使用外部数据时，请保留其来源和适用的许可条款。

## Local setup

1. Prepare the environment file / 環境設定を作成 / 创建环境配置。

   ```sh
   cp .env.example .env
   ```

2. After editing `.env`, build the services, apply migrations, seed the administrator, and check readiness.
   `.env` を編集してから、サービスの起動・DB移行・管理者作成・稼働確認を行います。
   编辑 `.env` 后，启动服务、应用数据库迁移、创建管理员并检查就绪状态。

   ```sh
   docker compose up -d --build
   docker compose exec api bun run db:migrate
   docker compose exec api bun run db:seed
   curl http://localhost:4000/health/ready
   ```
