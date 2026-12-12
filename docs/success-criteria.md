# プロジェクト成功基準

## 2026-09-05改訂: 製品と研究の成功条件を分離する

現在の開発順序は[Roadmap](roadmap.md)、判断根拠は[設計評価](database-direction-review-2026-09-05.md)を正本とする。以下の数値は**未測定の初期受け入れ目標**であり、実績ではない。下部の従来の「段階別の成功」は長期構想として保持し、順番どおりの実装や全研究の成功をDB製品の必須条件にしない。WordPress連携も初期必須から外す。

English: Product success requires reliable revisions, corrections, retrieval, and reproducible usage. Neural research is evaluated separately. Numerical gates below are proposed targets, not measured results.

简体中文：产品成功取决于可靠的版本、更正、检索和可重现的使用记录。神经网络研究单独评估。以下数值是拟定目标，并非实测结果。

### G0／G1: 正しさの必須gate

| 指標 | 目標と測定方法 |
| --- | --- |
| 未承認内容の承認扱い | 全書き込み経路・同時更新・再実行の回帰ケースで0件 |
| 権限外データの取得・変更 | 現行の単一workspaceで非メンバー・無効メンバー・権限不足を含む複数ユーザーと各scopeのAPI／Job／Export／Assetテストで0件。複数組織対応の前に2 workspace間の越境0件を別途検証する |
| 訂正・撤回後のstrict retrieval | 更新commit後に開始した読取で、失効revisionを現在有効として返す件数0。再計算待ちは不足として返す |
| 依存関係と出典の再現 | 管理対象fixtureの全結果が固定revision・Decision・元証拠へ到達、100% |
| Job再実行 | kill、lease切れ、旧Worker遅延、Redis停止ケースで二重効果・旧claim確定0件 |
| Snapshot再現 | fixtureで本文・出典版・Asset hash・policy版一致100%。消去済みは再現不能理由を返す |

有限のテストで全障害がないと証明したことにはしない。failure case、未対応経路、復元できないlegacyデータを報告する。

### G2: 同じ条件での価値比較

最初に製品仕様・運用手順コーパスと、300問以上（日本語・英語・简体中文を各100問以上）の評価セットを固定する。訂正、撤回、時点質問、矛盾、根拠不足、通常検索を各言語に含める。翻訳版・同一Source由来・近重複は同じsplitにまとめ、Source群と時期で開発用／held-outを分離する。対象revisionと期待根拠を人手で確認し、件数と分布をレポートに保存する。

比較は (A) LLM単体、(B) 同じPostgreSQL + pgvectorの単純RAG、(C) SARA、(D) Graphitiの実行可能な構成。Bにも更新・削除処理を用意し、不当に古いindexのまま比較しない。入力、LLM版、Embedding版、token上限、抽出・再索引を含む計算費用を揃える。揃わない差は明記し、未実行のDを劣位とは判定しない。

- 検索: Recall@10、nDCG@10、根拠revisionの正解率。言語別に報告する。
- 回答: 正確性、根拠一致率、根拠がない場合の保留率、訂正後の誤った旧情報採用率。
- 運用: 1件の訂正が利用可能になるまでの時間、根拠調査の操作数・人手時間、再索引／抽出費用。
- 費用: 1,000 query・1,000訂正あたりの推論、計算、storage、運用工数。回答精度だけで採否を決めない。

**継続判断の初期目標:** SARAはBに対して回答正確性の低下を2 percentage points以内に抑え、訂正後の誤った旧情報採用を相対50%以上削減するか、同等の正しさで人手の訂正・根拠調査時間を30%以上削減する。Bの旧情報誤用が0なら削減率を計算せず、工数の比較で判断する。G0／G1の正しさは、この性能trade-offで免除しない。

同一questionのpaired比較、試行数・seed・95%信頼区間を保存する。LLM評価だけで結論を出さず訂正／根拠ケースを人手確認する。差が測定誤差の範囲なら「優位性未確認」とし、独立したheld-outで一度再検証する。再検証でも利点がなければDB差別化の拡張を止め、既存保存APIの用途に縮小する。

<a id="g2-operations"></a>

### G2 operator comparison / 訂正業務の対比較 / 更正操作对照

2026-12-12 · [Access boundaries / 権限境界 / 权限边界](access-boundaries.md) · [Diagnostic / 診断 / 诊断](g2-csv-conflict-2026-12-09.md) · [Automated workload / 自動負荷試験 / 自动负载试验](g2-operations-2026-12-03.md)

**English.** Both retrievers scored 90/90 in the diagnostic with the same procedure check. When simple RAG makes zero stale-answer errors, the relative reduction is undefined. Apply the existing target of at least 30% less hands-on time at equivalent correctness. The current schema permits one workspace per server. Require zero unauthorized access within that boundary and test two-workspace isolation before any multi-organization rollout.

**日本語。** 同じ手順照合を使った診断では両方式とも90/90だった。単純RAGの旧情報誤用が0件なら相対削減率は算出できないため、既存の「同等の正しさで人手時間を30%以上削減」を検証する。現行schemaは1サーバー1 workspaceに限定している。現行境界で権限外アクセス0件を求め、2 workspace間の隔離試験は複数組織対応前の必須条件とする。

**简体中文。** 在采用相同流程核验的诊断中，两种方案均为 90/90。简单 RAG 误用旧信息为零时，无法计算相对降幅，应验证既有的同等正确性下人工时间减少至少 30% 的目标。当前每台服务器仅有一个工作区，要求该范围内越权访问为零。在支持多个组织之前须验证两个工作区之间的隔离。

| Stage / 工程 / 阶段 | English | 日本語 | 简体中文 |
| --- | --- | --- | --- |
| 1 | Fix identical source revisions, roles, downstream links, expected affected IDs and compute budgets. Give both systems update and withdrawal paths. Alternate system order across operators. | 同じ出典版・権限・依存関係・影響先の正解ID・計算予算を固定する。両方式に更新と撤回の手段を用意し、担当者ごとに実施順を入れ替える。 | 固定相同来源版本、权限、依赖关系、受影响对象的正确 ID 和计算预算。两种方案均支持更新和撤回，按操作人员交替安排顺序。 |
| 2 | Start at the correction or withdrawal notice. Verify exclusion of the old revision, identify affected Relations, Snapshots and Runs, then verify the replacement or abstention and explain the earlier citation. | 訂正・撤回通知から計測し、旧版除外、影響するRelation・Snapshot・Runの特定、新版取得または回答保留、過去の引用の説明まで確認する。 | 从收到更正或撤回通知开始计时，核对旧版排除，定位受影响的关系、快照和训练运行，验证新版检索或暂缓回答并解释历史引用。 |
| 3 | Record task, operator, order, outcome, missed or extra IDs, active seconds including rework, system wait, actions and cost per arm. Report failures separately. Exclude QA review time. | 方式別に課題・担当者・順序・成否・見落としと過剰抽出・手戻り込み実作業秒数・システム待ち・操作数・費用を記録する。失敗を明示し、設問レビュー時間は工数から除く。 | 每种方案记录任务、人员、顺序、成败、遗漏和误报、含返工的人工秒数、系统等待、操作数与成本。单列失败，排除评估题审核时间。 |
| 4 | Compare matched tasks at equal correctness. Report paired counts, 95% intervals and time saved as 1 − total SARA active time / total RAG active time. Incomplete pairs or uncertain results leave the decision open. | 正しさが同等の対応課題で、組数・95%信頼区間と、1 − SARA実作業時間合計 ÷ RAG実作業時間合計を報告する。組の欠落や不確実な差があれば判定を保留する。 | 在正确性相当的配对任务中报告配对数、95% 置信区间及节省比例，即 1 − SARA 人工总时间 ÷ RAG 人工总时间。配对缺失或差异不确定时暂缓判定。 |

### G3: 限定pilotの運用gate

初期試験は10⁴、次に10⁵ Recordと10⁵ Relationで行い、平均・最大payload、次数分布、hot node、更新割合、同時接続数、CPU／RAM／disk／ネットワーク、DB設定を保存する。件数だけの性能報告は禁止する。

- 初期負荷目標: 20同時client、LLM生成を含まないretrieval p95 ≤ 500ms、API error < 1%。query Embeddingとrerankの時間・費用は別計測して総時間も示す。
- 訂正による検索派生物の追従: p95 ≤ 60秒。追従前でもstrict読取の失効除外は維持する。
- 耐久性: backup fixtureの復元で参照切れ・hash不一致0件。初期RPO ≤ 24時間、RTO ≤ 4時間を別環境で実測する。これはpilotの目標であり、本番契約は利用者と決める。
- 利用: 独立利用者2名以上が2週間使い、根拠参照・訂正・Snapshot再現を実行し、継続利用価値と負担を報告する。

これらの閾値はbenchmark前に固定する。変更は理由と旧値を記録し、結果を見て都合よく成功扱いしない。大規模化はこの測定で必要性が示されてから行う。

### 研究は別に判定する

未知relation生成、自己組織化、cross-modal転移、SNN等は下部の長期指標で検証する。「新関係を生成できない」は研究仮説の未達であり、訂正可能な知識DBの失敗とはしない。逆に、toy実験の成功だけで本番DBや顧客価値が成立したとも判定しない。

## 一文での成功定義

AIの知識をモデルの重みから切り離し、検証・修正・共有・継承できる持続的な知識基盤を作ること。

モデルが交換されても、知識、経験、評価、関係、出典、修正履歴が失われず、再利用され続ける状態を目指す。

## 成功の本質

成功はPostgreSQLへ大量のデータを保存することではない。次の状態を実現することである。

- WordPress、LLM、SARA、RISA、学習スクリプトが共通のKnowledge Serverを利用できる
- データが出典、生成元、修正者、評価、学習利用履歴、概念、関係、反例まで追跡可能である
- 新しい情報を追加しても、システム全体を再学習せずに利用できる
- 誤った知識を修正すると、以後の利用者へ反映できる
- 同じ知識をLLM、SNN、RISAなど複数のAI方式で共有できる

## 段階別の成功

### 第一段階：データ基盤の分離

```text
AI-data-manager
＝入力・編集UI

Knowledge Server
＝データの正本
```

以下を実現する。

- Dockerで安定起動する
- API経由でデータを登録できる
- WordPressから同期できる
- データ履歴が残る
- JSONLを入出力できる
- 画像・音声などのアセットを管理できる
- データを検索できる

### 第二段階：品質管理

```text
候補
→ レビュー待ち
→ 承認
→ 学習利用
→ 評価
```

以下を分析可能にする。

- どのデータが性能改善に寄与したか
- どのデータが誤答を増やしたか
- どの生成モデルのデータ品質が高いか
- どのカテゴリーのデータが不足しているか

この段階では、データ数よりもデータの有効性を測定できることを重視する。

### 第三段階：知識変換

1つの入力から、用途の異なる成果物を生成できるようにする。

```text
文章
├── LLM用Instructionデータ
├── Q&Aデータ
├── DPOデータ
├── SARAイベント列
├── 概念
├── 実体
├── 関係
└── 出典情報
```

登録した情報を用途ごとに何度も作り直さず、Knowledge Serverを知識変換基盤として利用できる状態を目指す。

### 第四段階：経験からの構造形成

複数の観測から関係候補を形成する。

```text
ベルが鳴った
→ 食事が出た
→ ベルが鳴った
→ 食事が出た
```

この反復から、以下のような関係候補を生成する。

```text
ベル --predicts--> 食事
```

関係には証拠数、反例数、確信度、時間差、有効期間、文脈を保持する。この段階に到達すると、システムはデータ管理を超え、限定的ながら経験から構造を形成する。

### 第五段階：構造共有からの未知関係生成

複数の具体例から再利用可能な構造パターンを抽出し、新しい事例へ適用する。

```text
既知の複数構造
→ 共通パターン
→ 新しい事例への変数割当
→ 未保存relationの候補生成
→ 根拠・反例・文脈を含む検証
```

保存済みrelationの検索ではなく、held-out relationを構造から候補生成できることを成功条件とする。推論候補と検証済み事実は分離し、導出経路を再現可能にする。

具体経験を共通Structure＋型付きDeltaとして決定的に再構成でき、複数Deltaから再利用可能なTransformation Patternを抽出できることも評価対象とする。圧縮率だけでなく、例外保持率、復元成功率、変換による予測改善を同時に満たす必要がある。

さらに、人間定義の分類や全グラフ同型判定だけに依存せず、局所Unitの再利用から名前のない共有構造を形成できることを研究目標とする。そのUnitは頻出であるだけでは不十分で、held-out予測、別文脈への転移、圧縮、検索のいずれかを改善し、出典と反例へ戻れる必要がある。

構造候補は、独立した知的Verifierだけでなく、予測誤差、分岐競合、恒常性、Replayを用いて低コストに選別できることを目指す。ただし動的安定性を真実と同一視せず、外部検証状態と分離する。環境変化に適応しながら、少数例と反例を保持できることを成功条件に含める。

### 第六段階：クロスモーダル構造転移

文章、映像、音・音楽、触覚のnative valueと固有residualを保持しながら、一つのモダリティで得たFactorを別のモダリティへ適用する。

```text
Source modalityのStructure
→ cross-modal Factor候補
→ Target modalityへのbinding
→ Targetのheld-out予測・再構成・行動
```

表面波形、Embedding、収録時刻が似るだけでは成功とみなさない。Target modalityだけで学習したbaselineより予測または制御を改善し、hard negative、alignmentずれ、dataset leakageへの耐性を示し、元観測・segment・出典・residualへ戻れることを成功条件とする。

### 最終段階：持続的なAI記憶

SARAや他のAIがKnowledge Serverを使うことで、モデル単体や通常のRAGよりも次の点で優れることを目指す。

- 長期的一貫性
- 知識の修正可能性
- 出典の追跡可能性
- 個人・プロジェクトへの適応
- 過去の経験の再利用
- 継続的な知識更新
- 回答根拠の説明可能性

## 成功を測る指標

### 技術指標

- API応答時間
- WordPress同期成功率
- データ欠損率
- 重複率
- 検索精度
- インポート速度
- バックアップ復元成功率

### データ品質指標

- 承認率
- 修正率
- 出典不明率
- 矛盾検出率
- 重複検出率
- 評価済みデータ率
- 原文からDataset Snapshotまでのlineage完全率
- taxonomy版ごとの知識空間coverageと不足cell減少率
- 同じ役割を持つデータの冗長率
- 文脈・時点付きClaim Clusterへ整理された矛盾の割合
- policy依存training eligibilityの理由説明率

### AIへの効果

- 正答率
- 幻覚率
- 根拠提示率
- 過去情報の再利用率
- 知識修正後の反映率
- 未学習情報への適応速度
- held-out relation候補生成精度
- 構造パターンの再利用率
- 類推のprecision@k
- 推論confidenceの較正誤差
- 推論導出の再現率
- Structure＋Deltaの再構成成功率
- 例外・反例保持率
- Transformation Pattern再利用率
- 自己組織化Unitの経験間再利用率
- latent Unitによるheld-out予測利得
- データ分割・時期・modality変更後のUnit安定性
- Unitの過剰統合率・過剰分裂率
- latent Unitの交絡検出率
- 構造予測のcalibration error
- 反例・環境変化を受けた後の適応速度
- Replay後の回帰率
- 正しい低頻度構造の保持率
- 力学的検証による人間・LLMレビュー削減量
- cross-modal Factor alignment精度
- Target modalityにおける予測・再構成利得
- held-out modality pairへの転移成功率
- modality固有residual保持率
- hard negativeの誤共有率
- Factor applicability profileの較正誤差
- alignmentずれとdataset leakageへの耐性
- 推定Information Gainと実測評価利得の較正誤差
- 同一計算予算でのrandom／quality-only／value-driven選定の性能差
- curriculum順序あり／なしの学習効率差
- Dataset Snapshotから原文・権利・変換器版への復元成功率

## 比較評価

以下の3構成を同じ課題で比較する。

```text
LLM単体
LLM + 通常のRAG
LLM + SARA Knowledge Server
```

Knowledge Server構成が、正確性、一貫性、修正容易性、追跡可能性で優位になることを示す。

## 失敗の兆候

以下は成功とはみなさない。

- 大量保存できるが実際には使われない
- 関係が増えすぎて検索できない
- LLM生成の誤情報を無検証で蓄積する
- WordPressとPostgreSQLが同時に正本になる
- データ構造が複雑すぎて人間が管理できない
- 概念・関係形成のコストが効果を上回る
- 通常のRAGと性能差がない
- 個別関係を保存するだけで、未保存関係を生成できない
- 構造共有が誤情報を無制限に波及させる
- 自己組織化Unitが収集元や形式などの交絡だけを表現する
- 共有表現が一つへ潰れる、または経験ごとに過剰分裂する
- 動的に安定していることを理由に誤情報を確定知識へ昇格する
- 頻出構造が例外・少数例・環境変化を消す

保存量そのものを目的にせず、必要な知識を必要な場面で正しく取り出し、修正可能な形で利用できるかを評価する。

## SARAとの関係

SARAが新しいモデルへ変化しても、これまで蓄積した経験と知識を失わないことが重要な成功状態である。

研究上は、外部化された記憶と構造学習によって、モデル単体では得られない継続性を実証することを最大の成果とする。
