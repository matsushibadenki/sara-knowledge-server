# G2 independent scoring / G2独立評価の採点 / G2 独立评估评分

2026-12-06

**English.** The scorer binds a paired run to the exact bytes of the frozen evaluation packet with SHA-256. Each trial must include exactly one result pair per approved case. It reports exact decision and answer, exact citation sets, Recall@10, and nDCG@10 by language and scenario. Ranking metrics apply to cases with expected citations. Explicitly excluded evidence is counted independently in the ranking, model input, and final citations. Denied cases flag any evidence in those fields. The scorer takes structured records from the runner and does not check free-text leakage or enforce identical inference settings. The run owner must record and verify those settings. The controlled tests include a correct answer that still used an obsolete revision in model input.

**日本語。** 採点器はSHA-256で実行ログを確定済み評価票の内容にひも付ける。各試行で、承認済み設問すべてのSARA・単純RAGの結果が1組ずつ必要。判定と回答の完全一致、引用集合の完全一致、Recall@10、nDCG@10を言語・シナリオ別に集計する。順位指標は期待出典がある設問が対象。除外対象の根拠が検索結果・モデル入力・最終引用に混ざった件数を別々に数え、権限拒否の設問ではいずれかに根拠があれば検出する。採点は実行側の構造化ログを対象とし、自由文からの漏えい検出や推論条件の同一性確認は別途必要。試験では、正答でもモデル入力に旧版が混ざった場合に検出できることを確認した。

**简体中文。** 评分器通过 SHA-256 将成对运行日志绑定到已定稿评估包的确切内容。每轮每道已批准的题都必须各有一组 SARA 和简单 RAG 结果。按语言和场景统计判定与答案精确匹配、引用集合精确匹配、Recall@10 和 nDCG@10。排名指标只适用于有预期引用的题。分别统计明确排除的证据出现在检索结果、模型输入和最终引用中的次数。对权限拒绝题，任一字段含证据均会被标记。评分使用运行器的结构化日志，仍需另行检查自由文本泄漏、记录并核对推理条件。受控测试确认，答案正确时也能发现模型输入使用旧版的问题。

## Input contract / 入力仕様 / 输入约定

- Packet / パケット / 评估包: output from `g2-review.py freeze-heldout`.
- JSONL header / ヘッダー / 首行: `{"packet_sha256":"…","trials":2}`.
- Each subsequent line / 各結果行 / 后续每行: `case_id`, 1-based `trial`, and objects `sara` and `rag`.
- Each arm / 各方式 / 每个对照组: `decision`, `answer` (or JSON null), `ranked`, `model_input`, `citations`, plus `reason` where the case expects one.
- Each evidence entry / 根拠の各項目 / 每条证据: `key`, `url` including the section anchor where applicable, and `fixture_record`. Map these from the evidence actually observed in each stage. / 各段階で実際に観測した根拠から対応付ける。 / 从各阶段实际观测到的证据映射。

```sh
python3 scripts/score-g2-independent.py approved-heldout.json paired-run.jsonl
PYTHONDONTWRITEBYTECODE=1 python3 scripts/test_score_g2_independent.py
```
