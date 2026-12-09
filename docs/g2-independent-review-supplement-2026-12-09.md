# G2 independent review supplement / G2独立評価の補充候補 / G2 独立评估补充候选

2026-12-09 · [Supplemental packet / 補充パケット / 补充评估包](g2-independent-review-supplement-2026-12-09.json) · [Original review and source audit / 元のレビュー票と出典照合 / 原审核与来源校验](g2-independent-review-2026-12-05.md)

| Metric / 指標 / 指标 | English | 日本語 | 简体中文 |
| --- | ---: | ---: | ---: |
| New review candidates / 追加候補 / 新增候选 | 72 | 72 | 72 |
| Total eligible after merging / 統合後の独立候補 / 合并后的独立候选 | 108 | 108 | 108 |
| Eligible human approvals recorded / 独立評価に算入できる人手承認 / 可计入独立评估的人工批准 | 0 | 8 | 0 |
| Eligible reviews pending / 独立候補の未レビュー / 合格候选待审 | 108 | 100 | 108 |
| Approvals still needed for the 100-question threshold / 100件までに必要な承認 / 距每语种 100 条的批准差额 | 100 | 92 | 100 |

## Corpus and verification / 出典と検証 / 语料与验证

**English.** Added 72 distinct intents described in three languages, using eight Python 3.12.16 official reference pages. Each page contributes nine tasks covering a correction, a withdrawal, a conflict, an effective date, an access denial and four normal lookups. The supplementary packet stores the page SHA-256, section anchor, task paraphrase and expected or excluded citation for every case. API behavior comes from the reference text. Operational approval, correction, withdrawal and access scenarios use simulated records. The corpus still covers one product family.

**日本語。** Python 3.12.16公式リファレンス8ページから72種類の設問を追加し、それぞれ英語・日本語・簡体字中国語で記述した。各ページから訂正・撤回・矛盾・適用時点・権限拒否を1問ずつ、通常検索を4問作った。ページのSHA-256、参照箇所のアンカー、作業内容の要約、期待する出典または除外対象を記録した。APIの動作は公式リファレンスに基づき、承認・訂正・撤回・権限の状態は仮想運用を表す。製品系列は引き続きPythonに限られる。

**简体中文。** 使用 Python 3.12.16 官方参考手册中的八个页面新增 72 种评估意图，每种均提供英语、日语和简体中文题面。每页九题，包含更正、撤回、冲突、生效时点、权限拒绝各一题，以及四道普通检索题。补充包保留页面 SHA-256、段落锚点、任务释义和预期或排除的引用。API 行为取自官方参考，批准、更正、撤回及权限状态为模拟运维记录。语料仍限于 Python 一个产品系列。

[collections](https://docs.python.org/3.12/library/collections.html) · [datetime](https://docs.python.org/3.12/library/datetime.html) · [decimal](https://docs.python.org/3.12/library/decimal.html) · [hashlib](https://docs.python.org/3.12/library/hashlib.html) · [ipaddress](https://docs.python.org/3.12/library/ipaddress.html) · [queue](https://docs.python.org/3.12/library/queue.html) · [sqlite3](https://docs.python.org/3.12/library/sqlite3.html) · [statistics](https://docs.python.org/3.12/library/statistics.html)

**English.** Verification checked all 72 section anchors against the captured HTML and found no source overlap between the new pages and the original packet or archived diagnostics. After merging, normalized questions and intent IDs had no duplicates. The 108 eligible cases per language include 12 for each lifecycle scenario and 48 normal lookups. The original review rows still validate and retain all 25 approvals and 1,500 seconds of review time. Eight approvals are eligible for the independent set. New questions start unreviewed. The formal gate still requires human approvals and comparative measurement.

**日本語。** 取得したHTMLで72箇所すべてのアンカーを確認し、追加8ページと元パケット・保存済み診断に出典の重複がないことを確認した。統合後の正規化済み設問文と評価意図IDも重複0件だった。各言語108問の内訳はライフサイクル5分類が各12問、通常検索が48問。元の提出票はそのまま照合でき、承認25件・作業時間1,500秒を保持する。このうち8件を独立評価に算入する。追加分は未レビューで、G2の正式判定には人手承認と比較実測が残る。

**简体中文。** 已在保存的 HTML 中验证全部 72 个锚点，新增八页与原始评估包及归档诊断无来源重叠。合并后归一化题面与评估意图标识均无重复。每语种 108 道合格题包含五类生命周期场景各 12 题及 48 道普通检索题。原有提交仍可验证，保留 25 条批准与 1,500 秒审核时间，其中 8 条可计入独立评估。新增题尚待人工审核。G2 正式判定仍需完成批准及对照实测。

## Resume review / レビュー再開 / 恢复审核

Use `--supplement` with the original packet when checking, queuing or freezing. Include all received submissions to filter completed rows. / 集計、レビュー票の出力、確定時は元の候補票と `--supplement` を併用する。受領済みの提出票をすべて渡すと判定済みの行が外れる。 / 检查、生成审核表及定稿时，在原候选包上使用 `--supplement`，并传入全部已收到的提交，以排除已审核行。

```sh
base=docs/g2-independent-review-candidates-2026-12-05.json
supplement=docs/g2-independent-review-supplement-2026-12-09.json
python3 scripts/g2-review.py heldout-pending "$base" --supplement "$supplement" \
  --eligible-only --language ja docs/g2-independent-review-ja-correction.csv \
  docs/g2-independent-review-ja-withdrawal.csv docs/g2-independent-review-ja-conflict.csv > ja-pending.csv
```

To regenerate the supplemental packet, provide the eight captured HTML files named by module. The builder checks their section anchors and uses the captured content hashes. / 補充パケットの再生成にはモジュール名で保存した8ページのHTMLを使う。生成時にアンカーを確認し、取得した内容のハッシュを記録する。 / 重新生成补充包时，使用以模块名保存的八个 HTML 文件，生成器会核验锚点并保存实际内容哈希。

```sh
python3 scripts/build-g2-independent-review-packet.py "$capture_directory" \
  --facts scripts/g2-independent-supplement-facts.txt --against "$base" > supplement.json
```
