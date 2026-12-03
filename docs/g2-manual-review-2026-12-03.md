# G2 manual review packet / 人手レビュー用の候補 / 人工复核题包

2026-12-03 · [Draft packet / 候補データ / 草案数据](g2-manual-review-candidates-2026-12-03.json)

| Locale / 言語 / 语言 | Draft / 下書き / 草案 | Human approved / 人手承認 / 人工批准 |
| --- | ---: | ---: |
| English | 100 | 0 |
| 日本語 | 100 | 0 |
| 简体中文 | 100 | 0 |

**English.** The packet covers 100 distinct PostgreSQL 17 command/long-option pairs across ten official manuals outside the 36-question pilot's pages. Each concept has three language variants in the same source family and split. The builder extracts documented short aliases, omits common connection flags, and retains the official URL, available anchor, HTML SHA-256 and term SHA-256. No approvals are populated. These are narrow option-lookup candidates. A complete G2 set also needs independent questions for corrections, withdrawals, conflicts, temporal validity, access and insufficient evidence.

**日本語。** 固定36問とは異なる公式マニュアル10件から、PostgreSQL 17のコマンドと長形式オプションの組み合わせを100件抽出した。同じ設問の翻訳は同一出典系列・同一splitにまとめた。共通の接続オプションを除き、公式URL、存在する場合はアンカー、HTML原本と用語欄のSHA-256を保存した。人手承認欄は空。今回の候補はオプション照会に限られ、G2には訂正・撤回・矛盾・過去時点・権限・根拠不足の独立した設問も必要。

**简体中文。** 从固定 36 题之外的十份 PostgreSQL 17 官方手册中提取了 100 个不同的命令和长选项组合。每个题意的三种语言版本属于同一来源系列和数据划分。排除通用连接选项，保存官方 URL、可用锚点、原始 HTML 及选项条目的 SHA-256。人工批准字段为空。目前仅覆盖命令选项查询。完整 G2 数据还需要更正、撤回、冲突、历史有效期、权限及证据不足的独立题目。

## Review / 確認 / 复核

Review the question's wording, accepted answer, exact edition, evidence location and ambiguity from nearby options. Record the reviewer's identity, date, disposition and rationale in `human_review`. Keep translations and near-duplicates in the source family's split.

設問の意味、許容回答、対象版、根拠箇所、紛らわしい選択肢との区別を確認する。確認者、日付、判定、理由を `human_review` に記録する。翻訳や近重複は同一出典系列のsplitに置く。

核对题意、允许答案、文档版本、证据位置及近似选项的歧义。将复核人、日期、结论和理由写入 `human_review`。翻译及近重复题保留在相同来源系列的数据划分中。

With local HTML files named by the source URL / 取得済みのHTMLを使う / 使用按来源 URL 保存的本地 HTML：

```sh
python3 scripts/build-g2-manual-review-packet.py /path/to/manual-html
```
