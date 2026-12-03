# Live lifecycle comparison / 訂正・撤回の実測比較 / 更正与撤回实测

2026-12-03 · [測定データ / Measurements / 测量数据](g2-live-lifecycle-2026-12-03.json)

| From mutation start to first confirming read / 更新開始から確認読取まで / 从更新开始到首次确认查询 | SARA | Flat RAG / 単純RAG / 简单 RAG | Graphiti + adapter / アダプター / 适配层 |
| --- | ---: | ---: | ---: |
| Old pin excluded / 旧版除外 / 排除旧版本 | 6.31 ms | 5.05 ms | 35.04 ms |
| Replacement visible / 新版取得 / 可检索新版本 | 22.78 ms | 21.17 ms | 8,674.90 ms |
| Withdrawn source excluded / 撤回後の除外 / 排除撤回来源 | 3.57 ms | 2.57 ms | 21.01 ms |
| Forbidden evidence / 失効・権限外根拠 / 失效或越权证据 | 0 | 0 | 0 |

## English

One live cycle used the same PostgreSQL 16 and 17 pg_dump manual passages, effective date and question. All arms returned the initial edition, suppressed it after correction, returned the replacement and excluded it after withdrawal. Each phase also exercised a restricted caller. SARA used actual HTTP scope enforcement. Flat RAG and Graphiti enforced access in their test adapters. The two PostgreSQL arms shared one storage and publication cycle. Graphiti preserved graph history and used an application-owned Neo4j record to govern which Source revision could be cited. Its replacement interval includes native extraction, while PostgreSQL re-pins, approves and indexes the corrected document. These are first-read measurements from one cycle, without a population latency estimate.

The PostgreSQL arms used no model calls. The Graphiti correction used four extraction calls, 4,466 input and 218 output tokens. Local API fees were zero. Automatic API and policy operations were exercised. Human reading and approval time, utility and production infrastructure costs were not measured. The prior 1,000-operation results apply to SARA's automated workflow only. [SARA operations](g2-operations-2026-12-03.md)

**G2 remains pending.** The 330 candidate rows have zero recorded human approvals. The freeze command rejects blank, stale or incomplete reviews and requires at least 100 approvals with the five lifecycle categories per language. Pilot-derived scenarios remain labelled as such. A single live cycle and a previous 36-question pilot cannot establish the required human time savings or performance on a verified independent set.

## 日本語

PostgreSQL 16・17の同じpg_dump資料、適用日、質問で1サイクルを実行した。全方式で初版を取得し、訂正直後に旧版を除外し、再公開後に新版を取得し、撤回後に除外した。各段階で権限外の照会も試した。SARAは実APIの権限チェックを使い、単純RAGとGraphitiは評価用アダプターで拒否した。SARAと単純RAGは同じ保存・公開処理を共有した。Graphitiは履歴を保持し、アプリ側のNeo4jレコードで引用できる出典版を制御した。Graphitiの新版反映には標準抽出、PostgreSQL側には再固定・承認・索引登録を含む。数値は1サイクルで最初の照会が成功するまでの時間。

PostgreSQL側はモデル呼び出し0回。Graphitiの訂正は抽出4回、入力4,466・出力218トークン。ローカルAPI利用料は0円だった。機械操作は実行したが、人の資料確認・承認時間、電力、本番インフラ費用は未測定。前回の1,000件の計測はSARAの自動運用に限る。 [SARAの運用計測](g2-operations-2026-12-03.md)

**G2は未完了。** 330候補の人手承認記録は0件。確定コマンドは空欄・旧版・不完全なレビューを拒否し、各言語100件以上と5分類すべての承認を要求する。予備比較由来の設問は引き続き別枠。今回の1サイクルと前回の36問では、人手工数の削減条件も、人手承認済みの独立セットでの品質条件も判定できない。

## 简体中文

使用相同的 PostgreSQL 16、17 pg_dump 手册片段、适用日期及问题完成一次在线生命周期测试。三种方式均返回初版，在更正后排除旧版，发布后返回新版，在撤回后排除来源。每个阶段还测试了越权调用。SARA 通过真实 API 执行权限校验，简单 RAG 和 Graphiti 通过测试适配器拒绝。两个 PostgreSQL 方案共用同一存储与发布流程。Graphiti 保留图历史，并由应用管理的 Neo4j 记录控制可引用的来源版本。Graphiti 新版延迟含原生抽取，PostgreSQL 路径含重新固定、批准和索引。数值来自一次循环首次成功确认的查询。

PostgreSQL 路径没有模型调用。Graphiti 更正触发 4 次抽取，输入 4,466、输出 218 词元。本地模型 API 费用为零。已执行机器操作，尚未计量人工检查与审批时间、电力及生产基础设施成本。此前 1,000 次测量仅覆盖 SARA 自动化流程。 [SARA 运维测量](g2-operations-2026-12-03.md)

**G2 尚未完成。** 330 条候选题的人工批准记录为零。冻结命令拒绝空白、过期或不完整的复核，每种语言至少需要 100 项批准且涵盖全部五类场景。源自试验的问题仍单独标记。一次生命周期测试和此前的 36 题试验不足以判断所需的人工节省或独立人工复核题集的质量。

## Reproduce / 再実行 / 复现

```sh
# From apps/api with isolated, migrated and seeded PostgreSQL and Redis:
RUN_G2_LIFECYCLE=1 bun test tests/g2-lifecycle-comparison.integration.test.js

# From the root with local Neo4j, Ollama and graphiti-core==0.32.1:
SARA_EVAL_GRAPH_GROUP=g2-live-local SARA_EVAL_GRAPH_LIFECYCLE=1 python experiments/g2-graphiti.py
```
