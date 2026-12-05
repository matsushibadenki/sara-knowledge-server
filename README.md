# SARA Knowledge Server

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [MIT License](LICENSE)

## English

When an AI system's sources are corrected or its model is replaced, it can be difficult to tell which answers or training datasets relied on the old information. **SARA Knowledge Server** is an open-source, PostgreSQL-based knowledge and memory server that keeps records, source versions, evidence, and review decisions together. It gives researchers and AI application developers a way to trace earlier use, find affected records, and reuse reviewed knowledge across models.

- **Traceable knowledge.** Versioned records and sources, evidence links, review history, and impact tracking for corrections and withdrawals.
- **Search and retrieval.** Japanese, English, and Simplified Chinese lexical search, plus a pgvector hybrid Record search. Confirmed search checks source freshness at query time.
- **Reproducible datasets.** Dataset snapshots, retained asset originals, and downloadable bundles with SHA-256 verification. Large bundles can be generated asynchronously and streamed.

The API and worker are at the prototype stage. The [roadmap](docs/roadmap.en.md) tracks implemented capabilities, retrieval benchmarks, and production validation. See the [documentation index](docs/README.md), [lexical search](docs/lexical-search.md), [hybrid search](docs/hybrid-search.md), and [snapshot bundles](docs/snapshot-bundle.md).

### Current assessment · 2026-12-05

SARA is worth developing as a knowledge base for AI applications that must account for corrections. Its strongest capability is tracing evidence to a specific source revision and excluding invalidated evidence from confirmed search while an obsolete index entry remains. Its advantage over simple RAG remains unproven.

- **G0–G1 Integrity and correction.** Source revision pins, invalidation, re-review, downstream impact tracing, and reproducibility bundles are implemented. Restore has been tested in development. Production-scale, off-host recovery remains pending.
- **G2 Value.** Human reviewers have approved 25 Japanese questions (12 correction, 12 withdrawal, 1 conflict) and zero English or Simplified Chinese questions out of 108 candidates per language. The recorded 25 minutes cover evaluation review. The priority is to reach 100 approvals per language and compare with simple RAG on the same corpus, model, and budget, measuring stale-information use and hands-on correction and investigation time. [G2 criteria](docs/success-criteria.md)
- **G3 Operations.** In a local 100,000-record, 20-client search-and-correction test, post-correction probes returned zero obsolete versions. Lexical and standard hybrid p95 were 560 and 549 ms, above the 500 ms target. A separate synthetic vector-only test improved p95 from 3,512 to 553 ms, with expected documents in the top ten on 0 of 20 queries in both runs. [Concurrent test](docs/g3-search-correction-overlap-2026-12-05.md) · [Vector test](docs/hybrid-search.md#exact-vector-fallback--厳密ベクトル補完--精确向量补充)

**Local setup.** Use Docker with Compose v2. Run step 1 in the [shared setup](#local-setup), replace the example database, MinIO, JWT and administrator secrets in `.env`, then run step 2. The admin interface defaults to [localhost:3000](http://localhost:3000) and the API to [localhost:4000](http://localhost:4000/health/ready). The example credentials are for local development.

**License.** The project is released under the [MIT License](LICENSE). If you fork it for research, we encourage you to make the resulting work useful to people and AI systems. This is a voluntary request. Please preserve the provenance and applicable license terms of any external data you use.

## 日本語

AIが使った出典が訂正されたり、モデルが入れ替わったりすると、どの回答や学習データが古い情報に依存していたかを追いにくくなります。**SARA Knowledge Server**は、Record・出典の版・根拠・レビュー判断を一緒に保存する、PostgreSQLベースのオープンソース知識・記憶サーバーです。研究者やAIアプリ開発者が、以前の利用をたどり、訂正の影響先を見つけ、レビュー済みの知識を別のモデルでも再利用できるようにします。

- **知識の追跡。** Recordと出典の版、根拠の参照、レビュー履歴を保存し、訂正や撤回の影響を追跡できます。
- **検索。** 日本語・英語・簡体字中国語の字句検索と、pgvectorを併用したRecord検索を提供します。確定検索では照会時に出典版の有効性を確認します。
- **データセットの再現。** Dataset Snapshot、Asset原本の保持、SHA-256で検証できる再現バンドルに対応します。大容量バンドルは非同期生成とストリーミング取得が可能です。

APIとWorkerはプロトタイプ段階です。実装済み機能、検索評価、本番検証の進捗は[ロードマップ](docs/roadmap.md)を参照してください。[ドキュメント索引](docs/README.md)、[字句検索](docs/lexical-search.md)、[併用検索](docs/hybrid-search.md)、[再現バンドル](docs/snapshot-bundle.md)も参照できます。

### 現状の総評 · 2026-12-05

SARAは、訂正への対応が重要なAI向け知識基盤として開発を続ける価値があります。強みは、根拠を出典の版まで追跡でき、訂正・撤回で失効した根拠を旧索引が残る間も確定検索から除外できることです。単純RAGに対する導入価値の優位性は、引き続き検証中です。

- **G0〜G1 整合性と訂正。** 出典の版固定、失効判定、再レビュー、下流への影響追跡、再現バンドルは実装済みです。開発環境での復元は検証済みで、実データ量・別物理ホストでの復元は保留です。
- **G2 利用価値。** 独立評価候補は各言語108問。人手承認は日本語25問（訂正12問、撤回12問、矛盾1問）、英語・簡体字中国語は各0問です。累計25分は評価票のレビュー時間です。最優先は各言語100問の承認をそろえ、同じコーパス・モデル・予算で単純RAGと比較し、旧情報の誤採用や訂正・根拠調査の実作業時間を測ることです。[G2の成功基準](docs/success-criteria.md)
- **G3 運用性能。** ローカルの10万件・20並行で検索と訂正を重ねた試験では、訂正後の監視検索で旧版返却0件でした。字句検索と通常の併用検索のp95は560 msと549 msで、目標の500 msを超えました。別の合成試験ではベクトルのみのp95が3,512 msから553 msに短縮し、期待文書の上位10件命中は両試行とも0/20でした。[同時負荷試験](docs/g3-search-correction-overlap-2026-12-05.md) · [ベクトル試験](docs/hybrid-search.md#exact-vector-fallback--厳密ベクトル補完--精确向量补充)

**ローカル起動。** DockerとCompose v2が必要です。[共通手順](#local-setup)の手順1を実行し、`.env` のDB・MinIO・JWT・管理者の秘密情報を変更してから手順2へ進みます。既定では管理画面が [localhost:3000](http://localhost:3000)、APIが [localhost:4000](http://localhost:4000/health/ready) です。サンプルの認証情報はローカル開発用です。

**ライセンス。** このプロジェクトは[MITライセンス](LICENSE)で公開しています。フォークして研究を進める際には、その成果が人とAIの両方の役に立つよう努めていただけると幸いです。これは任意のお願いです。外部データを使う場合は、出典と適用されるライセンス条件を保持してください。

## 简体中文

当 AI 系统使用的来源被更正或模型被替换时，很难追查哪些回答或训练数据依赖旧信息。**SARA Knowledge Server** 是一个基于 PostgreSQL 的开源知识与记忆服务器，将记录、来源版本、证据和审核结论一并保存。它帮助研究人员和 AI 应用开发者追溯过去的使用情况、查找受影响的记录，并在不同模型间复用通过审核的知识。

- **知识追溯。** 保存记录与来源的版本、证据引用和审核历史，并追踪更正与撤回的影响。
- **检索。** 支持日语、英语和简体中文的字面检索，以及结合 pgvector 的记录检索。已确认模式在查询时核对来源版本的有效性。
- **数据集复现。** 支持数据集快照、资产原件保留和可通过 SHA-256 校验的复现包。大型复现包可异步生成并流式下载。

API 和 Worker 目前处于原型阶段。已实现功能、检索评估和生产验证的进度请见[路线图](docs/roadmap.zh-CN.md)。另见[文档索引](docs/README.md)、[字面检索](docs/lexical-search.md)、[混合检索](docs/hybrid-search.md)与[复现包](docs/snapshot-bundle.md)。

### 当前评估 · 2026-12-05

SARA 作为重视更正的 AI 知识基础设施，值得继续开发。其主要优势是将证据追溯到具体来源版本，并在旧索引仍存在时从确认检索中排除失效证据。相对简单 RAG 的应用价值仍待验证。

- **G0–G1 一致性与更正。** 已实现来源版本绑定、失效判定、复审、下游影响追踪和复现包。已在开发环境验证恢复，生产数据量及异机恢复仍待验证。
- **G2 应用价值。** 每种语言有108道独立评估候选。日语已人工批准25题（更正12题、撤回12题、冲突1题），英语和简体中文各0题。累计25分钟为评估审核时间。当前首要任务是每种语言取得100题批准，并在相同语料、模型和预算下与简单 RAG 比较，测量误用旧信息以及更正和调查证据的实际工时。[G2 成功标准](docs/success-criteria.md)
- **G3 运行性能。** 在本地十万条记录、20并发的检索与更正测试中，更正后的监测查询返回旧版0次。字面检索与普通混合检索的 p95 分别为560和549毫秒，超过500毫秒的目标。另一组合成试验中，纯向量检索的 p95 从3,512降至553毫秒，两轮预期文档进入前十的次数均为0/20。[并发测试](docs/g3-search-correction-overlap-2026-12-05.md) · [向量测试](docs/hybrid-search.md#exact-vector-fallback--厳密ベクトル補完--精确向量补充)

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
