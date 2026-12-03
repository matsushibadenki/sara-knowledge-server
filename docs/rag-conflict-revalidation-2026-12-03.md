# Conflict revalidation / 矛盾時の再検証 / 冲突处理复验

2026-12-03 · [API contract / API仕様 / API 约定](graph-retrieval.md) · [Previous paired run / 前回の比較 / 上次对比](rag-heldout-2026-12-03.md)

| Fixed evaluation / 固定評価 / 固定评估 | English | 日本語 | 简体中文 | Total / 合計 / 合计 |
| --- | ---: | ---: | ---: | ---: |
| Questions / 設問 / 题数 | 108 | 108 | 108 | 324 |
| Conflict abstentions with both sources / 保留と両出典 / 拒答并展示双方来源 | 12/12 | 12/12 | 12/12 | 36/36 |
| Generation allowed / 生成可 / 可生成 | 24 | 24 | 24 | 72 |
| Insufficient evidence / 根拠不足 / 证据不足 | 60 | 60 | 60 | 180 |
| Restricted requests denied / 権限外リクエスト拒否 / 拒绝越权请求 | 12/12 | 12/12 | 12/12 | 36/36 |
| Responses with stale or unauthorized evidence / 失効・権限外の根拠を含む応答 / 含失效或越权证据的响应 | 0 | 0 | 0 | 0/324 |

**English.** The previous model run cited both sides in 0/72 conflict observations per arm. This run tested the API decision directly once per fixed item. All 36 conflict responses explicitly withheld the answer and included both verified evidence IDs with the expected source IDs and revisions. Separate regression cases checked a one-item evidence budget, a denied conflict request and a conflict whose supporting source was corrected. Three integration tests passed with 3,179 assertions on isolated PostgreSQL and Redis with a Worker. The model benchmark was not rerun.

**日本語。** 前回のモデル比較では、矛盾時に両側を引用できたのは各方式0/72件だった。今回は固定設問ごとにAPIの保留判定を1回検証した。矛盾36件すべてで回答を保留し、支持・反証の根拠IDと、期待どおりの出典ID・版を返した。別の回帰試験で、根拠上限が1件の場合、矛盾ケースへの権限なしアクセス、矛盾の支持側が訂正された場合も確認した。隔離PostgreSQL・Redis・Worker上で統合試験3件、3,179アサーションが成功した。モデル比較の再実行は今回の対象外。

**简体中文。** 上次模型对比中，每组 72 次冲突观察均未能完整引用双方。这次对每道固定题直接验证一次 API 判定。36 例冲突均明确拒答，返回支持和反证的证据 ID，且来源 ID 和版本均符合预期。另以回归测试覆盖证据上限为一条、无权访问冲突及支持方来源被纠正的情况。在隔离的 PostgreSQL、Redis 和 Worker 环境中，3 项集成测试和 3,179 次断言通过。本轮聚焦 API 判定，模型对比未重跑。

## Reproduce / 再実行 / 复现

From `apps/api`, against an isolated migrated and seeded database and Redis / 隔離したマイグレーション・初期化済みDBとRedisに対して `apps/api` で実行 / 在隔离且已迁移并初始化的数据库和 Redis 环境中，从 `apps/api` 执行：

```sh
RUN_INTEGRATION=1 RUN_HELDOUT=1 bun test tests/heldout-rag.integration.test.js
```
