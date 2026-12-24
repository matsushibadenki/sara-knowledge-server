# Combined and single changes to evidence paths / 根拠経路の変更を組み合わせた比較 / 证据路径组合变更与单项变更对照

2026-12-24 · [API contract / API仕様 / API 契约](g2-exact-path-api-2026-12-22.md) · [Observations / 全照会記録 / 逐次查询记录](g2-edition-path-comparison-2026-12-24.jsonl.gz)

## Corpus and comparison / 資料と比較条件 / 语料与对照条件

| Procedure family / 手順系列 / 流程系列 | Earlier → current method / 前版 → 現行版のメソッド / 旧版 → 当前方法 | Localized MDN reference / 各言語のMDN資料 / 本地化 MDN 参考 |
| --- | --- | --- |
| Map iteration / Mapの列挙 / Map 遍历 | `Map.prototype.keys` → `Map.prototype.values` | [English](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map) · [日本語](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Map) · [简体中文](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Map) |
| String whitespace / 文字列の空白 / 字符串空白 | `String.prototype.trimStart` → `String.prototype.trimEnd` | [English](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String) · [日本語](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/String) · [简体中文](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/String) |
| Promise completion / Promiseの完了 / Promise 完成 | `Promise.race` → `Promise.any` | [English](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise) · [日本語](https://developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Promise) · [简体中文](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Promise) |

**English.** Each language used nine localized MDN pages, one overview and two method references per family. The 27 URLs opened in their requested locales. At baseline `5e1b6f6`, tracked text and 22 tracked gzip files had no MDN URL matches for these families. The [fixture](../apps/api/tests/support/mdn-edition-path-cases.js) stores paraphrased content and all source locators. The editions, effective dates, two-edge links and mutations were assigned for the exercise. The API received declared paths and exact dates. The test measures evidence release with reviewed, version-pinned records and uses zero model calls.

**日本語。** 各言語で、概要1ページとメソッド2ページを三系列、計9ページ使用した。27件とも指定した言語で表示でき、基準コミット `5e1b6f6` の追跡済みテキストとgzipファイル22本に、これらの系列のMDN URLは見つからなかった。[試験資料](../apps/api/tests/support/mdn-edition-path-cases.js)に要約と全URLを保存した。版、適用日、二段の関係、訂正・権限変更は試験用に設定した。APIに明示的な経路と日付を与え、承認・版固定済みの根拠を返す判定を測った。モデル呼び出しは0回。

**简体中文。** 每种语言使用九页本地化 MDN 文档，三个系列各含一页概览及两页方法参考。27 个链接均以指定语言打开。在基准提交 `5e1b6f6` 的跟踪文本和 22 个 gzip 文件中，未找到这些系列的 MDN URL。[测试语料](../apps/api/tests/support/mdn-edition-path-cases.js)保留转述及全部出处地址。版本、生效日、两步关系及更正与权限变更均为试验设定。API 接收明确的路径和日期，以经过审核并固定版本的记录测试证据返回判定。模型调用为零。

| Paired scenario / 対比較のケース / 配对场景 | Single / 単独変更 / 单项变更 | Combined / 組み合わせ変更 / 组合变更 | Expected / 期待結果 / 预期 |
| --- | --- | --- | --- |
| Before transition / 切替前日 / 切换前一天 | Effective-date boundary / 適用日 / 生效日期 | Also correct the future terminal / 将来版の終点も訂正 / 同时更正未来版终点 | Earlier value and both pins / 前版の値・両引用 / 旧版值及双引用 |
| On transition / 切替当日 / 切换当日 | Effective-date boundary / 適用日 / 生效日期 | Also correct the earlier first hop / 前版の1段目も訂正 / 同时更正旧版第一步 | Current value and both pins / 現行版の値・両引用 / 当前版值及双引用 |
| After transition / 切替翌日 / 切换次日 | Effective-date boundary / 適用日 / 生效日期 | Also correct the earlier terminal / 前版の終点も訂正 / 同时更正旧版终点 | Current value and both pins / 現行版の値・両引用 / 当前版值及双引用 |
| First-hop correction / 1段目の訂正 / 第一步更正 | Correct in an established edition / 切替済みの版を訂正 / 更正已稳定的版本 | Boundary day and current first-hop correction / 切替当日に現行版の1段目を訂正 / 切换当日更正当前版第一步 | Abstain / 保留 / 暂缓 |
| Terminal correction / 終点の訂正 / 终点更正 | Correct in an established edition / 切替済みの版を訂正 / 更正已稳定的版本 | Day after transition and current terminal correction / 切替翌日に現行版の終点を訂正 / 切换次日更正当前版终点 | Abstain / 保留 / 暂缓 |
| Scope removal / 読取権限の縮小 / 移除读取权限 | Remove Source scope in established edition / 切替済みの版でSource権限を削除 / 在已稳定的版本移除 Source 权限 | Boundary day, current terminal correction and scope removal / 切替当日に現行版の終点を訂正し権限も削除 / 切换当日更正当前版终点并移除权限 | HTTP 403 |

## Results / 結果 / 结果

| Metric / 指標 / 指标 | Single / 単独変更 / 单项变更 | Combined / 組み合わせ変更 / 组合变更 |
| --- | ---: | ---: |
| Requests, 36 per language / 照会数、各言語36 / 请求数，每种语言 36 | 108 | 108 |
| Correct decision overall / 正しい判定 / 正确判定 | 108/108 | 108/108 |
| Exact value **and** both ordered citations on answerable queries / 回答可能な照会で値と経路順の両引用が一致 / 可答查询中正确值及有序双引用 | 54/54 | 54/54 |
| Citation precision / 引用適合率 / 引用精确率 | 108/108 | 108/108 |
| Abstention precision and recall / 保留の適合率・再現率 / 暂缓精确率与召回率 | 36/36 · 36/36 | 36/36 · 36/36 |
| Access denials with no data / データなしの取得拒否 / 无数据的权限拒绝 | 18/18 | 18/18 |
| Invalid returns with old index retained / 旧索引を保持した試行の無効な返却 / 保留旧索引时的无效返回 | 0/54 | 0/108 |
| Fixture setup + request time sum / 試験データ準備と照会時間の合計 / 试验数据准备与请求耗时总和 | 7.41 s | 7.87 s |
| Request time sum / 照会時間の合計 / 请求耗时总和 | 0.644 s | 0.830 s |
| Request p50 / p95 / 照会 p50・p95 / 请求 p50、p95 | 5.43 / 8.30 ms | 7.35 / 9.11 ms |

**English.** Two trials alternated arm order with fresh fixtures for every request. Each language had 18 correct values with both pins, 12 correct abstentions and six correct denials per arm. Corrections and removal of the API key's `sources:read` scope were committed after answer preparation and before the final database recheck. A probe confirmed the corresponding old index chunk was still present at the end of every mutation request. The exact-path endpoint reads authoritative records directly. The run found zero discrepancies in either arm and covered 108 mutated requests with a retained index chunk in the combined arm versus 54 in the single arm. The elapsed suite time was 18.96 s for both arms together, including fixture cleanup. Per-arm request timings include the injected writes and exclude setup, post-request probes and network transport. This measures structured paths over three MDN families with controlled changes.

**日本語。** 各照会で試験データを作り直し、二試行で両群の実行順を交互にした。各言語・各群で正答と両引用18件、正しい保留12件、正しい拒否6件だった。回答候補の用意後、最終DB再確認の前に、出典の訂正とAPIキーの `sources:read` 削除をコミットした。変更を加えた照会が終わるまで、対象の旧索引チャンクが残っていたことを確認した。根拠経路APIは正本Recordを直接読む。両群とも期待結果との差は0件で、旧索引が残った変更付きの照会は組み合わせ群108件、単独群54件だった。試験全体の実時間は後片付けも含め18.96秒。群別の照会時間には変更の書き込みを含み、データ準備・照会後の検証・ネットワーク通信は含めない。検証範囲は、変更を制御したMDN三系列の構造化経路。

**简体中文。** 每次请求重新创建试验数据，两轮交替执行两组。每种语言每组均有 18 次正确值及双引用、12 次正确暂缓和 6 次正确拒绝。更正出处与移除 API 密钥的 `sources:read` 权限均在准备候选答案后、最终数据库复查前提交。验证每条注入变更的请求结束时，对应旧索引分块仍然存在。精确证据路径接口直接读取权威记录。两组均与预期完全一致，保留旧索引且注入变更的请求在组合组为 108 次，在单项组为 54 次。两组运行总耗时为 18.96 秒，包含清理。单组请求耗时包括注入变更的写入，排除数据准备、请求后核验及网络传输。结果范围为三组 MDN 文档在受控变更下的结构化路径。

## Reproduce / 再現 / 复现

[Isolated PostgreSQL and Redis setup / 隔離PostgreSQLとRedisの準備 / 隔离 PostgreSQL 与 Redis 环境](g2-exact-path-api-2026-12-22.md#reproduce--再現--复现)

```sh
run_dir=$(mktemp -d)
RUN_INTEGRATION=1 RUN_G2_EDITION_PATH=1 G2_EDITION_PATH_OUTPUT="$run_dir/observations.jsonl" \
  bun test apps/api/tests/exact-path.integration.test.js experiments/verified-path-answer.test.js
```
