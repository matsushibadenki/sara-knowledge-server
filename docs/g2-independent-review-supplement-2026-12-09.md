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
python3 scripts/g2-review.py heldout-pending "$base" --supplement "$supplement" --review-dir docs/g2-independent-review-submissions \
  --eligible-only --language ja docs/g2-independent-review-ja-correction.csv \
  docs/g2-independent-review-ja-withdrawal.csv docs/g2-independent-review-ja-conflict.csv > ja-pending.csv
```

To regenerate the supplemental packet, provide the eight captured HTML files named by module. The builder checks their section anchors and uses the captured content hashes. / 補充パケットの再生成にはモジュール名で保存した8ページのHTMLを使う。生成時にアンカーを確認し、取得した内容のハッシュを記録する。 / 重新生成补充包时，使用以模块名保存的八个 HTML 文件，生成器会核验锚点并保存实际内容哈希。

```sh
python3 scripts/build-g2-independent-review-packet.py "$capture_directory" \
  --facts scripts/g2-independent-supplement-facts.txt --against "$base" > supplement.json
```

## Resubmit a returned question / 差し戻した設問の再提出 / 退回题目重新提交

**English.** Keep the original candidate and its completed `revise` review CSV. Copy the full case into a supplemental packet with schema `sara.g2-manual-review-candidates/1`. Give the new case a unique ID, edit the question or its supporting details, and add the `revises` object below using the ID and fingerprint from the submitted review row. Use `"sources": {}` in the revision packet when reusing sources from the original and preceding packets. The revision keeps the language, split, intent, scenario and source inventory. Each returned case has one successor.

**日本語。** 元の候補と `revise` を記録した提出済みCSVを残す。修正対象の設問全体を `sara.g2-manual-review-candidates/1` 形式の補充パケットにコピーし、新しいIDを付けて設問や根拠の記載を修正する。提出済みの行から元IDと指紋を取り、下記の `revises` に入れる。既存パケットの出典を使うときは修正版パケットに `"sources": {}` を指定する。修正版は言語、split、評価意図、シナリオ、出典一覧を引き継ぐ。差し戻し1件につき後継は1件。

**简体中文。** 保留原候选及记录了 `revise` 的已提交 CSV。将完整题目复制到使用 `sara.g2-manual-review-candidates/1` 格式的补充包，分配新 ID 并修正题面或证据描述。从已提交的审核行取原 ID 和指纹，填入下方的 `revises`。若沿用已有来源，可在修订包中设置 `"sources": {}`。修订保留语言、分组、评估意图、场景及来源清单。每次退回只能关联一个后续版本。

```json
{
  "revises": {
    "id": "ORIGINAL_CASE_ID",
    "fingerprint": "FINGERPRINT_FROM_SUBMITTED_REVIEW"
  }
}
```

```sh
python3 scripts/g2-review.py heldout-pending "$base" --supplement "$supplement" --review-dir docs/g2-independent-review-submissions \
  --supplement revisions.json --eligible-only returned.csv > pending.csv
```

**English.** Include all submissions, including those for earlier revisions, when checking, resuming or freezing. Pass revision packets after their predecessors. `check` reports the original and new IDs under `heldout_readiness.replaced_case_ids` and includes the time spent on both rounds. Only the approved current version can count toward the formal gate. A synthetic 300-case test confirmed that a returned case blocks freezing until its revision is independently approved, and that the original review time stays in the audit.

**日本語。** 集計・再開・確定には前の版を含む受領済みの提出票をすべて渡す。修正版パケットは元のパケットより後に指定する。`check` は `heldout_readiness.replaced_case_ids` に元IDと新IDを出力し、両方のレビュー時間を集計する。正式評価に算入できるのは承認された現行版。合成300問の試験で、差し戻し後は修正版の個別承認まで確定できず、元の作業時間が監査記録に残ることを確認した。

**简体中文。** 汇总、续审和定稿时须传入所有已收到的审核表，包括之前版本。修订包应在其前序包之后传入。`check` 在 `heldout_readiness.replaced_case_ids` 中输出原 ID 与新 ID，并汇总两轮审核工时。只有获批的当前版本可计入正式评估。300 道合成题的测试确认，退回后须单独批准修订版才能定稿，原审核工时仍保留在审计记录中。

## Batches by missing scenario / 未承認シナリオを優先するレビュー票 / 优先补齐未批准场景

**English.** Add `--prioritize-missing` to an eligible pending queue to put one candidate from each language and lifecycle scenario with no eligible approval first. `--limit` caps the number of rows. The current Japanese packet yields conflict, effective-date and access cases before regular lookups. Eligibility filters still exclude source overlap and completed decisions. The original queue regenerates byte for byte.

**日本語。** `heldout-pending --eligible-only` に `--prioritize-missing` を加えると、独立評価に算入できる承認がまだない言語・ライフサイクル分類から、各1問を先に提示する。`--limit` で件数を制限できる。現行の日本語票では矛盾・時点・権限が通常検索より先に並ぶ。出典重複や判定済みの行は従来どおり除外し、元のレビュー票は同じ内容で再生成できる。

**简体中文。** 在合格待审队列上添加 `--prioritize-missing`，将每种语言和生命周期场景中尚无合格批准的首道候选题提前。`--limit` 可限制行数。当前日语队列会先安排冲突、生效时间及权限题，再安排普通查询。来源重叠和已审核的行仍会被排除，原审核表可以逐字节重现。

```sh
python3 scripts/g2-review.py heldout-pending "$base" --supplement "$supplement" --review-dir docs/g2-independent-review-submissions \
  --eligible-only --language ja --prioritize-missing --limit 5 \
  docs/g2-independent-review-ja-correction.csv docs/g2-independent-review-ja-withdrawal.csv \
  docs/g2-independent-review-ja-conflict.csv > ja-next.csv
```

## G3 development sources / G3開発で使った出典 / G3 开发使用的来源

**English.** Independent review, freeze and scoring include source manifests from G3 development tests. The nine MDN pages used for unscoped search are now excluded even when a candidate links to another section of the same page. The current Python packet retains 108 eligible cases per language and 8 eligible human approvals in Japanese.

**日本語。** 独立評価のレビュー割り当て・確定・採点では、G3の開発試験に使った出典一覧も照合する。範囲指定なし検索で使ったMDNの9ページは、同じページの別の節を参照する場合も対象外になる。現行のPython候補は各言語108問、日本語の有効な人手承認は8件。

**简体中文。** 独立评估的分配审核、定稿与评分会核对 G3 开发测试使用的来源清单。无范围检索测试使用的九个 MDN 页面现已排除，链接到同页其他章节也会被识别。现有 Python 候选仍为每语种 108 道，已记录的日语合格人工批准为 8 道。

The four Kubernetes topics in three language editions add 12 development pages to the same check. The current review counts remain unchanged. / Kubernetesの4項目・3言語版の計12ページも同じ照合に追加した。現行票の候補数と承認数は同じ。 / Kubernetes 四个主题的三语版本共 12 页也纳入同一校验，当前候选及人工批准数保持一致。 [Source inventory / 出典一覧 / 来源清单](../apps/api/tests/support/g3-kubernetes-development-sources.json)

The ConfigMap and Horizontal Pod Autoscaling language editions add six more pages. Review and freeze tests reject their alternate section URLs. The eligible counts remain 108 per language and the Japanese approval count remains eight. / ConfigMapと水平Pod自動スケーリングの三言語版6ページも追加した。レビューと確定の試験では別の節を指すURLも除外した。各言語108候補、日本語の有効な人手承認8件は同じ。 / ConfigMap 和 Pod 水平自动扩缩的三语版本共新增六页。审核与定稿测试确认同页不同章节也会被排除。各语种仍有 108 道合格候选，日语人工批准仍为 8 道。

**English.** The independent G3 search check adds nine Pro Git pages to the development inventory. The source check now treats literal Unicode and equivalent UTF-8 URL escapes as the same page. It preserves distinctions in version parameters and encoded path separators. Review and freeze tests cover alternate spellings of Japanese and Simplified Chinese URLs. Running the existing review ledger still yields 108 eligible cases per language, with 8 approved in Japanese and 0 in English and Simplified Chinese. [G3 source inventory](../apps/api/tests/support/g3-git-development-sources.json)

**日本語。** G3の別コーパスで使ったPro Gitの9ページを開発出典に追加した。生のUnicodeと同じ内容をUTF-8でパーセントエンコードしたURLは同一ページとして照合する。版を表すクエリパラメーターと、エンコードされたパス区切りは区別する。日本語・簡体字中国語のURL表記違いをレビューと確定の試験で確認した。既存のレビュー票を再集計した結果は、各言語108候補、有効な承認は日本語8件、英語・簡体字中国語0件。 [G3の出典一覧](../apps/api/tests/support/g3-git-development-sources.json)

**简体中文。** 将 G3 跨语料检索使用的九个 Pro Git 页面加入开发来源清单。原始 Unicode 和等价的 UTF-8 URL 百分号转义会被识别为同一页面，同时保留版本查询参数和转义路径分隔符的区别。审核及定稿测试覆盖日语和简体中文 URL 的不同写法。重新汇总原有审核表后，各语种仍有 108 道合格候选，日语批准 8 道，英语和简体中文均为 0 道。 [G3 来源清单](../apps/api/tests/support/g3-git-development-sources.json)

**English.** Nine previously unused MDN pages now enter the G3 development inventory through the browser API test. All nine were found by the independent-review source check. The existing G2 ledger still has 324 eligible candidates and eight eligible approvals in Japanese. [Browser API source inventory](../apps/api/tests/support/g3-browser-api-development-sources.json)

**日本語。** ブラウザーAPI試験で使ったMDNの新規9ページをG3の開発出典に追加した。独立評価の出典照合に9ページすべてが含まれることを確認した。G2の既存レビュー票は独立候補324問、有効な人手承認は日本語8件。 [ブラウザーAPIの出典一覧](../apps/api/tests/support/g3-browser-api-development-sources.json)

**简体中文。** 将浏览器 API 测试首次使用的九个 MDN 页面纳入 G3 开发来源。独立评估来源检查已识别全部九页。G2 原审核记录仍有 324 道合格候选和八道日语有效批准。 [浏览器 API 来源清单](../apps/api/tests/support/g3-browser-api-development-sources.json)

**English.** The multi-chunk search comparison adds nine observer API pages to the G3 development inventory. Review and freeze tests cover that inventory. The independent packet still has 108 eligible cases in each language and eight eligible Japanese approvals. [Observer API source inventory](../apps/api/tests/support/g3-observers-development-sources.json)

**日本語。** 複数チャンクの検索比較で使ったオブザーバーAPIの9ページをG3の開発出典に追加した。レビューと確定の出典照合を試験した。独立候補は各言語108問、有効な人手承認は日本語8件。 [オブザーバーAPIの出典一覧](../apps/api/tests/support/g3-observers-development-sources.json)

**简体中文。** 将多分块检索对照中使用的九个观察器 API 页面纳入 G3 开发来源清单。审核及定稿测试覆盖这些来源。每语种仍有 108 道合格候选，日语有八道有效人工批准。 [观察器 API 来源清单](../apps/api/tests/support/g3-observers-development-sources.json)

## Translated source lineage / 翻訳版の出典追跡 / 翻译版本的来源校验

2026-12-11 · [Universal Brain Model source split at `8bb91c7`](https://github.com/facebookresearch/universal-brain/blob/8bb91c7dfe6336eb3839436aee4568d4b9bad0ed/universal_brain/neuralbench_holdout.py)

**English.** Universal Brain Model traces held-out participants and stimuli across related studies when device or study IDs differ. SARA applies that split principle to the official Python library reference. A development source now excludes its English, Japanese and Simplified Chinese editions for the same documentation version and page. The rule runs during candidate building, review eligibility and frozen-packet validation for both the model runner and scorer. The packet retains the observed source URLs and SHA-256 checks. Other versions, hosts and query-qualified editions retain their separate identities. [English reference](https://docs.python.org/3.12/library/collections.html) · [Japanese reference](https://docs.python.org/ja/3.12/library/collections.html) · [Simplified Chinese reference](https://docs.python.org/zh-cn/3.12/library/collections.html)

**日本語。** Universal Brain Modelは、異なる装置や研究でIDが変わっても、評価対象の参加者や刺激を関連研究まで追跡して、事前学習との重複を防いでいる。SARAではこの分離方法をPython公式ライブラリリファレンスの出典照合に適用した。開発で使ったページは、同じ版・同じページの英語・日本語・簡体字中国語版も独立評価から除外する。候補作成、レビュー時の適格判定、モデルランナーと採点器が使う確定済み評価票の検証に適用する。評価票には実際に確認したURLとSHA-256を保持する。別の版・ホストやクエリで区別した版は別の出典として扱う。 [英語版](https://docs.python.org/3.12/library/collections.html) · [日本語版](https://docs.python.org/ja/3.12/library/collections.html) · [簡体字中国語版](https://docs.python.org/zh-cn/3.12/library/collections.html)

**简体中文。** Universal Brain Model 在设备或研究标识不同的情况下，仍跨相关研究追踪留出评估的参与者和刺激。SARA 将这一分离原则应用于 Python 官方库参考手册。开发使用的页面会排除同一文档版本、同一页面的英语、日语和简体中文版本。规则用于生成候选、判定审核资格，以及验证模型运行器和评分器使用的定稿评估包。保留实际观察到的来源 URL 与 SHA-256。不同文档版本、主机及带查询参数区分的版本仍作为单独来源。 [英语参考](https://docs.python.org/3.12/library/collections.html) · [日语参考](https://docs.python.org/ja/3.12/library/collections.html) · [简体中文参考](https://docs.python.org/zh-cn/3.12/library/collections.html)

| Audit / 照合 / 校验 | Eligible candidates / 有効候補 / 合格候选 | Newly excluded / 新たに除外 / 新增排除 |
| --- | ---: | ---: |
| Simulated development use of Japanese `collections`, before / 日本語版の開発利用を模擬・変更前 / 模拟开发使用日语版，修改前 | 324 | 0 |
| Same simulated use, after / 同じ模擬条件・変更後 / 同一模拟条件，修改后 | 297 | 27 |
| Actual review ledger, after / 実際のレビュー票・変更後 / 实际审核记录，修改后 | 324 | 0 |

**English.** The simulated diagnostic exposes only the Japanese URL. The new rule excludes all nine questions per language backed by the English `collections` page in the candidate packet. The actual ledger still has 324 eligible candidates and eight eligible Japanese approvals. The prior 25 approvals remain recorded. All 30 G2 review and scoring tests passed.

**日本語。** 模擬診断は日本語版URLだけを使用した。新しい判定は、候補票で英語版の `collections` を根拠とする各言語9問を除外した。実際のレビュー票では有効候補324問、日本語の有効な承認8問で、累計25問の承認記録も保持している。G2のレビュー・採点試験30件が通過した。

**简体中文。** 模拟诊断仅使用日语 URL。新规则排除候选包内以英语版 `collections` 为来源的每语种九题。实际审核记录仍有 324 道合格候选和八道有效日语批准，累计 25 条批准记录也保留。G2 审核和评分的 30 项测试全部通过。

## Review cards / レビューカード / 审核卡片

**English.** Add `--format markdown` to the same eligible queue to read the question, expected decision, evidence to show and exclude, and the relevant date or role together. Every card carries the exact case ID and SHA-256 from the CSV. Use the CSV to submit the judgment, reason and active time. The export verified the same ordered selection and fingerprints in both formats and generated the next five review cards for each of the three languages. The current independent set has 324 eligible candidates and eight eligible human approvals in Japanese.

**日本語。** 独立評価のレビュー待ち一覧に `--format markdown` を指定すると、設問、期待する判定、示す根拠と除外する根拠、適用日や権限を1問ずつ確認できる。カードにはCSVと同じ設問IDとSHA-256を表示する。判定・理由・実作業時間はCSVへ記入する。両形式の並びと指紋の一致を試験し、英語・日本語・簡体字中国語で次の各5問を出力した。独立候補は324問、有効な人手承認は日本語8問。

**简体中文。** 在独立评估的待审队列中指定 `--format markdown`，即可逐题查看问题、预期判定、应展示和排除的证据，以及相关日期或权限。卡片与 CSV 使用相同的题目编号和 SHA-256。审核决定、理由和实际用时填写在 CSV 中。测试验证了两种格式的题目顺序和指纹一致，并分别导出了英语、日语和简体中文接下来的五道题。当前独立候选共 324 道，日语有八道有效人工批准。

```sh
base=docs/g2-independent-review-candidates-2026-12-05.json
supplement=docs/g2-independent-review-supplement-2026-12-09.json
python3 scripts/g2-review.py heldout-pending "$base" --supplement "$supplement" --review-dir docs/g2-independent-review-submissions \
  --eligible-only --language ja --prioritize-missing --limit 5 --format markdown \
  docs/g2-independent-review-ja-correction.csv docs/g2-independent-review-ja-withdrawal.csv \
  docs/g2-independent-review-ja-conflict.csv > ja-next.md
```

## Guided submission / 端末でのレビュー提出 / 终端引导提交

**English.** `heldout-review` displays one eligible pending card, prioritizing missing lifecycle categories. Read the listed source passages and enter an explicit decision, reason and actual hands-on seconds. Use `approve`, `revise` or `reject`. Enter `skip` to exit without saving. The command takes the case ID, source references and fingerprint from the displayed card and creates one CSV in `--review-dir`. It rejects a competing submission for the same case and leaves the first file intact. Existing review CSVs stay in the input list so previously submitted decisions and revisions remain visible. Use the same directory with `check`, `heldout-pending` and `freeze-heldout`.

**日本語。** `heldout-review` は、承認が不足する分類を優先して、適格な未判定候補を1問表示する。出典の該当箇所を確認し、判定 `approve`・`revise`・`reject`、理由、実作業秒数を入力する。`skip` は保存せず終了する。画面と同じ設問ID・出典・指紋を使い、`--review-dir` に1問分のCSVを作成する。同じ設問の提出が競合した場合は先に保存されたファイルを保持する。既存のCSVも引き続き指定し、過去の判定と再提出を照合する。集計・候補の表示・確定には、同じディレクトリを `check`・`heldout-pending`・`freeze-heldout` へ渡す。

**简体中文。** `heldout-review` 优先展示缺少批准的生命周期类别中一道合格的待审题目。查阅出处后输入判定 `approve`、`revise` 或 `reject`，以及理由和实际操作秒数。输入 `skip` 即退出且不保存。命令使用卡片中的题号、出处及指纹，在 `--review-dir` 中写入单题 CSV。同一题的提交发生竞争时保留先保存的文件。继续传入已有 CSV，以核对先前的判定及重新提交。检查、显示待审题目和冻结评估集时，将相同目录传给 `check`、`heldout-pending` 和 `freeze-heldout`。

```sh
base=docs/g2-independent-review-candidates-2026-12-05.json
supplement=docs/g2-independent-review-supplement-2026-12-09.json
review_dir=docs/g2-independent-review-submissions
reviewed_on=$(TZ=Asia/Tokyo date +%F)
mkdir -p "$review_dir"

python3 scripts/g2-review.py heldout-review "$base" --supplement "$supplement" \
  --review-dir "$review_dir" --language ja --reviewer reviewer-a --reviewed-on "$reviewed_on" \
  docs/g2-independent-review-ja-correction.csv docs/g2-independent-review-ja-withdrawal.csv \
  docs/g2-independent-review-ja-conflict.csv
```

**English.** The three-language dry run displayed eligible cards without saving a decision. The existing packet still has 324 eligible candidates and valid approvals of 0 English, 8 Japanese and 0 Simplified Chinese. Synthetic tests verified submission, resumption, invalid time rejection and preservation of the first submission.

**日本語。** 三言語の試行では実際の適格なカードを表示し、判定を保存せず終了した。独立候補は324問、有効な人手承認は英語0問・日本語8問・簡体字中国語0問。合成データで、判定の保存、次の候補への再開、無効な時間の拒否、最初の提出の保持を確認した。

**简体中文。** 在三种语言中分别试运行，均显示合格卡片并在退出时未保存判定。合格候选题仍为 324 道，有效人工批准为英语 0 道、日语 8 道、简体中文 0 道。合成数据测试验证了保存、继续下一题、拒绝无效时长及保留首次提交。
