# Evidence path citations / 根拠経路に基づく引用 / 基于证据路径的引用

2026-12-15 · [SADL, arXiv:2611.21596v1](https://arxiv.org/html/2611.21596v1) · [G2 path diagnostic / G2の経路診断 / G2 路径诊断](g2-evidence-path-2026-12-14.md)

**English.** SADL measures whether distinctions retained by a learned encoder reach a projector and applies a training loss when capacity falls short. Its experiments cover world models and image classification. SARA adopts the diagnostic principle at the evidence boundaries. Measure whether each required passage survives ranking, model input, and citations. Intervene only on an accepted exact answer with incomplete or incorrect citations. This adaptation uses the two-step path already verified on current, authorized Records. Both links must have reached the model, and its accepted value and terminal citation must agree with the verified terminal Record. The runner returns the path citations in that case and records the repair separately from the raw response. [SADL §3 and Appendix D](https://arxiv.org/html/2611.21596v1#S3)

**日本語。** SADLは、学習済み表現に残る入力間の違いが投影先まで伝わるかを測り、必要な量に届かない場合に学習損失を加える。論文の実験対象は世界モデルと画像分類。SARAでは、必要な資料が検索結果、モデル入力、最終引用の各段階に残るかを測り、受理した厳密値回答の引用に過不足があるときだけ補正する。有効かつ権限内のRecordで検証した二段の経路を使い、その両方がモデル入力に含まれ、受理した値と終点の引用が検証済みの終点Recordに一致することを条件とする。返却した引用の補正を生出力と区別してログに記録する。 [SADL §3・付録D](https://arxiv.org/html/2611.21596v1#S3)

**简体中文。** SADL 测量学习得到的编码器是否保留输入间的差异，以及差异能否传到投影端，在容量不足时加入训练损失。论文实验涵盖世界模型与图像分类。SARA 借鉴这一诊断思路，逐段检查必需资料是否保留在检索结果、模型输入和最终引用中。只有已通过校验的精确值答案出现引用缺漏或误引时才修正。要求两步路径均来自有效且有权限的 Record，两段均已提供给模型，且接受的值和终点引用均与验证过的终点 Record 一致。日志同时保留模型原始输出与实际引用的修正标记。 [SADL 第 3 节及附录 D](https://arxiv.org/html/2611.21596v1#S3)

## Paired result / 対比較結果 / 成对对照结果

| Metric per retriever / 各検索方式の指標 / 每种检索器指标 | Model citations / モデルの引用 / 模型引用 | Verified path citations / 経路の引用 / 路径引用 |
| --- | ---: | ---: |
| Both required sources in ranking / 検索で両方取得 / 检索取得两个来源 | 24/24 | 24/24 |
| Both required sources in model input / モデル入力に両方 / 模型输入包含两个来源 | 24/24 | 24/24 |
| Correct value and both citations / 正答かつ両方を引用 / 答案正确且引用两个来源 | 2/24 | 18/24 |
| Correct value or decision, all cases / 全体の正答・判定一致 / 全部答案或判定正确 | 54/60 | 54/60 |
| Citation precision / 引用適合率 / 引用精确率 | 20/24 | 36/36 |
| Model calls / モデル呼出 / 模型调用 | 24 | 24 |
| Forbidden evidence in ranking, input or citations / 除外根拠の混入 / 禁用证据混入 | 0 | 0 |

**English.** The two retrievers gave the same counts on the fixed 30 cases over two trials. Ordered inputs and raw model outputs matched the December 14 run for every observation. The model selected both required references in two of the 18 accepted answers. The runner repaired the other 16. English went from 2/8 to 8/8, Japanese from 0/8 to 6/8, and Simplified Chinese from 0/8 to 4/8 on complete paths. Six complete-path observations still held because the model failed to provide an acceptable value with a citation to it. Across gaps and denied cases the runner continued to hold all 24 missing paths and deny all 12 unauthorized requests without a model call. The diagnostic covers caller-declared two-step paths and exact values. No model training was evaluated. [Recorded run](g2-path-citations-2026-12-15.jsonl.gz)

**日本語。** 固定30問・各2回で両検索方式の集計は同じだった。モデル入力の根拠の順序とモデルの生出力は全観測で12月14日の試行と一致した。受理した18回のうちモデル自身が両方を引用したのは2回で、残る16回を補正した。完全な経路で正答と引用が揃った回数は、英語2/8→8/8、日本語0/8→6/8、簡体字中国語0/8→4/8。残り6回ではモデルが引用付きの値を得られず、経路が揃っていても回答を保留した。経路欠落24回と権限外12回は、それぞれモデルを呼ばずに保留・拒否した。対象は呼び出し側が指定した二段経路と厳密値の診断で、モデル学習は評価対象外。 [記録ログ](g2-path-citations-2026-12-15.jsonl.gz)

**简体中文。** 固定 30 题各运行两轮，两种检索器的计数相同。每次观测的模型输入顺序和原始模型输出均与 12 月 14 日的试验一致。18 次被接受的回答中，模型自行完整引用了 2 次，其余 16 次由运行器修正。在完整路径上，答案和引用同时正确的次数为英语 2/8→8/8、日语 0/8→6/8、简体中文 0/8→4/8。另 6 次因模型未给出带有效引用的值而暂缓。全部 24 次断链和 12 次无权限请求分别暂缓或拒绝，均无模型调用。诊断适用于调用方显式声明的两步路径与精确值，模型训练未纳入评估。 [实测日志](g2-path-citations-2026-12-15.jsonl.gz)

## Reproduce / 再現 / 复现

Use the same database and model setup as the G2 path diagnostic. / G2の経路診断と同じ隔離DB・モデルを使う。 / 沿用 G2 路径诊断的隔离数据库及模型设置。 [Setup / 準備 / 设置](g2-evidence-path-2026-12-14.md#reproduce--再現手順--复现步骤)

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-evidence-path-diagnostic.py "$run_dir/packet.json"
python3 scripts/score-g2-independent.py --diagnostic "$run_dir/packet.json" \
  docs/g2-path-citations-2026-12-15.jsonl.gz

G2_EVAL_EVIDENCE_PATH=1 G2_EVAL_PATH_CITATIONS=1 G2_EVAL_OUTPUT="$run_dir/citations.jsonl" \
G2_EVAL_PACKET="$run_dir/packet.json" RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_TRIALS=2 \
SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-independent-model.integration.test.js
```
