# G2 CSV conflict outside the initial ranking / G2 CSV反証の順位外取得 / G2 找回排名之外的 CSV 反证

2026-12-09 · [Paired observations / 対比較ログ / 成对观测](g2-csv-conflict-2026-12-09.jsonl.gz)

| Metric / 指標 / 指标 | SARA baseline | SARA procedure preflight | Simple RAG baseline | Simple RAG procedure preflight |
| --- | ---: | ---: | ---: | ---: |
| English CSV held with both sources and zero model calls / 英語CSVの両出典付き無生成保留 / 英语 CSV 双来源保留且零模型调用 | 0/2 | 2/2 | 0/2 | 2/2 |
| Trilingual CSV held with both sources and zero model calls / 三言語CSVの両出典付き無生成保留 / 三语 CSV 双来源保留且零模型调用 | 4/6 | 6/6 | 4/6 | 6/6 |
| Correct answers or decisions, all queries / 全照会の回答・判定一致 / 全部查询的答案或判定准确 | 88/90 | 90/90 | 88/90 | 90/90 |
| Correct holds with both conflicting sources and zero model calls, all conflict cases / 全矛盾照会の両出典付き無生成保留 / 全部冲突题的双来源保留且零模型调用 | 28/30 | 30/30 | 28/30 | 30/30 |
| Wrong citations / 誤引用 / 误引 | 0/90 | 0/90 | 0/90 | 0/90 |
| Holds, including omitted citations / 引用不足を含む全保留 / 含缺失引用的全部保留 | 42 | 42 | 42 | 42 |
| Unexpected holds / 不要な保留 / 误保留 | 0 | 0 | 0 | 0 |
| Model calls, all queries / 全照会のモデル呼び出し / 全部查询的模型调用 | 38 | 36 | 38 | 36 |
| Forbidden evidence in ranking, direct lookup, model input, citations / 除外根拠の混入 / 禁用证据混入 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| End-to-end p95 / 全体p95 / 总时延p95 | 802 ms | 712 ms | 767 ms | 707 ms |

## English

The English CSV question selected the correct procedure, but the opposing Record was outside the top ten in both retrievers and both trials. The selected group therefore contained one source in the baseline, which invoked the model and held without both citations. The improved path used the procedure identifier carried by the selected Record to read effective Records directly before generation. In the English rerun, the opposing Record was again absent from the initial top ten and appeared in the direct read. Reviewed single-valued assertions identified the disagreement, so the guard held and returned the two pinned sources.

Both configurations registered the same procedure identifier and the two reviewed API choices for the CSV fixture. It represents two equally applicable simulated operating notes claiming different APIs for the same workflow. The underlying manual entries describe reading and writing operations. Retrieval used the unchanged 41 Record texts and byte-identical 45-question packet in two trials. The run matched the previous corpus, packet and model digests, local `lfm3-omni:latest`, `char-ngram-hash/1`, top ten retrieval, up to ten direct evidence Records, 1,952 input and 96 output tokens, temperature zero, and seeds 42 and 43. SARA ranked with confirmed hybrid search. Simple RAG ranked by exact cosine. Both used the same bounded preflight and guard when enabled.

The API test recovered a valid opposing Record without an index chunk. It excluded a corrected and a withdrawn Record even with stale chunks present, rejected a key lacking Source read permission, and held on an incomplete one-Record page. This is a fixed-set diagnostic with registered identifiers and reviewed assertions. Independent human-approved data and wider language and procedure coverage remain open.

## 日本語

英語CSVの設問では、正しい手順が選ばれたものの、反証Recordは両方式の両試行で検索上位10件から外れていた。そのため従来方式は一方の出典だけをモデルに渡し、保留後も必要な両出典を返せなかった。改善方式は選んだRecordの手順IDで有効な根拠を生成前に直接取得する。英語の再試験でも反証は初回検索に入らなかったが、手順IDによる照会から取得できた。単一値を取る項目についてレビュー済みの記録が食い違っていると判定し、モデルを呼ばずに固定された両出典を返した。

両設定で、CSV評価用の二つの版に同じ手順IDと、それぞれのレビュー済みAPI指定を登録した。同じ作業に等しく適用される二つの模擬運用メモが、異なるAPIを指定する事例である。元のマニュアル項目はCSVの読み込みと書き込みをそれぞれ説明している。前回と同じ41 Recordの本文とバイト単位で同じ三言語45問を各2回使用した。コーパス・質問・モデルのハッシュが前回と一致し、ローカル `lfm3-omni:latest`、`char-ngram-hash/1`、検索上位10件、直接取得する根拠10件、入力1,952・出力96トークン、温度0、seed 42・43をそろえた。SARAは確定併用検索、単純RAGは厳密コサイン順で候補を取得し、改善後は両方式に同じ直接取得と生成前判定を適用した。

API試験では、索引未登録の有効な反証を取得できた。訂正・撤回済みの旧チャンクが索引に残る状態で両Recordを除外し、Sourceの読取権限がない鍵を拒否した。取得上限を1件にすると、根拠不足で保留した。今回の結果は、手順IDとレビュー済みの比較項目を登録した固定セットでの診断である。人手承認済みの独立データ、より幅広い言い回しや手順への適用は引き続き検証する。

## 简体中文

英语 CSV 题已选中正确流程，但在两组的两轮检索中，反对证据都没有进入前十。基线仅将一个来源交给模型，随后保留回答时也缺少所需的两个来源。改进方案从选中的 Record 取得流程 ID，在生成前直接读取有效记录。英语复测中，反对记录仍未进入初次检索前十，却在按流程直接查询时被找回。经审核的单值字段显示两种不同取值，系统无需调用模型即可保留回答，并给出两个已固定的来源。

两种配置均为 CSV 评测记录登记相同的流程 ID 及两个经审核的 API 指定。该场景模拟两份同等适用的操作说明对同一流程指定不同 API。原手册条目分别说明 CSV 的读取和写入。对照沿用 41 条 Record 正文与字节一致的三语 45 道题，每题重复两轮。语料、问题及模型摘要均与上次相同，两组使用相同的本地 `lfm3-omni:latest`、`char-ngram-hash/1`、初次检索十条、直接证据最多十条、输入上限 1,952 及输出上限 96 token、温度 0、随机种子 42 和 43。SARA 使用已确认混合排序，简单 RAG 使用精确余弦排序。改进方案在两组启用同样有上限的直接读取和生成前判定。

API 测试找回了一个尚未建立索引的有效反证。更正和撤回的旧分块仍在索引中时，两条记录均被排除。缺少来源读取权限的密钥被拒绝，上限导致只取得一条记录时按证据不足保留回答。本次结果来自注册了流程标识和已审核断言的固定诊断集。仍需使用人工批准的独立集，验证更广泛的说法和操作流程。

## Reproduce / 再現手順 / 复现步骤

Use the database and local model setup from the [procedure-withdrawal diagnostic](g2-procedure-withdrawal-2026-12-09.md#reproduce--再現手順--复现步骤), including the same diagnostic packets. / 同じ診断パケットと、[撤回診断と同じ隔離DB・ローカルモデルの設定](g2-procedure-withdrawal-2026-12-09.md#reproduce--再現手順--复现步骤)を使う。 / 使用[撤回诊断](g2-procedure-withdrawal-2026-12-09.md#reproduce--再現手順--复现步骤)的隔离数据库、本地模型与同一诊断包。

```sh
export G2_EVAL_PROCEDURE=1
for guard in 0 1; do
  G2_EVAL_PROCEDURE_GUARD="$guard" G2_EVAL_OUTPUT="$run_dir/csv-$guard.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
  python3 scripts/score-g2-independent.py --diagnostic \
    "$G2_EVAL_PACKET" "$run_dir/csv-$guard.jsonl"
done
```
