# ロードマップ

**日本語** · [English](roadmap.en.md) · [简体中文](roadmap.zh-CN.md)

更新日 2026-12-24。[設計評価と方針](database-direction-review-2026-09-05.md)に基づく。進捗と実装順序の正本は本書。過去のprogress文書と[改訂前の全項目](roadmap-archive-2026-09-05.md)は履歴であり、そこにあるNextは現在の着手指示ではない。

- 🟢 `[Done]` 現行コードに実装済み
- 🟠 `[Next]` 優先度の高い未完了項目
- 🔴 `[Later]` 後続工程で着手する予定
- ⭕️ `[Pending]` 開発環境で検証できないため保留

Doneは機能の存在を示し、本番品質・全経路の正しさを保証しない。2026-09-12にG0.4のlease切れ、retry上限、旧claim遮断、Redis停止時DB polling、Job種別公平性をDockerで確認した。各gateは以下の受け入れ試験を実行し、結果を保存するまで未完了とする。

## 製品目標

**根拠・版・検証・訂正・学習利用履歴を一貫して扱うAI向け知識DB。** PostgreSQLを保存エンジンとして維持する。最初は単一組織内のworkspace共有を対象に、製品仕様・運用手順の訂正を2種類のクライアントへ反映できることを実証する。汎用DBエンジンやSNN／RISAの研究成功を初期製品の要件にしない。

**2026-12-12の判断。** G2の実証を優先する。直近の診断では両方式が90/90で、旧版の混入も各0件だった。訂正後に影響する根拠や学習データを人がどれだけ早く特定できるかを検証する。G3の現行SQLはローカル3試行で検索p95が205〜368 msと初期目標500 ms以内だった。追加の高速化は後続とし、失効・権限・復元に関わる不具合は随時修正する。 [診断](g2-csv-conflict-2026-12-09.md) · [負荷試験](g3-search-plans-2026-12-12.md)
- 🟢 [Done] G2実モデル比較に二段の根拠経路確認を追加。三言語30問を2回実行し、両方式で欠落24/24を無生成で保留、モデル呼び出し48→24、失効・撤回・権限外の混入0件。根拠が揃う場合の引用漏れは残る。 [三言語の実測](g2-evidence-path-2026-12-14.md)
- 🟢 [Done] SADLを参考に、検索・モデル入力・引用で必要な根拠が揃う割合を計測。G2診断ランナーで厳密値と終点が一致する場合だけ検証済み経路から引用を補正し、両方式で正答かつ両方の引用が揃う回数が2/24→18/24。モデル呼出24回、除外根拠の混入0件。[三言語の実測](g2-path-citations-2026-12-15.md)
- 🟢 [Done] G2の完全経路で残ったJSON途切れ2回と中間型名の回答4回を分析。資料を経路順で渡し、モデルの厳密値を終点と照合して両出典を返す。三言語30問・同じモデルと予算で両方式とも正答・両引用18/24→24/24、欠落24/24を無生成保留、除外根拠の混入0件。 [三言語の実測](g2-ordered-path-2026-12-15.md)

## 既存の実装資産

- 🟢 [Done] monorepo、Bun + Hono、Next.js三言語skeleton、Docker Compose、固定lockfile build
- 🟢 [Done] PostgreSQL + 拡張、Drizzle schema／migration、Redis、MinIO、Mailpit
- 🟢 [Done] JWT、Refresh rotation、API key scope、ロール、ログイン試行制限、CORS、readiness
- 🟢 [Done] Source／Record CRUD、Record本文Version・競合検出・論理削除／復元
- 🟢 [Done] Source／Record変更の同一transaction監査、admin監査API
- 🟢 [Done] Tag／Annotation／Evaluation、Version固定レビューの入口
- 🟢 [Done] JSON／JSONL／CSV同期・非同期Import／Export、原本・hash・行別結果・冪等キー
- 🟢 [Done] WorkerのSKIP LOCKED claim、chunk進捗、取消、lease／heartbeat、世代fence、上限付きretry、定期reaper
- 🟢 [Done] Dataset Definition、不変Snapshotメンバー、manifest、Training Run／Metric
- 🟢 [Done] Event／Experience／Entity／Concept／Relation、Alias／Evidence／Verification API
- 🟢 [Done] Bulk Event、bounded traversal、HMAC／nonce、501〜10,000 Event非同期取り込み
- 🟢 [Done] Asset upload予約、署名URL、complete時hash検証、provenance binding

## G0 — 整合性と実装契約の修復（開発環境の受け入れ完了）

- 🟢 [Done] **G0.1a 参照条件:** MemoryのRecord参照を修正し、polymorphic参照の共通判定と複数ユーザーテストを追加。
- 🟢 [Done] **G0.1b workspace境界:** singleton workspaceとmembership roleへ移行し、`created_by`を作者情報へ限定。全読書き・Job・Export・Snapshot・Asset参照を同じmembership境界へ統一。migration前backupの復元も確認。
- 🟢 [Done] **G0.2a Record承認整合性:** 一般POST／PATCH／同期Import／Workerからworkflow状態を直接確定できないようにし、すべてdraftとして作成。承認済みRecordの新Versionをdraftへ戻し、Reviewを旧Versionへ固定。
- 🟢 [Done] **G0.2b Memory revision:** Memoryの更新、Relation Evidence追加、Verificationにrevision競合制御を追加。承認済み／却下済み内容の編集をcandidateへ戻し、Decisionに対象revisionと内容snapshotを固定。migration前backupからの復元・再migrationも確認。
- 🟢 [Done] **G0.3a 共有契約とCI:** Event入力schema／DB変換、Import解析／正規化をAPIとWorkerで共有。空DBへの全migration、共有契約テスト、実Worker統合試験を同一CI jobへ追加。
- 🟢 [Done] **G0.3b 試験分割:** 認証、Record出典・タグ・監査、品質Review、別ユーザーの版固定承認、Import／Export、Memory同期・署名取り込み、Worker取り込み、グラフ・Evidence・Verification、Asset、Dataset／Trainingを独立ケースへ分割。巨大な統合ケースを撤去した。LIFO fixtureはassert前に返却IDを登録し、途中失敗したMemory Jobの停止・子データ／object回収も検証する。[検証記録](asset-retention-and-test-isolation-progress-2026-10-11.md)。

- 🟢 [Done] **G0.4 ジョブ復旧:** lease／heartbeat／claim世代、世代条件付き確定、定期reaper、retry上限を導入。Redis通知が停止してもtimeout付きでDB pollingを継続し、round-robin claimでJob種別の飢餓を防止。専用Docker試験で回帰確認。
- 🟢 [Done] **G0.5a Asset保持・削除retry:** 一時upload／確定版の分離に加え、参照中Assetを保持。明示的なbinding解除後の論理削除と永続削除Jobを同一transactionで確定し、原本を既定24時間保持。一時uploadは署名URL失効＋猶予後に回収。WorkerがDB polling、retry上限、lease復旧、claim世代の排除で削除を行う。Job閲覧・管理者retry APIを追加し、ストレージ障害・旧claim・参照保護を検証。[検証記録](asset-retention-and-test-isolation-progress-2026-10-11.md)。
- 🟢 [Done] **G0.5b1 Asset照合:** Asset namespaceのDB未所有objectを報告し、ready原本の欠損・size／hash不一致とストレージ障害を区別する運用コマンドを追加。削除完了後に再出現した一時upload／削除済み原本は、保持期限・参照・bucket／key・状態を再検査して既存Jobだけを再開する。既定は読み取り専用、未知objectは自動削除しない。[操作・検証](asset-reconciliation-progress-2026-10-15.md)。
- 🟢 [Done] **G0.5b2 協調backup／restore:** API・Worker停止中にDB dumpと設定済みbucketの全現行objectをbundle化し、別Compose projectのDB／MinIOへ復元。全アプリテーブルの件数・内容hash、全object hash、版・polymorphic参照を検証する。欠損・改変・既存環境への上書きを拒否し、通常失敗・協調中断時は元サービスの復帰を試みる。[操作・検証](coordinated-backup-restore-progress-2026-10-15.md)。
- 🟢 [Done] **G0.4b 実kill試験:** 隔離DB／object storeと実Workerを使い、Importの行transaction、Exportのobject保存後の完了UPDATE、Memory Eventの一括INSERT中にSIGKILL。部分結果のrollback、自然なlease切れからの再claim、欠落・重複防止、最終参照・byte／hashを検証。CIへ追加。[検証記録](worker-crash-recovery-progress-2026-10-22.md)。
- ⭕️ [Pending] 本番provider・別物理host・実権限・実データ量でのDB＋object復元とRPO／RTO測定。 [復元ドリルの測定計画](g2-correction-value.md#pilot-recovery--パイロットの復元--试点恢复)

G1のSource revisionと出典版固定は完了し、Evidenceの参照revision固定も完了。G0の開発環境検証は実kill試験を含め完了した。本番provider・別物理hostの確認は引き続きPendingであり、G1の開発とは分けて扱う。各修正に必要な回帰試験はその修正と同時に追加する。既存データの変更前にbackupと復元確認を行う。

**完了条件:** Recordを端点／証拠にした正常系、権限外・複数ユーザーの拒否、承認済み内容の変更、同時PATCH、全Import経路の承認制約を独立テストで確認。Jobのlease切れ、旧claim、Redis停止、retry上限と公平性、およびAsset確定後の旧PUT URL再利用による原本不変性は確認済み。object削除失敗からのretryとlease切れの復旧も確認済み。別Compose projectのDB＋object復元と参照・hash一致は確認済み。実WorkerのImport／Export／Memory処理途中killと再開も確認済み。本番・別物理hostの復元保証はPendingとする。

## G1 — 訂正できる知識モデル（訂正経路の回帰検証を継続）

- 🟢 [Done] Source revision、Record Versionの解釈属性と出典版固定。DB triggerでAPI／同期・非同期Importへ適用。明示的な再固定以外は旧pinを継承し、旧データはlegacy_unknownを保持。Snapshot manifest 1.1へpinとcontextを格納。[migration・検証・制限](source-revisions-progress-2026-11-19.md)。
- 🟢 [Done] Evidenceの参照版を登録時に固定。出典IDごとのグループと同一内容hashを一覧で表示。[検証記録](evidence-reference-pins.md)。
- 🟢 [Done] Relationの有効期間と記録時刻を区別し、訂正・撤回・文脈と反証件数を版履歴に保存。[Relationの時間履歴](relation-time-history.md)。
- 🟢 [Done] Source版変更のtransactional outbox、Evidence失効判定、Graph探索からの除外、Worker再検証Job。[仕様](evidence-revalidation.md)。
- 🟢 [Done] 失効Evidenceの差し替え、再レビュー完了記録、保存済み参照によるRelation／Snapshot／Training Runの影響追跡。[仕様・検証](evidence-revalidation.md)。
- 🟢 [Done] Snapshot単位で出典の訂正・撤回・旧データの不明状態を照会。新規manifestに選定ポリシー版と作成時のAsset参照・ハッシュを固定。[仕様・検証](snapshot-impact.md)。
- 🟢 [Done] 新規Snapshotが参照するAsset原本の保持。元の紐付け解除後も削除・回収から保護。[仕様](snapshot-impact.md)。
- 🟢 [Done] 固定したRecord／Sourceの内容とAsset原本をまとめ、SHA-256を照合する再現バンドル。[仕様・検証](snapshot-bundle.md)。
- 🟢 [Done] 32 MiBを超える再現バンドルの非同期生成・ストリーミング取得とSHA-256検証。[大容量版の仕様](snapshot-bundle.md#大容量バンドル--large-bundles--大型复现包)。

**完了条件:** v1根拠からRelationとDataset／Runを作り、v2訂正・撤回で依存先を識別できる。新しいstrict利用では古い依存先を除外し、過去Snapshotはv1利用を説明できる。過去状態が復元不能な既存データを推測で補完せず明示する。変更元→依存先の完全な再構築試験を保存する。

## G2 — 検索と利用による価値実証（現在の着手対象）

- 🟢 [Done] 三言語の字句検索、カーソルページ送り、候補／確定知識の分離。確定検索は照会時に出典版と失効を判定。[仕様・検証](lexical-search.md)。
- 🟢 [Done] Record revision・encoder版に固定したチャンクとEmbedding。字句／pgvector併用APIと確定検索の失効除外。[仕様・検証](hybrid-search.md)。
- 🟢 [Done] 三言語の固定合成コーパスで字句単独とpgvector併用の上位命中・遅延を測定。[比較結果](search-benchmark.md)。
- 🟢 [Done] Graph探索の停止理由・上限・タイムアウトと、失効根拠を除外する回答用API。[仕様・検証](graph-retrieval.md)。
- 🟢 [Done] Graph／非同期バンドルのOpenAPI契約と、回答コンテキスト・学習バンドル取得CLI。[使い方・検証](retrieval-clients.md)。
- 🟢 [Done] OpenAPIに回答保留の契約を追加。CLIで回答前の判定と矛盾時の両側の出典を取得し、判定の欠落・不整合を拒否。[CLI仕様](retrieval-clients.md#prepare-an-answer--回答前の判定--回答前的判定)。
- 🟢 [Done] Record検索・出典版・差分・レビューの最小管理画面を日本語／English／简体中文で実装。[画面検証](admin-review.md)。
- 🟢 [Done] 訂正・撤回・時点・権限・矛盾を含む固定API評価セットと三言語の比較レポート。[検証結果](retrieval-fixed-evaluation.md)。
- 🟢 [Done] 同一コーパス・ローカルモデル・生成予算による単純RAGとの9問の予備比較。[三言語レポート](rag-pilot-2026-12-03.md)。
- 🟢 [Done] 開発用出典と分離した合成324問（英語・日本語・簡体字中国語各108問）を同一コーパス・ローカルモデル・生成予算で2周比較。失効・権限外の根拠がモデル入力と最終回答に含まれないことを確認。[三言語レポート](rag-heldout-2026-12-03.md)。
- 🟢 [Done] 同一Relationで支持と反証が揃った場合に回答を保留し、有効な両側の出典を返す。固定324問で矛盾36/36件・失効または権限外の根拠0件を確認。[三言語レポート](rag-conflict-revalidation-2026-12-03.md)。
- 🟢 [Done] 生成前に保留判定を適用し、矛盾時はモデルを呼ばず両側の出典を返す。固定324問でSARAと単純RAGを再比較。[三言語レポート](rag-answer-flow-2026-12-03.md)。
- 🟢 [Done] 有効日が明示された版の横断検索を実装。公式マニュアル15件・独立12設問（3言語36問）の試行で、過去日指定・訂正・撤回・現在の権限を検証。[三言語レポート](g2-manual-evaluation-2026-12-03.md)。
- 🟢 [Done] 公式文書の固定評価でLLM単体のオフライン対照を実測。PostgreSQLの並行再索引中に、訂正・撤回・権限外の根拠が返らないことを検証。[三言語レポート](g2-manual-controls-2026-12-03.md)。
- 🟢 [Done] 公式マニュアル10件に基づく3言語300問のレビュー候補を固定。候補を固定した時点で人手承認は0問。現況はレビュー票の集計を参照。[レビュー候補](g2-manual-review-2026-12-03.md)。
- 🟢 [Done] 訂正・撤回・矛盾・適用日・権限を含む30行を追加し、330候補のCSVレビューと旧版判定の検証を用意。予備比較と共有する出典は別splitとして集計。[レビュー手順](g2-lifecycle-review-2026-12-03.md)。
- 🟢 [Done] ライフサイクル30問のレビュー票に出典の章・オプション位置と期待結果を並べ、承認・差し戻しと実作業秒数を検証・集計。[30問レビュー票](g2-lifecycle-review-2026-12-03.md)。
- 🟢 [Done] Graphiti＋Neo4jの同一36問診断比較。標準抽出は時間上限に達し、登録済みエッジで検索と回答を実測。[診断比較](g2-graphiti-2026-12-03.md)。
- 🟢 [Done] Graphitiの抽出でJSONが出力上限に達し再試行される挙動を再現。出力配列の制約を加え、標準抽出で15文書を取り込み、固定36問を比較。[再検証](g2-graphiti-native-retry-2026-12-03.md)。
- 🟢 [Done] SARA実APIで1,000照会と1,000訂正サイクルの処理時間・API操作数・保存行サイズを測定。[運用計測](g2-operations-2026-12-03.md)。
- 🟢 [Done] 人手承認CSVからの確定処理を実装。各言語100問とライフサイクル5分類の承認を確認して出力する。人手承認の現況はレビュー票の集計を参照。
- 🟢 [Done] 同じ2版を使った1訂正・1撤回の3方式比較。旧版と権限外の根拠に漏れがないことを確認し、Graphitiの再抽出を含む反映時間を測定。[比較と判定](g2-live-lifecycle-2026-12-03.md)。
- 🟢 [Done] 分割した人手レビューCSVを集計・確定に使えるようにし、未判定の設問だけを再出力。重複した完了判定と作業秒数の二重計上を防止。[再開手順](g2-lifecycle-review-2026-12-03.md#split-submissions-and-resume--分割提出と再開--分批提交与续审)。
- 🟢 [Done] 票の候補・判定・承認を言語／シナリオ／split別に集計し、各言語100問までの不足件数を表示。 同一出典系列の多言語承認をまとめたカバー数と、split・言語別の承認不足シナリオも集計。[集計仕様](g2-lifecycle-review-2026-12-03.md)。
- 🟢 [Done] G2判定用の独立セット確定を追加。出典重複を検査し、独立splitの人手承認と個別シナリオの充足だけで判定する。 [三言語の仕様・検証](g2-lifecycle-review-2026-12-03.md#independent-g2-export--独立したg2評価セットの確定--独立-g2-评估集定稿)
- 🟢 [Done] 既存の開発・予備比較22出典と照合し、Python公式マニュアル12ページから独立候補を各言語108問作成。5種のライフサイクルと通常検索の出典位置・期待結果をレビュー票に記載。 [レビュー票](g2-independent-review-2026-12-05.md)
- 🟢 [Done] 独立レビュー票を言語・分類別に分担し、提出済み全票を照合して再開できる。独立候補の全判定で実作業秒数を検証。 [分担手順](g2-independent-review-2026-12-05.md#assignments-and-time-tracking--分担と実作業時間--分工与实际工时)
- 🟢 [Done] 独立レビュー残数から最大承認数と不足する必須シナリオを算出し、補充が必要な最低件数を報告。 [候補の充足見込み](g2-independent-review-2026-12-05.md#candidate-capacity--候補の充足見込み--候选容量)
- 🟢 [Done] 独立評価の確定前に正規化済み設問文の重複と評価意図のsplit間再利用を検出。現行324問で該当0件。 [検証結果](g2-independent-review-2026-12-05.md#duplicate-checks--設問の重複検査--题目重复检查)
- 🟢 [Done] 確定済み独立セット用の対比較採点器を実装。言語・シナリオ別に回答・引用・順位と、検索結果・モデル入力・最終引用への失効根拠の混入を集計。 [三言語の仕様](g2-independent-scoring.md)
- 🟢 [Done] G2独立比較の宣言条件（コーパス・モデル・Encoder・検索／生成予算・seed）を照合。予算超過を検出し、検索と全体のp50／p95、1,000照会あたりのトークンを集計。 [三言語の仕様](g2-independent-scoring.md)
- 🟢 [Done] 独立セットから実モデル比較ログを出力するランナーを実装。三言語18問・2試行の診断で、同じコーパス・モデル・予算を照合し、両方式の旧版・権限外根拠の混入0件。 [三言語の実測](g2-independent-model-diagnostic-2026-12-08.md)
- 🟢 [Done] G2ランナーを共通コーパスの横断検索に対応。紛らわしい資料と切替前・当日・後の時点質問を含む三言語66組で、旧版・適用外・権限外の根拠混入0件。別運用グループの引用は各6件。 [三言語の実測](g2-independent-shared-2026-12-08.md)
- 🟢 [Done] 横断検索ランナーで検索1位と同じ運用ケースにモデル入力を絞る選択肢を実装。66組の診断でSARA正答45→64、入力量65%減、失効・権限外の混入0件。 [三言語の実測](g2-leading-group-context-2026-12-08.md)
- 🟢 [Done] 横断検索ランナーに質問の記述から運用ケースを再選択する方式を追加。紛らわしい資料を14件加えた66組の診断で、検索首位が別ケースのときの誤引用はSARAで24/28→10/28、単純RAGで30/36→14/36。除外根拠の混入は0件。 [三言語の実測](g2-confusable-context-2026-12-08.md)
- 🟢 [Done] 版切替日の明示された時点検索を、切替に接する有効な版に絞る機能を実装。固定66組のうち時点質問はSARA 8/18・単純RAG 10/18から各18/18。時点質問の誤引用と除外根拠の混入は0件。 [三言語の実測](g2-edition-boundary-2026-12-08.md)
- 🟢 [Done] 切替日のない時点質問に版系列検索を追加し、同日に切り替わる手順を選び分け、特定できない場合はモデル呼び出し前に保留。96組の診断で両方式とも切替日なしは18/18正答、曖昧な同日切替は12/12保留、除外根拠の混入0件。 [三言語の実測](g2-edition-series-2026-12-09.md)
- 🟢 [Done] 選択した版系列の有効版を別途取得し、同じ項目で値が食い違う場合はモデル呼び出し前に保留して両出典を返す。126組の診断でSARA・単純RAGとも矛盾保留12/12、内容一致の正答6/6、除外根拠の混入0件。 [三言語の実測](g2-edition-overlap-2026-12-09.md)
- 🟢 [Done] 三言語の自由記述からタイムアウト・再試行回数・自動再試行を正規化して比較。90組の診断で両方式とも、矛盾18/18をモデル未呼び出し・両出典付きで保留し、別表現の同値18/18に正答。除外根拠の混入0件。 [三言語の実測](g2-edition-prose-2026-12-09.md)
- 🟢 [Done] 手順IDを確定検索の全経路で照合し、有効な根拠がなければ生成前に保留。前回と同じ90組で、両方式とも撤回6/6を無生成保留、誤引用2件→0件、同一手順の訂正版6/6正答。 [三言語の実測](g2-procedure-withdrawal-2026-12-09.md)
- 🟢 [Done] 選択手順の有効な根拠を順位と索引に依存せず取得し、上位10件外の反証を生成前に確認。固定90組で両方式とも英語CSVの矛盾2/2を両出典付きで無生成保留、全体90/90、誤引用と除外根拠混入は0件。 [三言語の実測](g2-csv-conflict-2026-12-09.md)
- 🟢 [Done] 診断後の出典重複をレビュー・確定・比較実行・採点で照合。324問のうち216問を正式評価から除外し、人手承認記録を保持した。 [集計と再開手順](g2-independent-review-2026-12-05.md#source-isolation-after-diagnostic-runs--診断実行後の出典分離--诊断运行后的来源隔离)
- 🟢 [Done] 診断未使用の公式マニュアル8ページから各言語72問を補充し、独立候補を各言語108問に回復。既存の提出票を保持し、重複なしでレビューを再開できる。 [三言語の検証](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] 既知の手順・版系列と適用日の根拠取得をCLIから実行できる。矛盾時の両出典付き保留、根拠なし・不足での保留を確認し、応答の不一致を拒否する。 [三言語の仕様・検証](retrieval-clients.md)
- 🟢 [Done] 差し戻したG2独立評価候補を修正して再提出できる。元の判定と作業時間を保持し、現行版の承認だけを正式評価に算入する。 [三言語の再提出手順と検証](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] 独立評価の未承認シナリオを優先し、件数を指定してレビュー票を出力。日本語の矛盾・時点・権限を先に提示できる。 [三言語の手順](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] G3開発試験の実文書を独立評価の出典照合に追加。MDN 9ページを除外し、現行候補の各言語108問を維持。 [三言語の検証](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] G3の自然な照会で使用したKubernetes 12ページも独立評価から除外。各言語108問と日本語の有効な人手承認8件を維持。 [三言語の記録](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] G3で使用したPro Gitの9ページを除外し、UnicodeとパーセントエンコードのURL表記違いも照合。各言語108問、日本語の有効な承認8件を再確認。 [三言語の記録](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] ブラウザーAPIの検索比較で使ったMDNの9ページも独立評価から除外。独立候補324問と既存承認を再照合。 [三言語の記録](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] 複数チャンクの比較で使ったオブザーバーAPIの9ページも独立評価から除外し、各言語108問と日本語の有効な承認8件を確認。 [三言語の記録](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Universal Brain Modelの評価分離を参考に、同じ版・ページのPython公式リファレンスの翻訳も出典の重複照合に追加。翻訳版の開発利用を模擬した試験で27問を除外し、実際の独立候補324問と有効な承認8問を再確認。 [三言語の検証](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] 独立評価の設問・期待判定・採用／除外する根拠を、同じCSVのIDと指紋で三言語のレビューカードに表示。各言語の次の5問を出力。 [三言語の手順](g2-independent-review-supplement-2026-12-09.md#review-cards--レビューカード--审核卡片)
- 🟢 [Done] 実モデル比較と採点の両方で、承認時の設問・期待結果・出典のSHA-256とレビュー記録を再照合。開発資料を追加した後も独立候補が各言語100問以上と必須5分類を維持できるかCIで検査する。 [検証記録](g2-independent-scoring.md#approval-integrity)
- 🟢 [Done] 端末に次の適格な独立評価の候補を1問表示し、判定・理由・実作業秒数から提出CSVを作成。既存指紋と判定を保持し、同じ設問の上書きを拒否。 [三言語の手順](g2-independent-review-supplement-2026-12-09.md#guided-submission--端末でのレビュー提出--终端引导提交)
- 🟠 [Next] 各言語108問の独立候補を保護し、英語100問、日本語81問、簡体字中国語100問の追加承認を目指す。各言語で未承認の分類を先に確認する。 [レビューの再開](g2-independent-review-supplement-2026-12-09.md#review-cards--レビューカード--审核卡片)
- 🟢 [Done] 同一課題で訂正・撤回と影響調査を比較し、実作業時間・正確性・費用を対で集計する試験を実装。自動試験は両方式とも2/2、索引更新前を含む旧根拠返却0件。 [三言語の方法と結果](g2-operator-comparison-2026-12-12.md)
- 🟢 [Done] 下流9件と108件の訂正・撤回を交互順で比較。両方式とも16/16件正しく完了し、旧版返却0件。台帳の重複読取を除いた単純RAGに対し、大規模訂正のAPI呼出は117→17回。 [三言語の実測](g2-operator-scale-2026-12-16.md)
- 🟢 [Done] 下流108件の訂正・撤回に一括取得の単純RAGを追加。全方式12/12件正しく完了し、旧版返却0件。一括RAGの応答待ち中央値が両課題で最短。 [三言語の実測と計時手順](g2-bulk-ledger-2026-12-16.md)
- 🟢 [Done] G2の人手試験を提出済み行の次から再開。中断した課題の再実行と、支援・未記録の待ちを含む時間を除外し、採点と元の時間は保持。実端末の自動試験で重複なしの6件と時間除外2件を確認。 [三言語の手順](g2-bulk-ledger-2026-12-16.md#resuming-and-excluding-time--試験の再開と計時除外--恢复试验与排除计时)
- 🟢 [Done] G2運用レポートに不足している実施順・対・計時除外の集計と公開用の出力を追加。既存ログの有効な人手計時は0組と確認した。 [測定状況と再現手順](g2-correction-value.md)
- 🟠 [Next] 一括台帳RAGを主対照に、新規の人手試験で6通りの実施順を揃え、同等の正確性で実作業時間30%以上の削減を判定する。独立評価の承認後は評価セット・再現手順・集計・失敗例をまとめる。 [計測と公開の手順](g2-correction-value.md)
- 🔴 [Later] 人手比較の後、一つのSource版から訂正履歴、影響先、再検証状態、代替根拠または保留を確認できる画面を実装する。 [最小実装の範囲](g2-correction-value.md#the-next-product-slice--次の製品実装--下一步产品范围)
- ⭕️ [Pending] 独立評価と運用時間の実測がそろうまで限定本番pilotへの移行判断を保留する。

**完了条件:** [成功基準](success-criteria.md)のG2指標を実測する。同じコーパス・モデル・予算で、PostgreSQL + pgvectorの単純RAGと比較する。Graphitiも可能な同条件で比較し、動かしていない構成を順位付けしない。検索index再構築中でも厳格な読取から失効知識が漏れない。

## G3 — 限定本番pilot（G2の価値実証後）

- 🟢 [Done] 1万・10万のRecord／Relation／Evidenceで、20並行の確定根拠取得と訂正中の旧版除外を開発環境で実測。出典固定の重複確認を整理し、改修後の両試行でp95 ≤ 500 ms・エラー率1%未満。[三言語レポート](g3-retrieval-load-2026-12-04.md)。
- 🟢 [Done] 字句・併用検索を1万件と10万件で20並行測定。再検証Jobの開始待ちと新版ベクトル索引の追従を実測し、旧チャンクが残る間も訂正前の版を除外。[三言語レポート](g3-search-load-2026-12-04.md)。
- 🟢 [Done] 10万件・20並行で字句p95 331 ms、字句一致ありの併用p95 319 ms、ベクトル補完のタイムアウト0/20。索引更新前の旧版除外を再検証。[再計測](g3-search-retest-2026-12-04.md)。
- 🟢 [Done] 1万・10万件の20並行で、数字で終わる識別子の1文字欠落を補完。両規模で上位10件命中20/20、タイムアウト0/20。索引更新前の旧版除外を再検証。 [仕様・負荷試験](hybrid-search.md#g3-missing-character-load-test--g3-文字欠落の負荷試験--g3-缺字负载测试)
- 🟢 [Done] 1万・10万件で12出典を同時に訂正し、旧版除外・Job待ち・新版索引の追従分位値を計測。両規模で旧版返却0件、実Workerが12/12件のRelationを候補に戻した。 [三言語の実測](g3-correction-burst-2026-12-04.md)
- 🟢 [Done] 1万・10万件で、検索20並行と12出典の訂正を重ねた負荷試験。訂正後の監視で旧版返却0件。Job滞留・待ち時間・新版検索を計測。 [三言語の実測](g3-search-correction-overlap-2026-12-05.md)
- 🟢 [Done] 厳密ベクトル補完でしきい値未満を集約前に除外。10万件・20並行の合成試験でp95が3,512→553 ms。再検証の時刻をDBに統一し、Relationを12/12件候補に戻した。 [三言語の実測](hybrid-search.md#exact-vector-fallback--厳密ベクトル補完--精确向量补充)
- 🟢 [Done] 手順ID・版系列に部分索引を追加。10万件・20並行の手順指定ベクトル補完でp95 341→28〜29 ms、各経路の命中100/100、訂正後の旧版返却0件。 [三言語の実測](hybrid-search.md#indexed-procedure-and-series-scope--手順版系列の索引--规程与版本系列索引)
- 🟢 [Done] 範囲指定なしのベクトル補完にHNSWと一致語による候補抽出を導入。10万件・20並行でp95 438→50〜59 ms、上位10件の命中50/84→79/84。訂正後、旧索引が残る間の旧版返却0/20。 [三言語の実測](hybrid-search.md#unscoped-vector-fallback--範囲指定なしのベクトル補完--无范围向量补充)
- 🟢 [Done] 三言語の実文書抜粋を含む10万件・20並行で、完全一致語なしの命中0/72→72/72、誤ヒット16/48→0/48。訂正中p95は32→49〜112 ms、新版は3/3取得、旧版返却0件。 [三言語の実測](hybrid-search.md#manual-search-with-no-intact-terms--完全一致語のない実文書検索--无完整词项的实文档搜索)
- 🟢 [Done] Kubernetes三言語版と自然な照会で10万件・20並行・訂正12件を4波で実測。命中117/192→144/192、誤ヒット11/72→0/72。訂正中p95 406→101〜129 ms、索引追従p95 569→110〜194 ms。旧索引残存中の旧版返却0件。 [三言語の実測](hybrid-search.md#natural-queries-during-repeated-corrections--自然な照会と連続訂正--自然查询与连续更正)
- 🟢 [Done] 日本語・簡体字中国語の自然照会を語分割と2文字索引で補完。実文書18ページを含む10万件・20並行・約66秒の訂正負荷で三言語各96/96、誤ヒット0件。訂正中p95 238 ms、索引追従p95 206 ms、旧版返却0/8,832。 [三言語の実測](hybrid-search.md#japanese-and-chinese-question-segmentation--日本語中国語の自然な照会の語分割--日语和中文自然查询分词)
- 🟢 [Done] 字句・CJK索引のGIN保留リストを調整。10万件・20並行の継続訂正で検索p95と索引追従を短縮し、各言語96/96と旧版返却0件を再確認。別のGit文書でも自然な照会を検証し、英語の根拠なし誤ヒットを抑制。 [三言語の実測](g3-search-gin-2026-12-09.md)
- 🟢 [Done] 日本語・簡体字中国語の隣接語の補完、頻出語の交差候補、局所照合を追加。Git文書の5種類の未命中を検証し、新規MDN文書と10万件・20並行の訂正負荷で再計測。 [三言語の実測](g3-cjk-context-2026-12-09.md)
- 🟢 [Done] CJK文脈検索で候補一覧を再利用し、採点前に語の存在を確認。10万件・20並行の訂正中p95は76.4→71.3 ms、索引追従は108.0→92.5 ms。Git・MDNで各言語48/48、誤ヒットと旧版返却は0件。 [三言語の実測](g3-cjk-performance-2026-12-09.md)
- 🟢 [Done] CJKの順位付けに同一チャンクの近接語と類似度を使用。Gitの首位命中136/144→144/144。新規の複数チャンク文書と10万件・20並行の訂正負荷を実測し、旧版返却は0件。 [三言語の実測](g3-context-ranking-2026-12-09.md)
- 🟢 [Done] 長文に重複を除いた段落チャンクを追加し、英語の候補を主題語ごとに抽出。10万件・20並行でオブザーバーAPIの首位命中112/144→144/144、Git・MDNも各144/144、誤ヒット合計0件。資源配分を固定し、訂正中の旧版除外も再検証。 [三言語の実測](g3-long-passages-2026-12-09.md)
- 🟢 [Done] 本文と同一のJSON複製部分から始まるチャンクを新規索引で省略。未使用の実文書と合成長文で1万件・20並行を反復計測し、チャンク数83,333→69,996、首位命中144/144、訂正中の旧版返却0件。 [三言語の実測](g3-mirrored-prose-2026-12-10.md)
- 🟢 [Done] 長文と構造化JSONが混在する10万件・20並行で、固有フィールドを保持しながら重複本文のチャンクを省略。777,076→765,617チャンク、首位命中144/144、索引更新前を含む訂正後の旧版返却0/10,560。10万件の比較では総容量と投入後の検索p95が上がった。 [三言語の実測](g3-mixed-prose-2026-12-11.md)
- 🟢 [Done] 併用検索で件数判定に使う列と重複採点を削減し、長文混在10万件の初回とウォームアップ後を分離して計測。変更後2回の初回p95は76.6〜91.7 ms、ウォームアップ後は42.5〜54.2 ms。HNSWは同一ベクトル・同一順序でも容量差を確認。 [三言語の実測](g3-search-phases-2026-12-11.md)
- 🟢 [Done] 10万件・20並行で36波・108訂正を4試行交互に実行。再検証ジョブ待ちp95を最大496.4 msから最大42.1 msに、索引追従p95を最大153.1 msから最大111.8 msに短縮。初期索引をそろえた追加比較でもジョブ待ちは短縮したが、索引追従の短縮は再現しなかった。6試行の旧版返却は0/290,861。 [三言語の実測](g3-sustained-corrections-2026-12-11.md)
- 🟢 [Done] 同一の初期索引で10万件・20並行の訂正を4試行。遅い上位5%の照会の約7割は検索枠待ち。CJK二文字の重複区間を省き、新版Record作成APIのp95を254〜259 msから149〜161 msに短縮。旧版返却0/64,215。 [三言語の実測](g3-search-latency-2026-12-12.md)
- 🟢 [Done] 訂正負荷で照会別の検索枠占有を計測し、負荷終了後の実行計画・バッファを記録。10万件・20並行で負荷の高い英語のtrigram照合と日本語のCJK候補取得を特定。 [三言語の実測](g3-search-plans-2026-12-12.md)
- 🔴 [Later] 訂正負荷中の頻出語候補取得で計画時間と実行時間を分けて測る。同じ初期索引の反復試験で検索p95と枠待ちが短くなり、索引追従が悪化しない変更を採用する。
- 🔴 [Later] DB最小権限、監査対象の不足、監査保持期間、restore drill、migration切戻し、運用指標
- 🔴 [Later] XServer VPS Cloudの拡張・接続・backup能力検証。App VPS + Managed PostgreSQL + NFSと通常VPS WorkerのHTTPS境界を実装
- 🔴 [Later] object保管方式を確定。NFSをbackupやS3 APIの代替とみなさない
- 🔴 [Later] 独立した利用者2名以上による2週間のpilotと、導入・訂正・調査時間の測定
- 🔴 [Later] 外部データの利用・再配布条件、削除・撤回・保持policyの確定

**完了条件:** 固定環境のSLOと復元目標を満たし、利用者が訂正・根拠追跡を継続利用する。費用、障害時対応、制限を明文化する。利点がなければ保存API／データ管理基盤へ範囲を縮小し、独自DBとしての機能拡張を止める。

## G4 — 実証後に選ぶ拡張

- 🔴 [Later] Asset processing、media metadata抽出、derived-Asset lineage（旧Nextから移動）
- 🔴 [Later] 10,000件超Eventのstaging、streaming Import／Export、大規模非同期Snapshot／split
- 🔴 [Later] WordPress差分同期・再送、trainer callback、Run比較・checkpoint詳細
- 🔴 [Later] Data Refineryの版付きAssessment・権利／用途別eligibility。Coverage／Information Gainは単純選定より改善した場合に採用
- 🔴 [Later] 複数組織SaaS、RLS等の防御追加、partition／分散化は測定された必要性に基づく

## 研究track — DBのリリースから独立

- 🟢 [Done] **根拠の条件を組み合わせた検証。** TensorAxiomを着想に、版の切替・訂正・権限縮小が重なる場合を二段の根拠経路APIの回帰試験に追加。切替前日・当日・翌日の値と両引用、訂正後の保留、権限縮小時の拒否を確認。 [三言語の検証](g2-exact-path-api-2026-12-22.md#combined-conditions--条件を組み合わせた検証--组合条件验证)
- 🟢 [Done] 未使用の三言語の実文書で、単独変更と組み合わせ変更を各108照会で比較。両群とも正答・両引用54/54、保留の適合率・再現率36/36、権限拒否18/18。旧索引を残した照会で無効な返却は単独0/54・組み合わせ0/108。照会の合計は0.644秒・0.830秒。 [三言語の比較結果](g2-edition-path-comparison-2026-12-24.md)

- 🟢 [Done] G2の経路順診断を再生し、検証済み終点Recordの値を直接返した。SARA・単純RAGとも正答・両引用24/24、除外根拠の混入0件を維持し、モデル呼出24回→0回。 [三言語の結果](g2-verified-path-answer.md)
- 🟢 [Done] 未使用の三系列の公式手順を三言語で用い、直接返却と実モデルを比較。両方式とも変更なしで正答・両引用18/18、応答中の変更72試行で無効な回答の返却0件。変更なしのp95は直接53.2 ms・実モデル746.5 ms。 [三言語の結果](g2-live-path-answer-2026-12-22.md)
- 🟢 [Done] 二段の検証済み経路から値と両引用を返す `POST /api/v1/search/exact-path` を実装。三言語のMDN CSS資料で両方式とも変更なしで正答・両引用18/18、応答前の変更72試行で無効な値・引用0件。変更なしのp95は直接43.5 ms・実モデル662.0 ms。 [API仕様と三言語の結果](g2-exact-path-api-2026-12-22.md)
- 🟢 [Done] WhiteMatterを着想に、同一版・同一出力形式の根拠断片をパック間で共有するオフライン実験。合成300パックで都度整形と一致。 [三言語の結果](evidence-fragment-pool.md)
- 🟢 [Done] PHOTONを着想に、階層索引で根拠を絞って原文側で照合する実験。合成7ケースで全走査と一致。 [三言語の検証](hierarchical-evidence.md)
- 🟢 [Done] 訂正・撤回・矛盾で関係する問いだけを再検証候補にし、件数上限・完了確認付きで再開するオフライン実験。合成100問で全走査と同じ3問を選択。 [設計・検証](evidence-followups.md)
- 🟢 [Done] RWKV-7を着想にした再帰状態の来歴照合をオフラインで検証。追記時は再利用、訂正・撤回・権限等の変更時は再構築し、6ケースで全再生と一致。[三言語レポート](rwkv-recurrent-evidence.md)。
- 🟢 [Done] 固定した実モデル（RWKV-7 World 0.1B）で状態再利用と全再生を比較。三言語で回答・引用の正確さ、遅延、状態サイズとピークRSSを測定し、訂正・撤回・権限縮小後に初期状態から再計算することを確認。[三言語レポート](rwkv-recurrent-evidence.md)。
- 🔴 [Later] 実文書・指示調整済みモデルで、自由記述の引用精度、長文、複数ワーカーでの権限変更と状態破棄を検証する。現時点では研究用の評価とする。

- 🔴 [Later] [意味凝縮 SC-0〜SC-2](semantic-condensation-and-concept-discovery.md)：文章量と文脈多様性の比較、条件付き概念抽出、既存概念との照合、上限付き再探索。生成例を独立証拠に数えず、未知事例で有用性を測る。

- 🟢 [Done] **根拠パックの差分再構築（オフライン実験）:** `bun experiments/evidence-delta.js`。固定依存関係の合成1,000パックで、訂正・撤回・承認取消は各2パックのみ再構築。新規根拠は1、無関係な変更は0。広範囲の変更や変更履歴の欠落時は全件再構築し、欠落時は正本スナップショットを使用。全ケースで全件再構築の結果と一致。削減率はパックの処理件数であり、LLMのFLOPsや本番速度ではない。
- 🟢 [Done] RISAの依存単位失効・再利用時の登録条件と、SARA Engineの同一入力比較を根拠パックの合成再生に適用。版・権限・撤回を含む664応答が全件再計算と一致。[三言語の検証結果](related-projects-evidence-cache-2026-12-04.md)。
- 🔴 [Later] G1の版固定・失効検知後、実データで差分更新と全件再構築を比較。依存索引の保守、検証、再構築を含む総時間・メモリを計測し、撤回済み根拠が再利用される場合は採用しない。推論と文章化の分離は根拠パックを候補に検証し、局所逆伝播は独立研究とする。

- 🟢 [Done] **根拠量の制御と経路選択（オフライン実験）:** `bun experiments/evidence-routing.js`。確定済みIDの照会だけ必要な根拠を抽出し、欠落・曖昧・予算超過・対象外の照会は追加確認へ回す。差分再構築後の訂正版を使い、撤回後は簡易経路を拒否。合成例のJSONは95→52 UTF-8 bytes。
- 🔴 [Later] 実モデルで固定経路と比較し、回答品質・入力トークン・追加確認を含む総コストと遅延を測定する。量子化、KV管理、先読み生成は推論サーバー選定後の比較対象。

- 🟢 [Done] **品質ゲート付き根拠パック縮小（オフライン実験）:** `bun experiments/evidence-pruning.js`。候補選定と検証の照会を分け、元のパックと根拠・版・経路が一致した場合だけ縮小を採用。合成例は6→3件、305→154 bytes。同じ3件を残す固定対照は中国語＋英語の照会で劣化し、元のパックに戻った。
- 🔴 [Later] 実トレーナーを導入する場合は、全幅・最初から小幅・同じ時点のランダム縮小を比較し、候補探索と失敗分岐も含めて同品質までの総GPU時間を計測する。

- 🟢 [Done] **明示条件で打ち切る根拠照会（オフライン実験）:** [CRAM論文 §4.2](https://arxiv.org/html/2611.17309v1)の早期停止を着想に、要求IDの根拠がすべて一意に揃う場合だけ簡易経路を選ぶ。欠落・曖昧・予算切れは追加確認に回す。`bun experiments/evidence-stop.js` では構築済み索引に対し、1,000件の走査に対する2回のID照会を確認。
- 🔴 [Later] 本番化の前に、同一スナップショット・権限境界・版固定を保証し、索引構築や更新を含めて全走査と比較する。

- 🟢 [Done] **対比較記録と候補撤回:** [自己重み編集論文](https://arxiv.org/html/2611.21885v1)から評価手順を採用し、既存根拠縮小実験へ入力hash、全照会の変更前後結果、拒否理由を追加。全件拒否の検証集合での誤採用を防止。`bun experiments/evidence-pruning.js --json`。[検証・制限（日本語／English／简体中文）](paired-evidence-evaluation-progress-2026-11-19.md)。
- 🔴 [Later] 実モデルの評価基盤で、探索・採否・最終評価を分離し、同一seed／token予算の対比較と総コスト・分野別退行を測定。重み自己編集は独立研究とし、本番DBの自動変更へ接続しない。
- 🟢 [Done] **取り外し可能なLoRAの初回比較。** Qwen2.5-0.5Bに同じSARA検索結果を渡し、三言語の未使用設問84試行で返却時の正答・判定一致は78→80件。生出力の保留は8/36→36/36。一方、訂正後の正答・引用一致は12/12→10/12だった。旧版・権限外の値や引用の返却は両方式0件。別集計の記憶残存試験を含め、取り外し後は99/99試行で基準と一致。 [三言語の比較結果](g2-lora-answers-2026-12-22.md)
- 🔴 [Later] 訂正後に現行根拠より例示を選んだ二件の退行を対象に、例示と訂正版の対比を増やす学習条件を同予算で比較する。別のseedと未使用の手順で、保留の改善と無関係な設問の品質を再検証する。
- 🔴 [Later] **変わる事実を外部根拠に委ねる小型モデル。** KLLMの事前学習を着想に、既存の小型モデルで、基盤のみ・識別子と値の対応を固定したLoRA・例ごとに対応を入れ替えたLoRAを比較する。二つのLoRAは学習例の構造・トークン予算・設定をそろえ、全方式に同じSARAの根拠を渡す。出典系列と手順を分けた未使用の三言語設問で、単一根拠と多段の根拠を扱い、同じ質問の根拠を差し替えたときに回答が追従するかを測る。訂正・撤回・権限変更・根拠欠落・矛盾を含め、正答と引用の一致、保留の適合率・再現率、根拠を与えない場合の既知値の再生、無関係な設問の退行を測る。最終応答の版・権限・根拠の確認はSARAが行い、失効・権限外の値や引用の返却は0件を必須とする。 [KLLMプレプリント §3](https://arxiv.org/html/2607.12831v1#S3) · [既存のLoRA比較](g2-lora-answers-2026-12-22.md)
- 🔴 [Later] **小型化の効果は別に測る。** 上の試験で根拠への追従が改善し、各言語の正答・引用が事前に定めた許容範囲に収まれば、同じ根拠・機器・生成予算で異なるサイズのモデルを比較する。品質の下限を満たす構成について、重みの容量、検索込みのピークメモリ・p95・費用を測る。
- 🟢 [Done] **小型LoRAの逆伝播・MeZO型比較。** 同じ基盤・データ・Adam、各75秒・2 seedで比較した。MeZO型で学習時のMLXピークが約33%低下したが、訂正後の正答・引用一致は逆伝播23/24、MeZO型7/24。両方式とも品質目標に未到達で、失効・権限外の値や引用の返却は0件。MeZO型は研究候補に留める。 [三言語の結果](g2-lora-mezo-2026-12-22.md)
- 🔴 [Later] **過去の修正記録を使った次の修正候補選び。** アダプター比較後、保存した誤答・採否理由から学習例を選ぶ方式を、固定手順での選択と同じ学習予算で比較する。局所的な重みの直接編集は別の実験とし、同じ未使用設問と退行許容幅を適用する。評価や不採用の試行を含めた総時間・ピークメモリを計測する。旧版・権限外の値や引用が返却された候補は採用しない。 [ROMEの評価設計](https://arxiv.org/abs/2202.05262)

- 🟢 [Done] StepJEPAの中間状態への介入を参考に、多段で使う根拠の差し替え・除外を研究用試験に導入。合成三言語18ケースのローカルモデル比較で、差し替え6/6正答、引用完全一致3/6、根拠欠落時の保留0/6を確認。 [三言語の検証](stepjepa-evidence-intervention-2026-12-11.md)
- 🟢 [Done] Sleep論文の例選定を三言語48件で検証。正答と引用の同時一致は例なし14件、無作為1件、失敗優先8件。例のコードが混入したため自動挿入を見送り、混入検査を追加した。例なしで根拠の欠落を先に確認した再生試験は38件。 [三言語の検証](sleep-evidence-rehearsal-2026-12-14.md)
- 🟢 [Done] 同じ対象の別表現を対応付ける研究試験。三言語の自然文で両検査付きの直接検索15/180→対応検索150/180。別資料の誤字等で対象外12件中2件に誤ヒットし、資料群全体の失効で無関係な検索も止まるため本番適用は保留。 [三言語の検証](paired-manual-search-2026-12-15.md)

- 🟢 [Done] **検索順位の説明・再構成実験。** [iWSP論文](https://arxiv.org/html/2611.18114v1)の明示的な計算と再構成監査を、検索の比較基準に応用。題名・本文の一致を別々に採点し、寄与を出力する。合成三言語fixtureでID順との比較と独立した式による順位再構成を確認。実行は `bun experiments/interpretable-ranking.js`。
- 🔴 [Later] G2の固定評価セットで、字句順・説明可能な順位付け・Embedding併用を比較する。題名だけ一致する誤誘導、表記ゆれ、訂正・撤回を含め、品質と根拠の再現性を確認してから順位付けを本番へ採用する。

- 🟢 [Done] **順位付け重みの進化戦略比較。** [Evolution Strategies at Scale §3](https://arxiv.org/html/2509.24372v3)の摂動・評価・更新を、検索の題名／本文重み比に適用したオフライン実験。固定重み、グリッド、進化戦略は別の合成評価6件でいずれもTop-1が3件。調整評価はグリッド5回、進化戦略65回。出典失効を模した対象外文書は全方式で0件。`bun experiments/ranking-evolution.js`。この比較では進化戦略の優位性は確認できなかった。
- 🔴 [Later] 順位付けの特徴や調整対象が増えた場合に、同一評価予算・複数seed・独立評価集合で進化戦略を再比較する。
- 🔴 [Later] **根拠採点器の活性値摂動。** Dustを着想に、小型の二層採点器で活性値摂動、重み摂動、逆伝播を同じ構造と実行時間予算で比較する。訂正前後と紛らわしい根拠を含む固定集合を複数seedで試し、順位品質、総計算時間、ピークメモリを測る。Dust論文が報告する事前学習の計算負担を踏まえ、小規模な実験として扱う。 [Dust](https://qlabs.sh/research/dust)
- 🔴 [Later] **固定リザバーによる再検証順の提案。** 訂正・撤回のイベント種別と間隔を固定Echo State Networkに入力し、線形の出力層をリッジ回帰で学習する。未使用の出典と期間で、FIFOおよび同じイベント特徴のリッジ回帰と比較し、影響の大きい案件の着手待ち時間、処理漏れ、再生コストを測る。モデルは優先順のみを提案し、対象確定・権限確認は既存の規則で行う。権限変更後の状態破棄と再生も検証する。 [Echo State Network §4.1](https://www.ai.rug.nl/minds/uploads/PracticalESN.pdf#page=10) · [根拠の再検証](evidence-followups.md)

- 🔴 [Later] Structure／Delta／Transformation、構造共有・未知関係生成、factorization／composition
- 🔴 [Later] cross-modal Factor、自己組織化Unit／Assembly、Stability／Replay、Spectral scorer
- 🟢 [Done] 固定アンカーを使うレビュー候補選択を合成データで試験。[実験結果](platonic-anchor-selection.md)。
- 🔴 [Later] 原出典単位で分割した実クロスモーダルデータで、同予算の無作為・層化選択と比較し、アンカーが欠落させる属性を測る。
- 🔴 [Later] Fractal Canopy FC-0〜5、HLC-0〜4、ICP-0〜5、SNN-L0〜5、RISA／SARA Engine
- 🔴 [Later] 価値実証後、SNNを連想検索の候補生成に使い、通常検索と同じコーパス・予算で命中率と遅延を比較する。PostgreSQLの版・失効・権限を候補の採用時に照合する。

詳細な個別項目と段階名は[旧roadmap](roadmap-archive-2026-09-05.md)および各研究文書を保持する。研究ごとに一つの仮説、単純baseline、held-out分割、計算予算、失敗条件を事前固定する。toy experimentで価値が出る前に本番schemaを追加しない。研究が失敗してもG0〜G3は成立する構成を維持する。

## 進捗更新のルール

1. Nextは現在着手するgateの未完了項目だけに付ける。後段は依存gateが完了してからNextへ移す。
2. Doneへ移す際は、変更・migration・試験コマンド・結果・残る制限をprogress文書へ記録する。
3. API数やtable数を成果指標にしない。正しい訂正、根拠の再現、利用者の工数削減を評価する。
4. 各gateで続行／範囲縮小を決定する。未達のまま研究機能追加で成果を代替しない。3言語版を同時に更新する。
