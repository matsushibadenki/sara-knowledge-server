# Related-project results / 関連プロジェクト成果の検証 / 关联项目成果验证

2026-12-04

| Requests / 要求列 / 请求流 | Uncached / キャッシュなし / 无缓存 | Admit on second use / 2回で登録 / 二次准入 | Fourth use before eviction / 入替時は4回 / 淘汰时四次准入 |
| --- | ---: | ---: | ---: |
| Cyclic / 循環 / 循环, recompiles / 再計算 / 重算 | 166 | 160 | 160 |
| Skewed / 偏りあり / 偏斜, recompiles / 再計算 / 重算 | 166 | 66 | 51 |
| Skewed / 偏りあり / 偏斜, evictions / 除去 / 淘汰 | 0 | 23 | 7 |

## English

RISA's pressure experiment at commit `2b36f84` tested two-use admission with a higher threshold when admission would evict a result. Its observation correction at `df9c4d1` motivated invalidating cached results only when their source dependencies change. SARA Engine's staged-readout plan at `ad4ff73` separates conditional readout and exact reuse, and compares policies on the same inputs and state. This experiment adopts that comparison protocol for exact reuse and applies RISA's two admission policies.

Both synthetic streams have 166 requests and three result slots with at most three auxiliary markers. The cache key includes caller role; invalidation tracks even missing or ineligible source IDs. The replay applies correction, withdrawal, permission narrowing, a newly available source and a cold restart from an authoritative snapshot. All 664 paired responses matched independent full recompilation, including source IDs, revisions and text. Results are operation counts from a small in-memory fixture. Production cache admission requires measured CPU, latency and memory, single-snapshot semantics and access isolation. Conditional historical readout remains a separate research comparison.

## 日本語

RISAの `2b36f84` では通常2回、入替が発生する場合により多くの利用を確認する登録方式を比較していた。`df9c4d1` の観測訂正から、変更された出典を参照する結果だけを無効にする方法を取り入れた。SARA Engineの `ad4ff73` は、条件付きの追加読取と結果再利用を別々に扱い、同じ入力・状態で方式を比較する方針。今回はその比較手順でRISA由来の再利用方式を検証した。

合成の各要求列は166件、結果の保持枠は3件、登録待ちの記録も最大3件。呼出権限をキーに含め、未登録・権限外の出典IDも依存先として扱う。訂正、撤回、権限縮小、新規出典、正本からの冷復元を再生したところ、対応する664応答すべてで、出典ID・版・本文が全件再計算と一致した。記録したのは小規模な合成データでの処理件数。本番導入の判断にはCPU・遅延・メモリ、同一スナップショット、権限分離の検証が必要。履歴を条件付きで引く方式は別実験とする。

## 简体中文

RISA 提交 `2b36f84` 比较了二次使用准入，以及需要淘汰现有结果时提高准入门槛。观测更正提交 `df9c4d1` 启发了按来源依赖失效。SARA Engine 提交 `ad4ff73` 将条件式读取与精确复用分开，在相同输入与状态下比较各方案。本轮采用这一对照协议验证 RISA 的复用准入方案。

每条合成请求流有166次请求，最多保留3份结果和3个待准入标记。缓存键包含调用角色，依赖也包含目前缺失或无权访问的来源。回放更正、撤回、收紧权限、新来源和从权威快照冷恢复后，664次配对响应的来源 ID、版本与正文均与完整重算一致。结果为小型内存测试的操作计数。生产准入还需要测量 CPU、时延和内存，并验证同一快照及权限隔离。条件式历史读取另行比较。

```sh
bun experiments/evidence-cache-admission.js
```
