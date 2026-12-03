# 固定評価セット / Fixed retrieval evaluation / 固定检索评估

2026-12-03

🟢 [Done] 同一の固定シナリオを、確定字句検索 `GET /api/v1/search` と回答用根拠取得 `POST /api/v1/memory/retrieve` に適用した。各ケースで件数に加え、返されたRelation ID、Evidence ID、出典版、支持／反証を期待値と照合した。

English. The same fixed scenarios exercised confirmed lexical search and answer-context retrieval. The evaluation checks exact Relation and Evidence IDs, source revisions, and support or counterevidence polarity.

简体中文。使用同一组固定场景对比已确认字面检索与回答证据检索。评估精确核对关系 ID、证据 ID、来源版本及支持或反证标记。

| ケース / Case / 场景 | 確定検索 / Search / 搜索 | 根拠取得 / Retrieval / 证据检索 |
| --- | ---: | --- |
| 有効 / Current / 有效 | 1 | 1 Relation, 1 Evidence |
| 期限切れ / Expired / 过期 | 0 | 0 |
| 有効開始前 / Future / 尚未生效 | 0 | 0 |
| 矛盾 / Counterevidence / 反证 | 1 | 1 Relation, 1 support + 1 counterexample |
| 出典権限なし / No source scope / 无来源权限 | 1 Relation summary | HTTP 403, 0 Evidence |
| 未認証 / Anonymous / 未认证 | HTTP 401 | HTTP 401, 0 Evidence |
| 出典訂正直後 / Corrected source / 来源刚更正 | 0 | 0 |
| 矛盾あり・支持根拠が失効 / Conflict with stale support / 支持证据已失效 | 0 | 0 |
| 差し替え・再レビュー後 / Replaced and reviewed / 替换并复审后 | 1 | 1 Relation, 1 Evidence at revision 2 |
| 出典撤回直後 / Withdrawn source / 来源刚撤回 | 0 | 0 |

Workerなしの隔離PostgreSQLとRedisで、固定評価と既存検索回帰の2件・117アサーションが成功。失効済み・権限外のEvidenceの返却は0件。出典権限を欠くキーにも、検索権限があればRelationの概要は返る。矛盾のケースでは支持と反証の両方を保持する。時点評価の対象は現在の有効範囲であり、過去時点への問い合わせと回答生成の品質は別途評価する。

English. Two integration tests passed with 117 assertions on disposable PostgreSQL and Redis, with no Worker. No stale or unauthorized evidence was returned. Search can return a Relation summary to a key with search scopes but no source-read scope. Retrieval preserves both sides of a contradiction. Temporal cases cover validity at query time. Historical queries and answer quality require separate evaluation.

简体中文。在未启动 Worker 的隔离 PostgreSQL 和 Redis 环境中，2 项集成测试和 117 条断言通过。返回的失效或越权证据为 0 条。拥有搜索权限但缺少来源读取权限的密钥仍可获取关系摘要。检索保留支持证据与反证。时间场景检验查询时的有效性，历史查询与回答质量需另行评估。

再実行 / Reproduce / 复现。API用テスト環境で `RUN_INTEGRATION=1 bun test tests/retrieval-evaluation.integration.test.js tests/search.integration.test.js` を `apps/api` から実行する。既存の統合CIにも含まれる。
