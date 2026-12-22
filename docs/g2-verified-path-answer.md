# Exact answers from verified evidence paths / 検証済み経路からの厳密値回答 / 从已验证证据路径直接回答

**English.** Vals AI’s hand-built language model uses explicit procedures for narrowly specified tasks and reports failures when some requests are rephrased. We adopted the idea of using an inspectable rule for a defined task. In SARA’s ordered-path diagnostic, the requested identifier is already a structured field in the terminal Record and appears verbatim in the model prompt. The experimental resolver accepts an explicit two-edge path, requires a unique eligible match at each step, checks the start and terminal identifiers against the retrieved Records, and returns the terminal value with the two references in traversal order. Missing, ambiguous, and inconsistent paths produce no value or citation.

**日本語。** Vals AIの手設計言語モデルは、対象が限定された処理を明示的な手順で解き、設問の言い換えで一部が失敗したことも報告している。SARAでは処理の範囲を定め、判定を検査できる規則で実行する着想を採用した。既存の経路順診断では、求める識別子が終点Recordの構造化フィールドに存在し、そのままモデル入力に含まれる。試作では呼び出し側が二段の経路を明示し、各段で適格な根拠が一意に見つかることと、始点・終点の識別子が取得済みRecordと一致することを確認する。通過した場合は終点の値と二つの出典を経路順で返す。欠落・曖昧・不整合の場合は値も引用も返さない。

**简体中文。** Vals AI 的手工构建语言模型用显式步骤处理范围明确的任务，并报告了部分问题改写后的失败。SARA 借鉴了为明确任务使用可检查规则的思路。现有顺序路径诊断所求的标识符已存于终点 Record 的结构化字段中，也原样出现在模型提示里。原型要求调用方指定两步路径，确认每一步恰有一条合格证据，并校验起点和终点标识符与检索到的 Record 一致。通过后按路径顺序返回终点值及两项出处。路径缺失、歧义或不一致时均不输出值和引用。

[Vals AI, A Language Model Built by Hand](https://www.vals.ai/research/hand-built-language-model) · [Archived model comparison / 既存の実モデル比較 / 已归档模型对照](g2-ordered-path-2026-12-15.md)

## Replay / 再生比較 / 回放对比

**English.** The offline replay uses the original three-language 30 questions, two trials and archived rankings. The existing G2 scorer validates the real-model archive. The replay verifies the packet digest and reconstructs structured fields only for retrieved fixture records. It uses reference identities, including the page URLs pinned to Python 3.13 and anchors, and reads expected answers and citation lists for scoring. Both arms retain their original retrieval results. The replay denies requests lacking Source read permission and holds if retrieved evidence is ineligible.

**日本語。** 三言語30問・各2試行の元の検索順位を再生した。既存のG2採点器で実モデルログを検証し、再生器は設問ファイルのダイジェストを照合したうえで、取得済みの試験Recordだけの構造化フィールドを復元する。照合にはPython 3.13の版・アンカー付きURLを含む出典識別情報を使い、期待値・期待引用は採点に使う。両方式とも元の検索結果を使用した。Sourceの読取権限がない要求は拒否し、取得結果に適格でない根拠がある場合は保留する。

**简体中文。** 离线回放沿用原三语 30 题、每题两轮以及归档检索排名。既有 G2 评分器验证真实模型日志，回放程序校验题包摘要，只恢复实际检索到的测试 Record 的结构化字段。出处标识包含固定到 Python 3.13 的页面地址及锚点，预期答案和引用用于评分。两组均保留原始检索结果。回放拒绝缺少 Source 读取权限的请求，检索到不合格证据时暂缓作答。

| Per arm, SARA and simple RAG / SARA・単純RAGそれぞれ / SARA 与简单 RAG 各组 | Archived model / 実モデルの記録 / 归档模型 | Direct replay / 直接返却の再生 / 直接返回回放 |
| --- | ---: | ---: |
| Correct answer and both citations / 正答・両引用 / 正确答案及双引用 | 24/24 | 24/24 |
| Correct answer or decision / 正答または正しい判定 / 正确答案或判定 | 60/60 | 60/60 |
| Missing paths held without generation / 欠落時の無生成保留 / 断链零调用暂缓 | 24/24 | 24/24 |
| Unauthorized requests denied without generation / 権限外の無生成拒否 / 越权请求零调用拒绝 | 12/12 | 12/12 |
| Observations with stale, withdrawn, or unauthorized references / 失効・撤回・権限外が混入した試行 / 混入失效、撤回或越权证据的观测 | 0 | 0 |
| Model calls / モデル呼び出し / 模型调用 | 24 | 0 |
| Generation input / output tokens · 生成の入力／出力トークン · 生成输入／输出 token | 2,776 / 240 | 0 / 0 |

**English.** The result covers two operation families in three languages. The recorded model calls were compared with a replay that executed no model calls. End-to-end latency, live permission and revision changes, path discovery, and free-form answers require separate measurement. Before considering an API, the research should test unseen procedure families with explicit terminal-field requests and verify the Record pins again when serving a response after a concurrent correction or permission change. The diagnostic provides no additional human approvals for G2.

**日本語。** 対象は二系列の操作を三言語で表現した診断である。比較した回数は実モデルの保存記録と、モデルを呼ばない再生器の実行結果。全体の遅延、稼働中の権限・版の変更、経路発見、自由記述回答は別の測定を要する。APIを検討する前に、終点フィールドを明示した未使用の手順群で検証し、訂正や権限変更と応答が並行した場合に返却時点の参照版と権限を再確認する。G2の人手承認件数には加えない。

**简体中文。** 本次覆盖三语的两个操作系列。模型调用次数来自原运行日志，直接返回一侧来自零调用回放。端到端延迟、在线权限和版本变化、路径发现及开放式回答需要分别测量。在考虑加入 API 前，应使用明确指定终点字段的新流程测试，并验证更正或权限变更与响应并发时，返回的固定版本引用和权限仍然有效。本诊断不计入 G2 人工审批。

## Reproduce / 再現 / 复现

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-evidence-path-diagnostic.py "$run_dir/packet.json"
python3 scripts/score-g2-independent.py --diagnostic \
  "$run_dir/packet.json" docs/g2-ordered-path-2026-12-15.jsonl.gz
bun experiments/replay-verified-path-answer.js \
  "$run_dir/packet.json" docs/g2-ordered-path-2026-12-15.jsonl.gz
bun test experiments/verified-path-answer.test.js
```
