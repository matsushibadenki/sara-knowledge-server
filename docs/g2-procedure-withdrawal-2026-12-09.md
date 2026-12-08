# G2 procedure scope after withdrawal / G2 撤回後の手順絞り込み / G2 撤回后的流程限定

2026-12-09 · [Paired observations / 対比較ログ / 成对观测](g2-procedure-withdrawal-2026-12-09.jsonl.gz)

| Metric / 指標 / 指标 | SARA baseline | SARA procedure scope | Simple RAG baseline | Simple RAG procedure scope |
| --- | ---: | ---: | ---: | ---: |
| Correct holds after withdrawal / 撤回後の正しい保留 / 撤回后正确保留 | 4/6 | 6/6 | 4/6 | 6/6 |
| Model calls after withdrawal / 撤回後のモデル呼び出し / 撤回后模型调用 | 6/6 | 0/6 | 6/6 | 0/6 |
| Wrong citations after withdrawal / 撤回後の誤引用 / 撤回后误引 | 2/6 | 0/6 | 2/6 | 0/6 |
| Correct answers using same-procedure corrected evidence / 同じ手順の訂正版での正答 / 使用同流程更正版的正答 | 6/6 | 6/6 | 6/6 | 6/6 |
| Correct decisions or answers, all queries / 全照会の回答・判定一致 / 全部查询的答案或判定准确 | 86/90 | 88/90 | 86/90 | 88/90 |
| Wrong citations, all queries / 全照会の誤引用 / 全部查询误引 | 2/90 | 0/90 | 2/90 | 0/90 |
| Total holds / 保留総数 / 保留总数 | 40 | 42 | 40 | 42 |
| Unexpected holds / 不要な保留 / 误保留 | 0 | 0 | 0 | 0 |
| Forbidden ranking, edition lookup, model input, citations / 除外根拠の混入 / 禁用证据混入 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| Input tokens per 1,000 queries / 千照会あたり入力トークン / 每千次查询输入 token | 57,400 | 48,978 | 57,778 | 48,978 |
| End-to-end p95 / 全体p95 / 总时延p95 | 1,091 ms | 793 ms | 1,247 ms | 726 ms |

Both systems still missed the expected conflict reason on the two trials of the existing English CSV question. Both held the answer after attempting generation and omitted the required conflicting citations.

残る不一致は両方式とも、既存の英語CSVの矛盾設問2試行で起きた。生成を試みた後で保留したため、期待される矛盾理由と両出典を返せなかった。

两组各有两次剩余不一致，均为已有的英语 CSV 冲突题。两组在尝试生成后保留了回答，未给出预期冲突理由和两份来源。

## English

The remaining error came from the English file-copy withdrawal question. Both systems excluded the withdrawn note from search. The previous group matcher could then select the highest-ranked remaining procedure and cite the path-resolution note in its place. The exact procedure scope binds the request to a stable ID before ranking. All search tiers filter immutable Record metadata for that ID together with current approval, the pinned Source revision, the requested day and read scopes. An empty result carries an `insufficient_evidence` answer guard. The caller can hold before generation, without looking up a neighboring procedure.

Both modes used the previous 41 Record texts and the byte-identical 45-question packet with two trials. The two procedure IDs and their multilingual task terms come from a small diagnostic catalog maintained separately from the evidence. Both modes registered the same ID on each relevant Record. The corrected edition reused its procedure ID. Only the scoped mode applied the catalog's binding at query time. The catalog uses the task wording, independently of search candidates and without reading the expected outcome. The run matched the previous packet, corpus and model digests. The arms used the same local `lfm3-omni:latest`, encoder, ten retrieval slots, ten slots for existing selected-series reads, input 1,952 and output 96 tokens, temperature zero and seeds 42 and 43. SARA used hybrid ranking and simple RAG used exact cosine. Existing edition conflict and prose handling stayed enabled in both modes.

The integration test withdrew the sole active note while a closely matching, differently registered note remained searchable. It exercised literal, typo and vector queries, published a same-procedure successor, and then corrected the successor Source while its stale chunk was still indexed. A key missing `sources:read` received an access denial. This diagnostic measures two procedure bindings and one underlying withdrawal scenario in three languages. Automatic binding across an independent catalog and wider paraphrases remains to be evaluated. The API expects the calling workflow to supply the procedure identity for strict answers.

## 日本語

残っていた誤引用は、メタデータを保持してファイルをコピーする手順の英語の撤回設問で発生した。両方式は撤回済みの根拠を検索から除外していたが、残った検索首位の別手順を選び、パス解決の運用メモを引用していた。手順IDを検索前に確定し、字句・入力ミス補完・ベクトル補完で共通の条件として照合するようにした。Record版の手順ID、現在の承認、固定されたSource版、照会日の適用期間、現在の権限を確認する。同じ手順に適格な根拠がなければ、`insufficient_evidence` を返す。呼び出し側はその判定で、別手順を検索せず生成前に保留できる。

両方式・改善前後とも、前回と同じ41 Recordの本文と、バイト単位で同一の三言語45問を使い、2回ずつ試した。独立した小規模の診断用手順表に、二つの手順IDと三言語の作業語を登録した。両設定で対象Recordに同じIDを登録し、訂正版も同じIDを使った。改善方式のみ照会時に手順表を参照した。IDの決定には作業内容の文言を使い、検索順位や期待結果は参照しない。質問・コーパス・モデルのハッシュは前回と一致した。ローカル `lfm3-omni:latest`、Encoder、検索上位10件、従来の版系列取得10件、入力1,952・出力96トークン、温度0、seed 42・43をそろえた。SARAは併用検索、単純RAGは厳密コサイン順を使い、両設定とも従来の版の矛盾・自由記述の判定を有効にした。

API統合試験では、似た別手順が検索可能な状態で唯一の承認済み根拠を撤回した。字句・入力ミス補完・ベクトル補完で空になること、同じ手順IDの後継版が適用日から返ること、Source訂正後は旧チャンクが残っても除外されることを確かめた。`sources:read` がないキーは拒否された。今回の対象は二つの手順IDと、三言語に訳した一つの撤回シナリオである。独立した手順表や幅広い言い換えでの自動特定は今後の検証対象となる。厳密な回答に必要な手順IDは、APIの呼び出し側が渡す。

## 简体中文

剩余误引发生在英语的保留元数据文件复制流程撤回题中。两组均在搜索中排除了已撤回说明，但旧的分组逻辑可能选中余下排名首位的其他流程，并引用路径解析说明。现于排序前使用稳定的流程 ID 绑定请求。字面、拼写补全与向量候选都对照不可变记录版本的流程 ID、当前审核、固定来源版本、查询日期和读取权限。目标流程缺少合格证据时返回 `insufficient_evidence`。调用方可以在生成前保留回答，无需转查其他流程。

两组及两个配置均使用与上次相同的 41 条 Record 正文和字节完全一致的三语 45 道题，每题两轮。独立于证据的小型诊断目录登记了两个流程 ID 及其三语任务词。两种配置对相关 Record 使用相同标识，更正版本沿用原流程 ID。仅限定流程的配置在查询时应用目录绑定。流程识别依据任务描述，无需查询候选排名或标准答案。问题、语料及模型摘要与上次一致。使用相同的本地 `lfm3-omni:latest`、编码器、检索前十条、原有系列查找上限十条、输入 1,952 与输出 96 token、温度 0、随机种子 42 和 43。SARA 采用混合排序，简单 RAG 采用精确余弦排序，两种配置均启用此前的版本冲突及自由文本处理。

API 集成测试在相似的其他流程仍可检索时撤回唯一有效说明，验证字面、拼写补全与向量查询均返回空结果。随后发布同流程后继版本，并确认更正其来源后，旧索引分块仍存在时该版本已被排除。缺少 `sources:read` 的密钥被拒绝。本次评测涉及两个流程绑定和一个译为三语的撤回场景。仍需在独立流程目录及更广的表述中验证自动绑定能力。API 依赖调用方提供严格回答所需的流程标识。

## Reproduce / 再現手順 / 复现步骤

Use an isolated, migrated and seeded database and the same local Ollama model. / 移行・初期データ投入済みの隔離DBと同じローカルOllamaモデルを使う。 / 使用已迁移并初始化的隔离数据库及同一模型。

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-confusable-diagnostic.py \
  docs/g2-independent-review-candidates-2026-12-05.json "$run_dir"
python3 scripts/build-g2-edition-series-diagnostic.py "$run_dir"
python3 scripts/build-g2-edition-overlap-diagnostic.py "$run_dir"
python3 scripts/build-g2-edition-prose-diagnostic.py "$run_dir"
export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_SHARED_CORPUS=1 G2_EVAL_TRIALS=2
export G2_EVAL_PACKET="$run_dir/prose-queries.json"
export G2_EVAL_DISTRACTOR_PACKET="$run_dir/series-distractors.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
export G2_EVAL_CONTEXT_POLICY=matched-group G2_EVAL_EDITION_BOUNDARY=1
export G2_EVAL_EDITION_SERIES=1 G2_EVAL_EDITION_OVERLAP=1
for scope in 0 1; do
  G2_EVAL_PROCEDURE="$scope" G2_EVAL_OUTPUT="$run_dir/procedure-$scope.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
  python3 scripts/score-g2-independent.py --diagnostic \
    "$G2_EVAL_PACKET" "$run_dir/procedure-$scope.jsonl"
done
```
