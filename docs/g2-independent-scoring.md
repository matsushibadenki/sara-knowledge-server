# G2 independent scoring / G2独立評価の採点 / G2 独立评估评分

2026-12-08

**English.** The scorer binds a paired run to the exact bytes of the frozen evaluation packet with SHA-256. Each trial must include exactly one result pair per approved case. It reports exact decision and answer, exact citation sets, Recall@10, and nDCG@10 by language and scenario. Ranking metrics apply to cases with expected citations. Explicitly excluded evidence is counted independently in the ranking, model input, and final citations. Denied cases flag any evidence in those fields. The scorer checks the declared paired conditions and per-query measurements. Auditing the actual runner and checking free-text leakage are separate steps. The controlled tests include a correct answer that still used an obsolete revision in model input.

**日本語。** 採点器はSHA-256で実行ログを確定済み評価票の内容にひも付ける。各試行で、承認済み設問すべてのSARA・単純RAGの結果が1組ずつ必要。判定と回答の完全一致、引用集合の完全一致、Recall@10、nDCG@10を言語・シナリオ別に集計する。順位指標は期待出典がある設問が対象。除外対象の根拠が検索結果・モデル入力・最終引用に混ざった件数を別々に数え、権限拒否の設問ではいずれかに根拠があれば検出する。ログに記録された比較条件と各照会の計測値を検査する。実行側での設定の適用と、自由文への漏えいは別途検証する。試験では、正答でもモデル入力に旧版が混ざった場合に検出できることを確認した。

**简体中文。** 评分器通过 SHA-256 将成对运行日志绑定到已定稿评估包的确切内容。每轮每道已批准的题都必须各有一组 SARA 和简单 RAG 结果。按语言和场景统计判定与答案精确匹配、引用集合精确匹配、Recall@10 和 nDCG@10。排名指标只适用于有预期引用的题。分别统计明确排除的证据出现在检索结果、模型输入和最终引用中的次数。对权限拒绝题，任一字段含证据均会被标记。评分会检查日志声明的成对条件和实测字段。运行器实际应用的设置及自由文本泄漏需另行核验。受控测试确认，答案正确时也能发现模型输入使用旧版的问题。

The [real-model runner and reproducible diagnostic](g2-independent-model-diagnostic-2026-12-08.md) produce paired JSONL. / [実モデル比較ランナーと診断手順](g2-independent-model-diagnostic-2026-12-08.md)は対比較JSONLを出力する。 / [真实模型运行器及诊断步骤](g2-independent-model-diagnostic-2026-12-08.md)生成成对 JSONL。

<a id="approval-integrity"></a>

## Approval integrity / 承認内容の照合 / 批准内容校验

2026-12-12 · [Review packets / レビュー票 / 审核表](g2-independent-review-supplement-2026-12-09.md)

**English.** Before model access and again at scoring, the formal workflow recomputes each CSV review fingerprint from the case and referenced catalog entries, including excluded evidence. It requires approval, reviewer, date, rationale and positive integer work seconds. Keep the original CSVs for audit. The digest checks consistency with the stored review and cannot authenticate its author. The separate run digest binds the exact exported bytes.

**日本語。** 正式比較ではモデル接続前と採点時に、除外根拠を含む設問全体と参照先の出典情報からレビュー票と同じSHA-256を再計算する。承認・担当者・日付・理由・正整数の作業秒数が必要。ハッシュは保存した承認内容との一致を確認するもので、承認者本人の証明には元の提出票と監査記録が必要になる。実行ログ用のハッシュでは確定票全体のバイト列を照合する。

**简体中文。** 正式比较在连接模型前和评分时，使用包含排除证据的完整题目及所引用的来源目录项重新计算审核表的 SHA-256。必须有批准、审核人、日期、理由及正整数工作秒数。摘要用于核对已保存的批准内容，审核人身份仍需通过原始提交表和审计记录确认。另用运行日志摘要核对定稿评估包的完整字节。

| Verification / 検証 / 验证 | Result / 結果 / 结果 |
| --- | --- |
| Eligible human approvals / 有効な人手承認 / 有效人工批准 | en 0/108 · ja 8/108 · zh-CN 0/108 |
| Recorded reviews / 提出済みレビュー / 已提交审核 | 25 · 1,500 s |
| Actual freeze / 現行票の確定 / 现有评估包定稿 | Blocked / 承認不足 / 批准不足 |
| Changed question, answer, source or incomplete review / 設問・回答・出典の変更や不完全な承認 / 题目、答案、来源变更或审核不全 | Rejected in synthetic tests / 合成試験で拒否 / 合成测试拒绝 |
| Simulated development use of the Japanese collections page / 日本語版collectionsを開発使用した場合の模擬試験 / 模拟开发使用日语版 collections | 108 → 99 per language / 各言語 / 每种语言 |

**English.** CI checks the available candidate pool against archived diagnostics and registered development sources. Before using a new source, check for overlap with the independent packet. Reserve its translations as well. If a page is used in development, register it and replace any shortfall with independent material.

**日本語。** CIは保存済み診断と登録済み開発出典を使って、独立候補が足りるかを検査する。新しい資料は開発で使う前に重複を確認し、独立評価用のページは翻訳も含めて確保する。開発で使用した場合は出典を登録し、不足分を別の独立資料で補う。

**简体中文。** CI 根据已归档的诊断和已登记的开发来源检查独立候选题是否充足。新资料用于开发前先核对重叠，保留独立评估页面及其翻译。如已用于开发，登记该来源并从独立资料中补足缺口。

```sh
python3 scripts/g2-review.py check docs/g2-independent-review-candidates-2026-12-05.json \
  --supplement docs/g2-independent-review-supplement-2026-12-09.json \
  docs/g2-independent-review-ja-*.csv
python3 -m unittest discover -s scripts -p 'test_*g2*.py'
```

## Input contract / 入力仕様 / 输入约定

- Packet / パケット / 评估包: output from `g2-review.py freeze-heldout`.
- JSONL header / ヘッダー / 首行: `packet_sha256`, `trials`, and `conditions` with one object each for `sara` and `rag`.
- Matched conditions / 一致が必要な条件 / 须一致的条件: `corpus_sha256`, `model_digest` (64 lowercase hexadecimal characters), `encoder` (versioned ID), `retrieval_limit`, `max_input_tokens`, `max_output_tokens`, `temperature`, and `seeds` (one integer per trial). The corpus digest should bind the actual inputs and revision/access scenario data. / コーパスのハッシュには実入力と版・権限の設定を含める。 / 语料哈希应绑定实际输入与版本、权限数据。
- Each subsequent line / 各結果行 / 后续每行: `case_id`, 1-based `trial`, and objects `sara` and `rag`.
- Each arm / 各方式 / 每个对照组: `decision`, `answer` (or JSON null), `ranked`, `model_input`, `citations`, plus `reason` where the case expects one.
- Measured per arm and query / 方式・照会ごとの計測 / 每对照组每次查询的测量: `retrieval_ms`, `total_ms`, `model_called`, `input_tokens`, and `output_tokens`. When generation is skipped, use false, zero tokens and an empty `model_input`. / モデルを呼ばなければ false、トークン0、モデル入力は空配列。 / 未调用模型时为 false、零 token 和空模型输入。
- Each evidence entry / 根拠の各項目 / 每条证据: `key`, `url` including the section anchor where applicable, and `fixture_record`. Map these from the evidence actually observed in each stage. / 各段階で実際に観測した根拠から対応付ける。 / 从各阶段实际观测到的证据映射。
- Shared corpus / 共通コーパス / 共享语料: set `shared_corpus: true` in the header and include the observed `fixture_intent` in each reference. An identical locator in another policy group scores as a different reference. / 同じ出典箇所でも別運用グループの参照は別件として扱う。 / 同一位置若属于其他策略组，按不同引用评分。 [Run / 実測 / 实测](g2-independent-shared-2026-12-08.md)
- Context policy / モデル入力の絞り込み / 模型输入筛选: `context_policy` defaults to `all-ranked`. The shared-corpus option `leading-group` restricts inputs and citations to the policy group of the first ranked result. / 共通コーパスで先頭の運用グループに制限する。 / 共享语料中限制为首位策略组。 [Comparison / 比較 / 对照](g2-leading-group-context-2026-12-08.md)
- In shared-corpus mode, `matched-group` can select a group below rank one by task-description similarity. Both group policies verify that the model input and citations belong to the selected group in the recorded ranking. The scorer also counts wrong-group citations when rank one belongs to another group. / 共通コーパスの `matched-group` は作業説明の類似度で首位以外のケースも選ぶ。両グループ方式で入力と引用が実際の検索順位内の選択グループに属することを検証する。首位が別グループの場合の誤引用も数える。 / 共享语料的 `matched-group` 可按任务描述相似度选取首位以下的策略组。两种分组方式均校验模型输入与引用属于实际排名中的所选组，并统计首位属于其他组时的误引。 [Comparison / 比較 / 对照](g2-confusable-context-2026-12-08.md)
- `by_edition_phase` reports metrics before, on and after the single cutoff supported by the case's two edition validity intervals. It attributes failures to missing expected evidence in the ranking, missing evidence in model input, or a wrong answer or citation despite the expected input. / 両版の適用期間から一意に決まる切替日について、前・当日・後の成績を `by_edition_phase` に出力する。失敗を検索結果での根拠不足、モデル入力での根拠不足、根拠が入力された後の誤答・誤引用に分ける。 / `by_edition_phase` 统计由新旧版有效期唯一确定的切换日前、当天及之后的结果，并区分检索缺失、模型输入缺失及输入证据后答错或误引。
- `diagnostic_slices` groups cases by their declared diagnostic slice. Scores count unexpected citations, all abstentions, correct abstentions and abstentions on cases that expected an answer or denial. A series-selection hold requires no model call or citations. / `diagnostic_slices` は診断用の区分で集計する。期待外の引用、全保留、正しい保留、回答または拒否が必要だった照会での保留を数える。版系列を特定できない場合の保留にはモデル呼び出しと引用がないことを検証する。 / `diagnostic_slices` 按声明的诊断子集汇总。统计意外引用、全部保留、正确保留以及本应回答或拒绝访问的保留，无法确定版本系列的保留须无模型调用和引用。
- Overlap runs declare the same `edition_limit` for both arms. The scorer checks the selected-series evidence and counts a conflict hold only when the decision, citations and zero model calls all match. Agreement cases can accept one citation from an explicitly allowed set. / 重複版の比較では両方式の `edition_limit` を照合する。選択系列の根拠を検証し、判定と引用が一致しモデル呼び出しが0回のときに矛盾保留を数える。一致確認の質問は明示された候補から1つの引用を認められる。 / 重叠版本对照校验两组相同的 `edition_limit` 与所选系列证据，且仅在判定、引用及零模型调用均符合预期时计为正确冲突保留。一致场景可允许引用明确集合中的任一条。
- Procedure lookups use the same edition limit. The scorer verifies that the lookup ID comes from the explicit request or the selected ranked group, and that the exact lookup contains every cited reference and stays within the requested procedure. / 手順IDでの根拠取得にも同じ版の上限を適用する。照会IDが問い合わせの指定または選択された検索結果に由来し、すべての引用がその手順IDで実際に取得した根拠に含まれることを検証する。 / 流程查找沿用版本条数上限。评分器验证查找 ID 来自显式请求或选中的检索结果，且所有引用均属于该流程并实见于查找结果。
- Evidence path diagnostics use `--path-baseline` to compare identical conditions with the guard off and on. The scorer independently follows the ranked references and checks that missing paths are held without model input or citations. It reports precision across citations and exact citation sets per query. / 根拠経路の診断は `--path-baseline` で同条件の事前確認なし・ありを照合する。採点器が取得された参照を独立にたどり、欠落時の保留とモデル入力・引用が空であることを検証する。引用単位の適合率と照会単位の引用集合の一致を記録する。 / 证据路径诊断使用 `--path-baseline` 比较同条件下关闭和启用预检的结果。评分器独立追踪所检索的引用，验证断链时暂缓作答且模型输入和引用均为空，并报告引用精确率及逐题引用集合的完全匹配。 [Diagnostic / 診断 / 诊断](g2-evidence-path-2026-12-14.md)

```sh
python3 scripts/score-g2-independent.py approved-heldout.json paired-run.jsonl
PYTHONDONTWRITEBYTECODE=1 python3 scripts/test_score_g2_independent.py
```


## Development source inventory / 開発利用の出典照合 / 开发来源校验

**English.** `freeze-heldout` emits the independent approval schema and the development source inventory. The runner and scorer recheck the packet against that inventory and archived diagnostic logs, so a page exposed after approval cannot enter a formal comparison. New diagnostic manifests record the full fixture corpus, including sources that never rank. Older logs contribute references seen in any recorded retrieval stage. For local diagnostics outside the committed archives, supply each path as `--development-run` to the review and scoring commands and as an array of paths in `G2_EVAL_DEVELOPMENT_RUNS` for the runner. Source aliasing without a matching URL or content hash still requires review.

**日本語。** `freeze-heldout` は独立承認用スキーマと開発用出典一覧を保存する。比較ランナーと採点器は保存された一覧と診断ログを再照合するため、承認後に診断利用したページも正式比較から外れる。新規の診断ログには順位に現れなかった資料を含む全コーパスの出典を保存する。旧ログでは各段階に記録された出典を使う。保存先がリポジトリ外の診断は、レビュー・採点コマンドでは `--development-run`、比較ランナーではパスの配列を `G2_EVAL_DEVELOPMENT_RUNS` で指定する。URLや本文ハッシュが異なる同系統の資料は引き続き人手で確認する。

**简体中文。** `freeze-heldout` 写入独立批准版本的模式和开发来源清单。运行器与评分器会依据清单及已存档诊断重新核对，因此批准后被用于诊断的页面也无法纳入正式比较。新诊断的清单覆盖完整语料，包括未进入排名的来源。旧日志提供各个已记录阶段的引用。如果诊断日志位于仓库之外，请在审核和评分命令中通过 `--development-run` 指定，并为运行器在 `G2_EVAL_DEVELOPMENT_RUNS` 写入路径数组。URL 或正文哈希不同的同源资料仍需人工确认。

<a id="development-source-audit"></a>

### December 28 source audit / 12月28日の出典再照合 / 12 月 28 日来源复查

**English.** Registered 75 official page URLs recorded in six earlier duration and evidence-path diagnostics. The duration runner now declares development use and writes the complete source URL list in its JSONL manifest, so the independent-source check can exclude a page even if it never appeared in the ranked results. The scan rereads the archives and source inventory on every check and caches only URL normalization in memory. [Historical source inventory](../apps/api/tests/support/g2-historical-development-sources.json)

**日本語。** 過去6件の時間回答・根拠経路の診断で記録した公式ページ75件を開発出典一覧に登録した。時間回答の比較ランナーは、今後のJSONLに開発利用の区分と全出典URLを保存する。検索順位に現れなかった資料も独立評価から除外できる。照合のたびにアーカイブと一覧を読み直し、URLの正規化結果だけをメモリで再利用する。 [過去の開発出典一覧](../apps/api/tests/support/g2-historical-development-sources.json)

**简体中文。** 登记六次既往时长作答和证据路径诊断中记录的 75 个官方页面。时长对照运行器今后会在 JSONL 清单中标明开发用途并记录完整来源 URL，因此从未进入排名的资料也可从独立评估中排除。每次检查都重新读取归档和清单，仅在内存中复用 URL 规范化结果。 [既往开发来源清单](../apps/api/tests/support/g2-historical-development-sources.json)

| Verification / 検証 / 验证 | Result / 結果 / 结果 |
| --- | --- |
| Source scan median, four alternating runs per version / 出典照合の中央値、変更前後各4回を交互に実施 / 来源扫描中位数，新旧版本各交替运行四次 | 1.74 → 0.61 s · 2.31 → 1.06 s |
| Result equivalence for the same files / 同一ファイルでの集合一致 / 相同文件的集合一致 | 169 identities in each run / 各回169件一致 / 每次均为169项且一致 |
| Eligible candidates / 適格候補 / 合格候选 | en 108 · ja 108 · zh-CN 108 |
| Eligible human approvals / 有効な人手承認 / 有效人工批准 | en 0/100 · ja 19/100 · zh-CN 0/100 |
| G2 Python contracts / G2 Python契約 / G2 Python 约定 | 40 passed / 40件通過 / 40 项通过 |

The timing compares the old and new normalization on the same archive and manifest set on one local machine. / 同じアーカイブと出典一覧を使い、同じ開発機で正規化の変更前後を計測した。 / 在同一台本地开发机上，使用同一组归档和清单对照规范化修改前后的用时。

## Runtime results / 計測結果 / 运行指标

**English.** Results report retrieval and total p50/p95, the number of queries with model dispatch, and input/output tokens per 1,000 queries for each arm and group. The p95 uses nearest rank. Missing measurements, mismatched declared conditions, and retrieval or token budget overruns stop scoring. Token rates describe model usage. Monetary costs, indexing, and human operations require separate measurements.

**日本語。** 方式・集計群ごとに検索時間と全体時間のp50／p95、モデルを呼び出した照会数、1,000照会あたりの入出力トークンを出力する。p95は順位法で求める。計測抜け、宣言条件の不一致、検索件数・トークン予算の超過があれば採点を止める。トークン数はモデル利用量の指標であり、金額、索引費用、人手工数は別途測る。

**简体中文。** 按对照组和统计分组报告检索与总时延的 p50/p95、调用模型的查询数，以及每 1,000 次查询的输入和输出 token 数。p95 采用最近秩法。测量缺失、声明条件不一致或超出检索及 token 预算时停止评分。token 数用于衡量模型用量，金额、索引成本和人工工时需另行测量。
