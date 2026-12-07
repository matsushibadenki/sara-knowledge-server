# Shared evidence fragments / 根拠パック間の部分共有 / 证据包片段共享

2026-12-07 · [WhiteMatter, arXiv v2](https://arxiv.org/html/2608.18486v2)

**English.** WhiteMatter uses learned mixtures of source layers to share KV channels among Transformer layers. Its reported cache and cyclic-prefill results depend on the model and test conditions. The SARA experiment borrows the separation between shared intermediates and their consumers. Within one immutable snapshot and renderer, each eligible evidence revision and output profile is rendered once. Context and citation-only profiles remain distinct, and each request rechecks eligibility before reading a fragment. A changed snapshot starts with an empty pool.

**日本語。** WhiteMatterはモデルの各層で得た表現を学習済みの混合器でまとめ、複数の層でKVチャネルを共有する。論文のキャッシュ削減と循環反復によるprefillの結果は、対象モデルと計測条件に依存する。SARAでは中間結果を複数の処理で共有する着想を、根拠パックの整形に適用した。同一の不変スナップショットと整形規則の中で、適格な根拠の版と出力形式ごとに一度だけ整形する。本文付きと引用専用は別の形式として扱い、各リクエストで権限と有効性を照合してから共有部分を使う。スナップショットが変わると空の共有領域から始める。

**简体中文。** WhiteMatter 通过学习得到的混合器整合各层表征，使多层共用 KV 通道。论文所报告的缓存和循环预填充结果取决于模型和测试条件。SARA 将共享中间结果的思路用于证据包格式化。同一不可变快照及格式化规则内，按合格证据的版本和输出格式只生成一次片段。正文上下文与仅引用保持不同格式，每次请求先重新检查有效性和权限，再读取共享片段。快照变化后从空池开始。

| Workload / 負荷 / 负载 | Render calls / 整形回数 / 格式化次数, baseline → pool | Fragment UTF-8 bytes / 断片のUTF-8バイト数 / 片段字节数, baseline → pool | Pool key bytes / 共有キーのバイト数 / 池键字节数 |
| --- | ---: | ---: | ---: |
| Shared references / 参照に重なりあり / 引用重叠 | 400 → 106 | 68,839 → 18,418 | 1,739 |
| Disjoint references / 参照に重なりなし / 引用互不重叠 | 300 → 300 | 91,470 → 91,470 | 4,990 |
| After changes / 変更後 / 变更后 | 250 → 104 | 31,714 → 17,847 | 1,708 |

**English.** All 300 synthetic packs were byte-equivalent to uncached rendering. After correction, withdrawal and a permission downgrade, explicit assertions checked the exact allowed IDs, the updated revision, and exclusion of body text from citation-only fragments. Counts cover serialized fragments and separately report pool-key bytes. They exclude runtime allocations and reference overhead. The final packs retain their original size. Adoption would require measuring end-to-end cost and overlap on real traffic.

**日本語。** 合成300パックはすべて、都度整形した対照とバイト単位で一致した。訂正・撤回・権限縮小後は、返却できるID、訂正後の版、引用専用の断片に本文がないことを個別に検査した。表は整形済み断片と共有キーのバイト数を示す。実行時のメモリ割当と参照の負担は含まない。最終パックのサイズは同じで、参照が重ならない場合はキーの負担が増える。本番採用は実照会での再利用率と実行全体のコストを測って判断する。

**简体中文。** 300 个合成证据包均与逐次格式化的对照逐字节一致。更正、撤回和权限收缩后，单独检查了允许的 ID、新版本及仅引用片段中没有正文。表列出序列化片段和池键的字节数，未计入运行时分配和引用开销。最终证据包大小相同，无引用重叠时池键会增加开销。生产应用须依据真实查询的复用率及端到端成本判断。

```sh
bun experiments/evidence-fragment-pool.js
```
