# Cross-language manual lookup / 言語をまたぐ資料検索 / 跨语言文档检索

2026-12-15 · [Balestriero & LeCun, *Proving and Improving the Platonic Representation Hypothesis with JEPAs*, §§3, 7](https://arxiv.org/pdf/2610.39302) · [Experiment / 実験 / 实验](../experiments/paired-manual-search.js) · [Tests / 試験 / 测试](../experiments/paired-manual-search.test.js)

## English

**Decision.** Keep the pairing diagnostic and regression tests in the research track. The paper studies how positive pairs describing the same scene affect representation alignment. We tested a narrower hypothesis. When the requested page is in another language, first rank descriptions in the question language, then follow a pinned correspondence. A similar URL gives a navigation candidate only. Translation completeness, factual agreement and authority still need separate checks. We trained no JEPA and make no claim about sample efficiency.

**Protocol.** Use the existing G3 Kubernetes and MDN summaries without synthetic padding. Pin the fixture files by SHA-256. Match the host and full page path after removing only the expected locale prefix. Scoring uses the fixture suite and operation IDs independently of this link. Each of 90 natural questions and 27 negatives requests two other languages, giving 180 positive and 54 negative trials. The second run adds three separate MDN pages to the original 15, scoring only their 18 noisy queries and six negatives in both directions. These are reused development fixtures. The two targets share a query and are correlated.

**Controls.** Each arm ranks one description per page with the same `char-ngram-hash/1` cosine over title and excerpt. Direct ranks the target language. Paired ranks the question language. Shifted deliberately redirects each winner to the next sorted page, wrapping at the end. A tie or nonpositive score yields no candidate. The overlap check requires the same unique winner by count of distinct matching alphanumeric words (length ≥3) or CJK bigrams, with at least two matches. After four false hits involving Japanese muting and vibration queries, we also required one whole alphanumeric word, Han pair or full Katakana run. We kept that rule fixed on the second set.

**Limits.** The final rule lost all 12 English typo trials and mistakenly suggested `URLSearchParams.getAll` twice for one unrelated Japanese query. Reject automatic evidence selection. Simulated revision change, withdrawal or access loss on either endpoint after ranking blocked all 1,032 returns, including two false suggestions. Removing the matching input before ranking and simply filtering it out led to 18 substitutions in 180 natural trials. Requiring an intact input pool blocked them, but removing one unrelated input also lost all 150 natural hits. Removing the requested destination returned nothing in all 216 positive trials. Test smaller independently pinned groups and verify content equivalence before considering deployment. No production API, database, model generation or G2 approvals changed.

## 日本語

**採否。** 同じ場面を別々に説明した文の組み合わせが表現の整合に与える影響を扱った論文から、資料の対応関係を検証する考え方を採用した。質問の言語で順位付けしてから、版を固定した別言語のページをたどる。URLの対応は移動先の候補を示すだけで、訳の網羅性、事実の一致、根拠として使えるかは別途確認する。研究用診断と回帰試験に限定した。JEPAの学習や学習効率の測定は行っていない。

**条件。** G3のKubernetesとMDNの要約から合成の共通説明を除き、ファイルをSHA-256で固定した。所定の言語部分のみを除いたURLのホストとページのパス全体を照合する。正解判定には別途、資料群と操作IDを使う。自然文90問と対象外27問をそれぞれ残りの2言語で検索し、対象あり180件、対象外54件とした。追加試験では元の15ページに別のMDN 3ページを加え、その3ページの誤字などを含む18問と対象外6問だけを各2言語で評価した。既存の開発用データで、同じ質問の2件は互いに独立ではない。

**比較。** 各方式とも1ページ1件の題名と抜粋を `char-ngram-hash/1` で符号化し、コサイン類似度で順位付けした。直接方式は取得先言語、対応方式は質問言語で検索する。負の対照では対応先をページ順で1件循環させた。首位が同点または0以下なら保留する。語の照合では、3文字以上の英数字列とCJKの連続2文字の一致を重複なく数え、2個以上かつ単独首位が同じ場合に限る。日本語のミュートと振動に関する2問で計4件の誤ヒットがあり、英数字列全体、漢字2文字、カタカナ列全体のいずれか1つの一致も求めた。追加試験ではこの条件を固定した。

**限界。** 最終条件でも英語の誤字入り12件は全件保留。「パラメータ職位 検索人員」に対し、2言語で `URLSearchParams.getAll` が誤って候補になった。根拠の自動選定への適用は見送る。順位付け後に対応元か対応先の訂正・撤回・権限喪失を模擬すると、誤ヒット2件分の試験も含め、全1,032回で返却を止めた。検索前に該当する対応元だけを外すと自然文180件中18件で別資料が繰り上がった。質問言語の資料群全体を固定して防いだが、無関係な1件が消えても正解150件がすべて失われた。対象あり216件で取得先を外した場合は返却0件。次は固定する範囲を小さくし、対応する本文の同等性を検証する。本番API・DB・回答生成・G2人手承認に変更はない。

## 简体中文

**结论。** 论文研究了描述同一场景的正样本对如何影响表征对齐。我们借鉴这一思路，先用提问语言对资料排序，再通过固定版本的对应关系定位目标语言页面。网址对应只能提供导航候选，仍需核对译文完整性、事实一致性及证据资格。保留研究诊断与回归测试，未训练 JEPA，也未测量训练效率。

**条件。** 使用 G3 中 Kubernetes 和 MDN 的摘要，去掉合成的公共段落，通过 SHA-256 固定文件。只去除指定的语言前缀，匹配主机和完整页面路径。另用资料组和操作 ID 判定正误。90 个自然语言问题与 27 个范围外问题各查另外两种语言，共 180 次正例和 54 次负例。第二轮在原有 15 个页面上增加 3 个不同的 MDN 页面，只评估新增的 18 个含拼写等干扰的问题和 6 个负例，各查两种语言。这些数据来自现有开发集，同一问题的两次检索存在相关性。

**对照。** 各方案用同一个 `char-ngram-hash/1` 编码标题和摘录，每页一条，按余弦相似度排序。直接方案使用目标语言，配对方案使用提问语言。错配对照把目标按页面排序循环移一位。首位并列或分数不大于零时暂缓返回。词项检查统计不同的匹配项，包含至少三个字符的字母数字串和中日韩连续双字，要求至少两项匹配且唯一首位一致。日语静音和振动两题有四次误报，因此加上至少匹配一个完整字母数字串、连续两个汉字或完整片假名串的条件。第二轮固定该规则。

**局限。** 最终规则对 12 次含拼写错误的英语检索全部暂缓，对一个无关日语问题在两种目标语言中均误荐 `URLSearchParams.getAll`。暂不自动选择证据。排序后模拟任一端订正、撤回或权限丢失，全部 1,032 次均阻止返回，包括针对两次误报的检查。排序前只过滤缺失的对应源时，180 次自然语言正例中有 18 次由其他资料替代。固定提问语言的整组资料能避免替代，但删除一条无关资料也会失去全部 150 次命中。删除目标页面后，216 次正例均未返回资料。下一步需缩小固定范围并验证正文等价性。生产 API、数据库、回答生成和 G2 人工批准数均未改变。

## Results / 結果 / 结果

| Ranking / 順位付け / 排序 | Natural / 自然文 / 自然语言 180 | False hits / 誤ヒット / 误报 54 | Noisy / 誤字等 / 含干扰 36 | False hits / 誤ヒット / 误报 12 |
| --- | ---: | ---: | ---: | ---: |
| Direct / 直接 / 直接 | 50 · 125 · 5 | 53 | 11 · 21 · 4 | 11 |
| Shifted / 対応ずれ / 错配 | 4 · 176 · 0 | 54 | 0 · 36 · 0 | 12 |
| Paired / 対応 / 配对 | 160 · 20 · 0 | 54 | 32 · 4 · 0 | 12 |
| Paired + overlap / 語の照合 / 词项检查 | 150 · 0 · 30 | 4 | 20 · 0 · 16 | 2 |
| Direct + both checks / 直接＋両検査 / 直接加双重检查 | 15 · 0 · 165 | 0 | 0 · 0 · 36 | 0 |
| Paired + both checks / 対応＋両検査 / 配对加双重检查 | 150 · 0 · 30 | 0 | 20 · 0 · 16 | 2 |

Triples give hits · wrong pages · abstentions. 各組は正解・別ページ・保留の順。每组三项依次为命中、错误页面、暂缓。

| Paired + both checks / 対応＋両検査 / 配对加双重检查 | Natural hits / 自然文命中 / 自然语言命中 | Noisy hits / 誤字等の命中 / 含干扰命中 |
| --- | ---: | ---: |
| English | 46/60 | 0/12 |
| 日本語 | 50/60 | 8/12 |
| 简体中文 | 54/60 | 12/12 |

## Reproduce / 再現 / 复现

```sh
bun experiments/paired-manual-search.js --details
bun experiments/paired-manual-search.js --holdout --details
bun test experiments/paired-manual-search.test.js
```
