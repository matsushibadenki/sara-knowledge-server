# SARA Knowledge Server

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [MIT License](LICENSE)

## English

When an AI system's sources are corrected or its model is replaced, it can be difficult to tell which answers or training datasets relied on the old information. **SARA Knowledge Server** is an open-source, PostgreSQL-based knowledge and memory server that keeps records, source versions, evidence, and review decisions together. It gives researchers and AI application developers a way to trace earlier use, find affected records, and reuse reviewed knowledge across models.

- **Traceable knowledge.** Versioned records and sources, evidence links, review history, and impact tracking for corrections and withdrawals.
- **Search and retrieval.** Japanese, English, and Simplified Chinese lexical search, plus a pgvector hybrid Record search. Confirmed search checks source freshness at query time.
- **Reproducible datasets.** Dataset snapshots, retained asset originals, and downloadable bundles with SHA-256 verification. Large bundles can be generated asynchronously and streamed.

The API and worker are at the prototype stage. The [roadmap](docs/roadmap.en.md) tracks implemented capabilities, retrieval benchmarks, and production validation. See the [documentation index](docs/README.md), [lexical search](docs/lexical-search.md), [hybrid search](docs/hybrid-search.md), and [snapshot bundles](docs/snapshot-bundle.md).

### Progress and open issues · 2026-12-23

SARA is worth developing as a knowledge base for AI applications that need to trace corrections. Confirmed retrieval checks the source revision at query time and excludes invalidated evidence while old index entries remain. The advantage over simple RAG remains unproven.

- **G0–G1 Integrity and correction.** Approval integrity, pinned Source and Evidence revisions, invalidation, re-review, impact tracing, and SHA-256 reproducibility bundles are implemented. Development CI verified recovery after terminating a real Worker and coordinated database and object-store restore with reference and hash checks. [Worker recovery](docs/worker-crash-recovery-progress-2026-10-22.md) · [Restore verification](docs/coordinated-backup-restore-progress-2026-10-15.md)
- **G2 Retrieval and evaluation.** Trilingual search and review screens, historical retrieval, and answer abstention with citations for conflicting evidence are implemented. The independent set has 324 eligible candidates, 108 per language. There are 36 recorded Japanese approvals, nineteen of which qualify for the independent evaluation after checking for overlap with development sources. As of December 28, English has seven eligible approvals and Simplified Chinese has zero. Review cards show the expected decision and source passages together. [Independent review](docs/g2-independent-review-supplement-2026-12-09.md)
- **G3 Local load tests.** At 100,000 Records and 20 clients, search admission accounted for 69–70% of time in the slowest 5% of requests. Deduplicating input runs during CJK index generation lowered replacement Record API p95 from 254–259 ms to 149–161 ms. The latest query-plan study found expensive trigram and CJK probes. The tested rewrites raised concurrent p95, and 87,854 guarded reads excluded obsolete revisions across seven completed runs. [Latency analysis](docs/g3-search-latency-2026-12-12.md) · [Query plans](docs/g3-search-plans-2026-12-12.md)

**Next priorities.** Measure whether SARA cuts hands-on correction and evidence investigation time by at least 30% at equivalent correctness against bulk RAG. The 108-entry automated study was 12/12 correct in each arm with zero obsolete results. Eligible human timing pairs are still at zero. Independent evaluation still needs 93 approvals in English, 81 in Japanese and 100 in Simplified Chinese. The roadmap schedules a single correction and impact view after the comparison and a separate-host production-scale restore before pilot acceptance. [Measurement and plan](docs/g2-correction-value.md) · [Start a local operator session](docs/g2-operator-local.md) · [Roadmap](docs/roadmap.en.md)

**Local setup.** Use Docker with Compose v2. Run step 1 in the [shared setup](#local-setup), replace the example database, MinIO, JWT and administrator secrets in `.env`, then run step 2. The admin interface defaults to [localhost:3000](http://localhost:3000) and the API to [localhost:4000](http://localhost:4000/health/ready). The example credentials are for local development.

**License.** The project is released under the [MIT License](LICENSE). If you fork it for research, we encourage you to make the resulting work useful to people and AI systems. This is a voluntary request. Please preserve the provenance and applicable license terms of any external data you use.

## 日本語

AIが使った出典が訂正されたり、モデルが入れ替わったりすると、どの回答や学習データが古い情報に依存していたかを追いにくくなります。**SARA Knowledge Server**は、Record・出典の版・根拠・レビュー判断を一緒に保存する、PostgreSQLベースのオープンソース知識・記憶サーバーです。研究者やAIアプリ開発者が、以前の利用をたどり、訂正の影響先を見つけ、レビュー済みの知識を別のモデルでも再利用できるようにします。

- **知識の追跡。** Recordと出典の版、根拠の参照、レビュー履歴を保存し、訂正や撤回の影響を追跡できます。
- **検索。** 日本語・英語・簡体字中国語の字句検索と、pgvectorを併用したRecord検索を提供します。確定検索では照会時に出典版の有効性を確認します。
- **データセットの再現。** Dataset Snapshot、Asset原本の保持、SHA-256で検証できる再現バンドルに対応します。大容量バンドルは非同期生成とストリーミング取得が可能です。

APIとWorkerはプロトタイプ段階です。実装済み機能、検索評価、本番検証の進捗は[ロードマップ](docs/roadmap.md)を参照してください。[ドキュメント索引](docs/README.md)、[字句検索](docs/lexical-search.md)、[併用検索](docs/hybrid-search.md)、[再現バンドル](docs/snapshot-bundle.md)も参照できます。

### 現在の進捗と課題 · 2026-12-23

SARAは、訂正の経緯を追跡する必要があるAI向け知識基盤として、開発を続ける価値があります。確定検索は照会時に出典の版を確認し、訂正・撤回で失効した根拠を旧索引が残っていても除外します。単純RAGに対する導入価値の優位性は引き続き検証中です。

- **G0〜G1 整合性と訂正。** 承認時の整合性、出典と根拠の版固定、失効判定、再レビュー、影響追跡、SHA-256で検証できる再現バンドルを実装済みです。開発CIでは実Workerを強制終了した後の復旧と、DB・オブジェクトストアの協調復元時の参照・ハッシュを検証しています。 [Workerの復旧](docs/worker-crash-recovery-progress-2026-10-22.md) · [復元の検証](docs/coordinated-backup-restore-progress-2026-10-15.md)
- **G2 検索と価値評価。** 三言語の検索とレビュー画面、時点検索、矛盾する根拠を提示して回答を保留する機能を実装済みです。独立評価候補は324問、各言語108問です。日本語の人手承認は累計36問で、開発出典との重複を照合した結果、独立評価に算入できるのは19問です。12月28日時点で、英語の有効な承認は7問、簡体字中国語は0問です。レビューカードで期待する判定と出典の該当箇所をまとめて確認できます。 [独立評価レビュー](docs/g2-independent-review-supplement-2026-12-09.md)
- **G3 ローカル負荷試験。** 10万件・20並行で、最も遅い5%の照会時間の69〜70%は検索枠待ちでした。CJK索引生成で重複区間を省き、新版Record作成APIのp95は254〜259 msから149〜161 msに短縮しました。最新の実行計画調査で、高負荷のtrigram照合とCJK候補取得を特定しました。SQL変更案はいずれも並行時のp95が上がり、7試行の監視照会87,854件で旧版返却は0件でした。 [遅延の分析](docs/g3-search-latency-2026-12-12.md) · [実行計画](docs/g3-search-plans-2026-12-12.md)

**次の優先課題。** 一括台帳を使う単純RAGと同等の正確性で、訂正・根拠調査の実作業時間を30%以上削減できるか測ります。下流108件の自動試験は各方式12/12件が正しく、旧版返却は0件でした。有効な人手計時の対は0組です。独立評価には英語93問、日本語81問、簡体字中国語100問の追加承認が必要です。比較後に訂正と影響確認を一画面にまとめ、限定pilotの受け入れ前に本番相当の別ホスト復元を検証する計画です。 [測定状況と計画](docs/g2-correction-value.md) · [人手試験の起動・再開](docs/g2-operator-local.md) · [ロードマップ](docs/roadmap.md)

**ローカル起動。** DockerとCompose v2が必要です。[共通手順](#local-setup)の手順1を実行し、`.env` のDB・MinIO・JWT・管理者の秘密情報を変更してから手順2へ進みます。既定では管理画面が [localhost:3000](http://localhost:3000)、APIが [localhost:4000](http://localhost:4000/health/ready) です。サンプルの認証情報はローカル開発用です。

**ライセンス。** このプロジェクトは[MITライセンス](LICENSE)で公開しています。フォークして研究を進める際には、その成果が人とAIの両方の役に立つよう努めていただけると幸いです。これは任意のお願いです。外部データを使う場合は、出典と適用されるライセンス条件を保持してください。

## 简体中文

当 AI 系统使用的来源被更正或模型被替换时，很难追查哪些回答或训练数据依赖旧信息。**SARA Knowledge Server** 是一个基于 PostgreSQL 的开源知识与记忆服务器，将记录、来源版本、证据和审核结论一并保存。它帮助研究人员和 AI 应用开发者追溯过去的使用情况、查找受影响的记录，并在不同模型间复用通过审核的知识。

- **知识追溯。** 保存记录与来源的版本、证据引用和审核历史，并追踪更正与撤回的影响。
- **检索。** 支持日语、英语和简体中文的字面检索，以及结合 pgvector 的记录检索。已确认模式在查询时核对来源版本的有效性。
- **数据集复现。** 支持数据集快照、资产原件保留和可通过 SHA-256 校验的复现包。大型复现包可异步生成并流式下载。

API 和 Worker 目前处于原型阶段。已实现功能、检索评估和生产验证的进度请见[路线图](docs/roadmap.zh-CN.md)。另见[文档索引](docs/README.md)、[字面检索](docs/lexical-search.md)、[混合检索](docs/hybrid-search.md)与[复现包](docs/snapshot-bundle.md)。

### 当前进展与待解决问题 · 2026-12-23

SARA 适用于需要追踪更正过程的 AI 知识库，值得继续开发。已确认检索在查询时校验来源版本，即使旧索引仍存在，也会排除因更正或撤回而失效的证据。相对简单 RAG 的应用优势仍待验证。

- **G0–G1 一致性与更正。** 已实现审批一致性、来源与证据的版本绑定、失效判定、复审、影响追踪及可用 SHA-256 校验的复现包。开发 CI 已验证真实 Worker 强制终止后的恢复，以及数据库与对象存储协调恢复的引用和哈希。 [Worker 恢复](docs/worker-crash-recovery-progress-2026-10-22.md) · [恢复验证](docs/coordinated-backup-restore-progress-2026-10-15.md)
- **G2 检索与价值评估。** 已实现三语检索和审核界面、按指定时间检索，以及在证据冲突时展示出处并暂缓作答。独立评估候选共 324 道，每种语言 108 道。日语累计人工批准 36 道，核对与开发来源的重叠后，19 道可计入独立评估。截至 12 月 28 日，英语有 7 道有效批准，简体中文为 0 道。审核卡片可同时查看预期判定与出处段落。 [独立评估审核](docs/g2-independent-review-supplement-2026-12-09.md)
- **G3 本地负载测试。** 十万条记录、20 并发下，最慢 5% 请求的 69–70% 时间用于等待检索准入。CJK 索引生成对连续片段去重，新建记录版本 API p95 从 254–259 毫秒降至 149–161 毫秒。最新的执行计划研究定位了开销较高的三元组和 CJK 线索探测。测试的 SQL 改写均使并发 p95 上升，七轮共 87,854 次监测查询均排除了旧版本。 [延迟分析](docs/g3-search-latency-2026-12-12.md) · [执行计划](docs/g3-search-plans-2026-12-12.md)

**下一步重点。** 测量 SARA 在与批量台账 RAG 正确性相当时，能否减少至少 30% 的更正及证据调查人工时间。含 108 个下游条目的自动试验中，各组均正确完成 12/12 次，旧版返回为零。有效人工计时配对仍为零。独立评估还需人工批准英语 93 道、日语 81 道、简体中文 100 道。计划在对照完成后将更正与影响集中到一个界面，并在试点验收前验证生产规模的独立主机恢复。 [测量及计划](docs/g2-correction-value.md) · [启动和恢复人工试验](docs/g2-operator-local.md) · [路线图](docs/roadmap.zh-CN.md)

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

## Dependency upgrade / 依存関係の更新 / 依赖升级

**English.** On 2026-12-03, all direct npm dependencies moved to their latest stable releases. Docker and CI use Bun 1.4.5. Running the admin with Node.js requires 20.9 or later. PATCH requests keep omitted values, and PostgreSQL conflicts still return the existing API error codes. An esbuild override pins the patched development dependency. The admin production build, API and Worker integration tests, migrations on a fresh database and a restored backup, and npm dependency audit passed.

**日本語。** 2026-12-03に、npmの直接依存をすべて最新安定版に更新しました。DockerとCIはBun 1.4.5を使用します。管理画面をNode.jsで実行する場合は20.9以上が必要です。PATCHで省略した項目の値と、PostgreSQLの競合時に返すAPIエラーコードを維持しました。開発用の間接依存esbuildは修正済みの版に固定しました。管理画面の本番ビルド、API・Workerの結合テスト、新規DBとバックアップ復元後のマイグレーション、npm依存監査は成功しました。

**简体中文。** 2026-12-03，所有 npm 直接依赖均升级到最新稳定版。Docker 和 CI 使用 Bun 1.4.5。若使用 Node.js 运行管理界面，需使用 20.9 或更高版本。PATCH 请求保留省略字段的原值，PostgreSQL 冲突继续返回原有的 API 错误码。通过覆盖规则锁定了已修复的开发用间接依赖 esbuild。管理界面生产构建、API 与 Worker 集成测试、新数据库与备份恢复后的迁移，以及 npm 依赖审计均已通过。

Compose uses PostgreSQL 16 with pgvector 0.8.7. If you reuse a local database volume, use the commands below to recreate `postgres` with the new image and update the extension as the database owner. The upgrade from pgvector 0.8.5 retained existing vector data in a disposable database. [pgvector upgrade guide](https://github.com/pgvector/pgvector#upgrading)

ComposeはPostgreSQL 16とpgvector 0.8.7を使用します。ローカルDBの既存ボリュームを引き継ぐ場合は、以下のコマンドで`postgres`を新しいイメージから再作成し、DB所有者として拡張を更新します。検証用DBでは、pgvector 0.8.5からの更新後も既存のベクトルデータが保持されました。[pgvectorの更新手順](https://github.com/pgvector/pgvector#upgrading)

Compose 使用 PostgreSQL 16 和 pgvector 0.8.7。若沿用本地数据库卷，请通过以下命令用新镜像重新创建 `postgres`，并以数据库所有者身份更新扩展。在临时数据库中，从 pgvector 0.8.5 升级后，原有向量数据保持完整。[pgvector 升级指南](https://github.com/pgvector/pgvector#upgrading)

```sh
docker compose up -d --wait postgres
docker compose exec postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "ALTER EXTENSION vector UPDATE;"'
```
