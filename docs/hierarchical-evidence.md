# Hierarchical evidence search / 根拠の階層探索 / 分层证据检索

2026-12-06 · [PHOTON paper](https://arxiv.org/abs/2512.20687v2) · [Fujitsu announcement](https://global.fujitsu/en-global/pr/news/2026/12/04-02)

**English.** PHOTON processes model context at multiple resolutions. We tested a database-side analogy using exact term unions at two levels to skip groups and sections, followed by full term, version, and permission checks on original entries. A hierarchy built for a different snapshot triggers a full scan. In a synthetic set of 1,000 entries, a selective query checked 20 summaries and 10 entries versus 1,000 entries with a flat scan. A broad query checked 110 summaries and all 1,000 entries. All seven cases matched the flat scan, including correction, withdrawal, access restriction, and terms split across entries. These are check counts, excluding index build and maintenance. PHOTON inference and end-to-end latency were outside this experiment.

**日本語。** PHOTONはモデル内部の文脈を複数の解像度で扱う。この着想をDB側で試し、2階層の正確な語の集合でグループと節を絞り、元の根拠で語・版・権限を確認した。索引と現在のスナップショットが異なる場合は全走査する。合成1,000件の絞り込み照会では、全走査の原文側1,000件に対し、上位20箇所と原文側10件を照合した。広い照会では上位110箇所と原文側の全1,000件が必要だった。訂正、撤回、権限制限、別々の根拠に語が分散するケースを含む全7ケースで全走査と一致した。件数は照合回数で、索引構築・保守、PHOTON推論、処理全体の遅延は計測対象外。

**简体中文。** PHOTON 以多种分辨率处理模型上下文。数据库侧试验使用两级精确词项集合筛选组和节，然后在原始证据上检查词项、版本和访问权限。分层索引与当前快照不一致时执行全量扫描。在 1,000 条合成记录中，选择性查询检查 20 个摘要和 10 条原始记录，平面扫描检查 1,000 条原始记录。宽泛查询检查 110 个摘要和全部 1,000 条记录。包括更正、撤回、权限限制及词项分散于不同记录在内，全部 7 个案例均与全量扫描一致。计数仅涵盖检查次数，索引构建维护、PHOTON 推理和端到端时延均未测量。

```sh
bun experiments/hierarchical-evidence.js
```
