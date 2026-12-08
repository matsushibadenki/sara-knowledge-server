# G2 leading-group context / G2の運用ケース単位の根拠絞り込み / G2 按首位策略组筛选上下文

2026-12-08 · [Full-context baseline / 全件入力の対照 / 全量上下文对照](g2-independent-shared-2026-12-08.md) · [New paired observations / 新しい比較ログ / 新成对观测](g2-independent-leading-group-2026-12-08.jsonl.gz)

| Metric / 指標 / 指标 | SARA all / 全件 | SARA leading / 先頭群 | RAG all / 全件 | RAG leading / 先頭群 |
| --- | ---: | ---: | ---: | ---: |
| Exact answers / 正答 / 正确回答 | 45/66 | 64/66 | 42/66 | 60/66 |
| Historical answers / 時点質問の正答 / 时点题正答 | 8/18 | 18/18 | 6/18 | 16/18 |
| Exact citations / 引用一致 / 引用准确 | 45/66 | 64/66 | 42/66 | 60/66 |
| Other-group model input / モデル入力に別の運用ケース / 模型输入有其他策略组 | 52/66 | 4/66 | 54/66 | 10/66 |
| Other-group citations / 別の運用ケースを引用 / 引用其他策略组 | 6/66 | 2/66 | 6/66 | 4/66 |
| Input tokens per 1,000 queries / 1,000照会あたり入力 / 每千次查询输入 token | 286,515 | 99,303 | 356,758 | 103,576 |
| End-to-end p95 / 全体p95 / 总时延p95 | 2007 ms | 410 ms | 2159 ms | 411 ms |

**English.** The opt-in `leading-group` policy sends only the evidence from the same policy group as the first ranked record to the model. It uses the same evidence set for the conflict guard and citation validation. The initial ranking, authorization and temporal checks are preserved. The scorer verifies that model inputs and citations stay within the observed leading group and reports other-group evidence separately at each stage. The selection uses the observed rank and fixture group, without the expected answer or case ID as a filter.

**日本語。** オプションの `leading-group` は、検索1位のRecordと同じ運用ケースに属する根拠だけをモデルに渡す。矛盾判定・引用検証にも同じ集合を使い、検索順位・権限・適用日の判定は維持する。採点器はモデル入力と引用が観測した先頭グループの範囲内に収まることを検査し、別ケースの根拠を段階別に集計する。絞り込みは実際の順位と試験用グループに基づき、正解や設問IDによる候補の絞り込みは行わない。

**简体中文。** 可选策略 `leading-group` 只将排名首条记录所属策略组的证据交给模型，冲突判定和引文核对使用同一集合。保留初始排序、权限及生效日检查。评分器验证模型输入和引文均属于观测到的首位组，并按阶段统计其他组的证据。筛选依据实际排名和试验组，未使用金标答案或题目 ID 筛选候选。

**English.** Both policies used the same 33 diagnostic questions, 16 Records, two trials, local model and budgets. All 66 rankings were identical between policies in each arm. Old, withdrawn, out-of-period, and unauthorized evidence appeared zero times in ranking, model input and served citations. A wrong leading group can still lead to a wrong citation. The lower p95 values are from separate local executions, with additional host and runtime variation. The experiment uses fixture policy groups and an unapproved narrow diagnostic corpus. The leading-group option remains opt-in for independent validation with broader traffic.

**日本語。** 診断33問、16 Record、2試行、同じローカルモデル・予算で比較した。検索順位は、両方式とも全66組で対照と一致。訂正前・撤回済み・適用期間外・権限外の根拠は、検索結果・モデル入力・最終引用のいずれにも0件だった。1位が別のケースなら誤引用は残る。p95は別々のローカル実行で測定しており、ホスト負荷や実行環境の影響を受ける。試験用の運用グループと未承認の小規模診断セットを使ったため、より広い独立評価に向けてオプションとして残す。

**简体中文。** 两种策略使用同样的 33 道诊断题、16 条 Record、两轮、同一本地模型和预算。每种检索方式的 66 次排名均与对照一致。检索结果、模型输入及最终引文中均无旧版、已撤回、时点无效或未授权证据。首位策略组错误时，仍可能误引。p95 来自分别执行的本地试验，受主机负载及运行波动影响。试验使用模拟策略组及未获批准的小型诊断集，保留为可选策略以进行更广泛的独立验证。

Use the [shared-corpus protocol](g2-independent-shared-2026-12-08.md#reproduction--再現手順--复现步骤) and set `G2_EVAL_CONTEXT_POLICY=leading-group` with a new output path. / 横断検索の再現手順に `G2_EVAL_CONTEXT_POLICY=leading-group` と別の出力先を追加する。 / 按跨文档试验步骤添加 `G2_EVAL_CONTEXT_POLICY=leading-group` 并选择新输出路径。
