# G2 independent review packet / G2独立評価のレビュー票 / G2 独立评估审核包

2026-12-05 · [Review CSV / レビュー票 / 审核表](g2-independent-review-queue-2026-12-05.csv) · [Candidate packet / 候補データ / 候选数据](g2-independent-review-candidates-2026-12-05.json)

| Scenario / ケース / 场景 | English | 日本語 | 简体中文 |
| --- | ---: | ---: | ---: |
| Regular lookup / 通常検索 / 普通检索 | 48 | 48 | 48 |
| Correction / 訂正 / 更正 | 12 | 12 | 12 |
| Withdrawal / 撤回 / 撤回 | 12 | 12 | 12 |
| Conflict / 矛盾 / 冲突 | 12 | 12 | 12 |
| Effective date / 適用時点 / 生效时点 | 12 | 12 | 12 |
| Access / 権限 / 权限 | 12 | 12 | 12 |
| **Total / 合計 / 合计** | **108** | **108** | **108** |

## Corpus and checks / 出典と検証 / 语料与校验

**English.** The packet contains 108 distinct intents, each worded in three languages. It uses 12 Python 3.12.16 standard-library manual pages, with HTML SHA-256 and verified section anchors. The packet records 22 development or pilot URLs from the earlier review packet and manual corpus. The held-out check detected zero overlap against that inventory. All translations of an intent are assigned to the same split. The corpus covers one product family. The review still needs human checks for factual correctness, near-duplicates, and any undocumented prior source use. [Official library reference](https://docs.python.org/3.12/library/index.html)

**日本語。** 108種類の設問を3言語で用意した。出典はPython 3.12.16標準ライブラリの公式マニュアル12ページで、取得したHTMLのSHA-256と該当箇所のアンカーを記録した。以前のレビュー候補と実文書比較コーパスから開発・予備比較の22 URLを収録し、独立確定の照合処理で重複0件を確認した。同じ設問の翻訳は同じsplitにまとめた。対象製品系列はPythonに限る。事実の正確さ、近重複、未記録の先行利用は人手レビューで確認する。[公式ライブラリリファレンス](https://docs.python.org/3.12/library/index.html)

**简体中文。** 共 108 个不同评估意图，每个均提供三语题面。证据来自 Python 3.12.16 标准库的 12 页官方手册，记录了下载 HTML 的 SHA-256 和核验过的段落锚点。旧审核包及实文档对照语料中的 22 个开发或试验 URL 已纳入清单，留出集检查未发现重叠。同一意图的译文归入同一分组。语料覆盖 Python 一个产品系列。事实正确性、近重复和未登记的历史使用仍需人工复核。[官方库参考手册](https://docs.python.org/3.12/library/index.html)

**English.** API behavior comes from the manual. The correction, withdrawal, competing recommendations, access rule, and rollout dates are simulated operational policies. Temporal cases cover before, on, and after the switch. A conflict expects abstention with both sources. A withdrawal expects abstention with no citations, and an access denial expects no protected citation.

**日本語。** APIの動作は公式マニュアルに基づく。訂正・撤回・競合する運用指示・権限・切替日は評価用の仮想運用条件。時点ケースは切替の前・当日・後を含む。矛盾時は回答保留と両側の出典、撤回時は出典なしで回答保留、権限不足時は拒否と制限付き出典の除外が期待結果となる。

**简体中文。** API 行为来自官方手册。更正、撤回、相互冲突的操作建议、权限和切换日期均为模拟运维条件。时点题覆盖切换前、当天和之后。冲突题预期暂缓并展示双方来源，撤回题预期暂缓且无引用，权限不足题预期拒绝且无受限引用。

## Source isolation after diagnostic runs / 診断実行後の出典分離 / 诊断运行后的来源隔离

The subsequent diagnostic runs exposed eight source pages from this packet. Source overlap is checked at the page level, including references to different anchors and references the answer must exclude. The initial 22-source comparison above describes the state when the packet was built.

後続の診断で、この候補票の出典8ページが使われた。異なるアンカーや除外対象の出典も、同じページなら重複として扱う。上記22出典との照合は、候補票作成時点の記録である。

后续诊断使用了该候选包中的八个来源页面。即使锚点不同，或证据应从答案中排除，也按来源页面认定重叠。上文的 22 个来源仅反映候选包创建时的状态。

| Metric / 指標 / 指标 | English | 日本語 | 简体中文 |
| --- | ---: | ---: | ---: |
| Candidates available for the independent set / 独立評価に使用できる候補 / 可用于独立评测的候选 | 36 | 36 | 36 |
| Human approvals usable for the independent set / 独立評価に使える人手承認 / 可用于独立评测的人工批准 | 0 | 8 | 0 |
| Pending eligible reviews / 対象となる未レビュー候補 / 待审的合格候选 | 36 | 28 | 36 |
| Existing approvals excluded due to source overlap / 出典重複で対象外となった既存承認 / 因来源重叠而排除的已有批准 | 0 | 17 | 0 |
| Minimum additional candidates if all eligible cases pass / 現候補が全承認された場合の最低補充数 / 现有合格候选全部获批时最少需补充 | 64 | 64 | 64 |

**English.** The eligible pages cover `tarfile`, `gzip`, `logging`, and `tempfile`. The original 25 approvals and 1,500 seconds of review time remain in the submissions. The remaining 108 eligible questions cover all five required scenarios and normal lookup. Use `--eligible-only` for new assignments. Without this flag the historical queue regenerates byte for byte.

**日本語。** 独立候補に残る出典は `tarfile`、`gzip`、`logging`、`tempfile` の4ページ。元の25件の承認と累計1,500秒は提出票に保存されている。残る108問には必須5シナリオと通常検索がある。新規のレビュー割り当てには `--eligible-only` を使う。フラグを省略すれば当初のレビュー票をバイト単位で再現できる。

**简体中文。** 仍可入选的来源为 `tarfile`、`gzip`、`logging`、`tempfile` 四个页面。提交记录保留原有 25 条批准和累计 1,500 秒工时。剩余 108 题覆盖五类必测场景及普通检索。新分配使用 `--eligible-only`。省略该选项可逐字节重现历史审核表。

The capacity table describes the original packet. The supplemental packet restores 108 eligible candidates per language. / 上表は元パケットの集計。補充パケットとの統合後は各言語108問をレビューできる。 / 上表统计原始评估包。纳入补充包后，每语种有 108 道合格候选题。 [Supplement / 補充 / 补充](g2-independent-review-supplement-2026-12-09.md)

## Human review / 人手レビュー / 人工审核

**English.** Compare `question` and `expected` (decision and answer) with the anchored links, paraphrases and simulated record states in the two evidence columns. For decisions, fill `reviewer`, `reviewed_on`, `decision` (`approve`, `revise`, or `reject`), `rationale`, and actual `active_seconds`. The review queue starts with 0 approvals. See the existing review workflow for resuming or freezing decisions.

**日本語。** `question` と `expected`（判定・回答）を、`evidence_to_show` と `evidence_to_exclude` の該当箇所リンク、要約、仮想運用上の状態と照合する。担当者・日付・承認（`approve`）／差し戻し（`revise`）／却下（`reject`）・理由・実作業秒数（`active_seconds`）を入力する。今回の票は承認0件から始める。再開や確定には既存のレビュー手順を使う。

**简体中文。** 将 `question` 与 `expected` 中的判定和答案对照两列证据中的段落链接、释义和模拟记录状态。填写审核员、日期、批准（`approve`）、退回（`revise`）或拒绝（`reject`）、理由与实际耗时秒数（`active_seconds`）。本批审核从 0 条批准开始。续审与定稿沿用现行流程。

```sh
packet=docs/g2-independent-review-candidates-2026-12-05.json
python3 scripts/g2-review.py heldout-queue "$packet" --eligible-only > review.csv
python3 scripts/g2-review.py check "$packet" review.csv
python3 scripts/g2-review.py heldout-pending "$packet" review.csv --eligible-only > remaining.csv
python3 scripts/g2-review.py freeze-heldout "$packet" review.csv > approved-heldout.json
```

[Review contract / レビュー仕様 / 审核规则](g2-lifecycle-review-2026-12-03.md#independent-g2-export--独立したg2評価セットの確定--独立-g2-评估集定稿)

## Assignments and time tracking / 分担と実作業時間 / 分工与实际工时

**English.** Filter `heldout-queue` and `heldout-pending` by `--language` and `--scenario` to assign a language or a scenario. Pass all received submissions to `heldout-pending` so it can validate them before exporting only undecided cases in the selected group. Every completed held-out decision, including regular lookups, requires positive integer `active_seconds`. The original 324-row queue regenerates byte-for-byte. Verified that Japanese correction filtering yields 12 rows and that completed submissions are excluded on resume.

**日本語。** `heldout-queue` と `heldout-pending` を `--language` と `--scenario` で絞り込み、言語や分類ごとに担当を割り当てられる。`heldout-pending` には受領済みの票をすべて渡す。全票の整合性を確認してから、指定した範囲の未判定問だけを出力する。独立候補は通常検索を含むすべての完了判定で正の整数の `active_seconds` が必要。既存324行の票をバイト単位で再現し、日本語の訂正12問への絞り込みと、再開時に判定済みの問が外れることを確認した。

**简体中文。** 可在 `heldout-queue` 和 `heldout-pending` 中用 `--language` 与 `--scenario` 按语言或场景分工。将收到的所有审核表传给 `heldout-pending`，工具先校验所有提交，再导出所选范围内尚未判定的问题。独立候选的每项已完成判定均须填写正整数 `active_seconds`，包括普通检索。已逐字节重现现有 324 行审核表，并验证日语更正可筛出 12 题，续审会排除已判定题。

```sh
packet=docs/g2-independent-review-candidates-2026-12-05.json
python3 scripts/g2-review.py heldout-queue "$packet" --eligible-only --language ja --scenario correction > ja-correction.csv
python3 scripts/g2-review.py heldout-pending "$packet" reviewer-a.csv reviewer-b.csv --eligible-only --language ja --scenario correction > ja-correction-pending.csv
```

## Candidate capacity / 候補の充足見込み / 候选容量

**English.** `check` reports undecided counts, the maximum approvals possible from the existing packet and lifecycle scenarios that have run out of approvable candidates. The minimum additional-candidate count covers both the 100 approvals per language and the five required scenarios, assuming every remaining candidate passes. A completed return for revision or rejection does not contribute to that maximum. The capacity table above uses the recorded reviews and the diagnostic source inventory.

**日本語。** `check` は言語別に、未判定数、現在の候補票から得られる最大承認数、承認済み・未判定の候補が尽きた必須シナリオを報告する。追加候補の最低件数は、残りがすべて承認されると仮定し、各言語100承認と5シナリオの両条件から求める。差し戻し・却下で完了した候補は最大承認数に算入しない。承認の現況と出典重複を反映した充足見込みは上表に示した。

**简体中文。** `check` 按语言报告尚未判定的数量、现有候选最多可获得的批准数，以及已无批准或未判定候选的必测场景。假定剩余候选全部通过，按每语种 100 条批准及五种必测场景计算最少补充数量。已退回或拒绝的候选不计入最大批准数。上表已纳入现有审核及诊断来源重叠。

## Duplicate checks / 設問の重複検査 / 题目重复检查

**English.** `check` lists duplicate case IDs and `freeze-heldout` blocks export when a held-out question matches another question in the same language after NFKC normalization, case folding and whitespace folding. An intent can appear once per language in the held-out split, and an intent reused across splits blocks export. The current 324 cases passed these checks. Semantic near-duplicates still require human review.

**日本語。** NFKC・大小文字・空白を正規化した同一言語の設問文が重複すると、`check` が該当IDを報告し、`freeze-heldout` が確定を止める。同じ評価意図は独立split内で各言語1件までとし、異なるsplitで共有する評価意図も確定を止める。現行324問では該当0件。意味の近い設問は引き続き人手で確認する。

**简体中文。** 经 NFKC、大小写折叠和空白归一化后，同语种题面重复时，`check` 报告相应案例 ID，`freeze-heldout` 阻止导出。同一评估意图在留出分组内每种语言仅可出现一次，跨分组复用意图也会阻止导出。现有 324 题未发现此类问题，语义近重复仍需人工核查。
