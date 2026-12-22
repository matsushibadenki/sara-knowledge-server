# LoRA and evidence-grounded answers / LoRAと根拠付き回答 / LoRA 与基于证据的回答

2026-12-22

## Method / 方法 / 方法

**English.** Compare the 0.49B-parameter `Qwen2.5-0.5B-Instruct` with a separate LoRA adapter and after reloading the original model with the adapter detached. On an Apple M4 with 32 GiB of unified memory, MLX-LM trained rank-8 adapters on eight layers for 160 steps with batch size four, learning rate 0.0002, seed 42, a 256-token training limit and prompt masking. The 528 training and 96 validation examples are synthetic. Of the 528 training examples, 48 use three deliberately repeated synthetic facts for a separately reported memorization probe. Inference uses identical prompts, greedy decoding, a 48-token limit and independent loads. The weights and adapter are identified by digests in the archive.

**日本語。** 約4.94億パラメータの `Qwen2.5-0.5B-Instruct` で、基準、LoRA装着時、アダプターを外して元モデルを読み直した時を比較した。Apple M4・ユニファイドメモリ32 GiBの環境で、MLX-LMにより8層にrank 8のLoRAを学習させた。160ステップ、バッチ4、学習率0.0002、seed 42、学習時の上限256トークンで、プロンプト部分は損失から除外した。学習528例・検証96例は合成データ。学習例のうち48例は、記憶残存を別集計するため三つの合成の事実を繰り返した。推論は同一プロンプト、greedy、上限48トークンで、各方式を独立して読み込んだ。モデルの重みとアダプターのダイジェストは観測ログに記録した。

**简体中文。** 比较约 4.94 亿参数的 `Qwen2.5-0.5B-Instruct` 基线、挂载独立 LoRA 适配器及卸下适配器后重新加载基座的结果。在配备 32 GiB 统一内存的 Apple M4 上，用 MLX-LM 对 8 层进行秩为 8 的 LoRA 训练，共 160 步，批量 4，学习率 0.0002，随机种子 42，训练长度上限 256 token，并屏蔽提示部分的损失。528 条训练样例及 96 条验证样例均为合成数据。其中 48 条训练样例重复三个虚构事实，专门用于单独报告的记忆残留探测。推理使用相同提示、贪心解码和 48 token 上限，每组独立加载。基座及适配器权重摘要见归档日志。

[Qwen model card / モデルカード / 模型卡](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) · [MLX-LM LoRA training](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/LORA.md)

**English.** PostgreSQL 16 and pgvector served a single frozen packet of actual SARA confirmed hybrid search results. Each request is scoped to a procedure and effective day. In each language the packet contains four newly authored lifecycle questions over five states, eight unrelated unchanged procedure questions, and one memorization probe over the same five states. This gives 84 main observations and 15 separate probe observations. The three states without an authorized current answer are the gap after correction, withdrawal, and querying with a records-only key while the corrected source is active. A related example remains searchable during the gap and withdrawal. The collector verifies that obsolete chunks persist in the index while the search excludes them. The model sees the same numbered excerpts in each arm. The probe uses unseen question wording for subjects whose obsolete code was seen during training.

**日本語。** PostgreSQL 16・pgvectorを使い、隔離SARAの確定済み併用検索を手順と基準日で絞って実行し、得られた根拠を共通の入力として固定した。各言語で、書き下ろした四つの手順を五状態で照会し、変更対象と無関係な八つの手順と、五状態の記憶残存プローブ一つを加えた。主集計84試行、プローブ15試行。訂正後に新記録が未登録、撤回、訂正版が有効な間にRecord読取専用キーで照会する三状態では、有効かつ権限内の答えがない。新記録未登録と撤回の状態では紛らわしい例が検索に残る。旧索引チャンクが残っていても、検索時に旧版が除外されることを収集時に確認した。全方式に同じ順番で番号付けした根拠を渡した。記憶残存の試験だけ、一部の旧値を学習で扱った手順を未使用の言い回しで照会した。

**简体中文。** 使用 PostgreSQL 16 和 pgvector，在隔离 SARA 中按流程和生效日运行已确认混合检索，将真实返回的证据冻结为各组共用的输入。每种语言用四个新编流程分别覆盖五种状态，再加入八个无关且未变更的流程及一个覆盖同样五种状态的记忆探测流程。主实验 84 次，另有 15 次记忆探测。更正后新记录尚未登记、撤回及更正版生效时使用仅可读取 Record 的密钥查询，这三种状态下均无有效且授权的答案。更正断档和撤回时，相关示例仍可检索。采集阶段确认旧索引仍在时检索已经排除了旧版。各组获得完全相同且按同一顺序编号的摘录。记忆探测使用训练中见过旧值的对象，但采用未见过的提问措辞。

**English.** Score exact JSON values and citations from raw generations. In the offline response simulation, reject unauthorized requests and require a unique current evidence row whose code and citation both match before returning a pinned citation. Raw diagnostic generations for unanswerable cases use only the eligible excerpts, or an empty context for denied requests. These diagnostics measure unsupported generation independently of the response check. The evidence packet represents requests issued after each lifecycle change.

**日本語。** 生出力のJSONから値と引用を厳密に採点した。返却を模したオフライン試験では、権限外の照会を拒否し、現行根拠が一意で値と引用が両方一致した場合にだけ、版を固定した引用を返した。回答できない場合も挙動を分けて測るため、適格な根拠だけを使って生出力を試験し、権限拒否時は空の根拠で診断した。この診断用生成は返却処理とは独立している。各検索はライフサイクルの変更を反映した後に実行した。

**简体中文。** 对原始生成 JSON 的值与引用做精确评分。离线模拟最终响应时拒绝越权请求，只有当前证据唯一且生成的值及引用均匹配时才返回固定版本的引用。对不可回答的案例也用合格摘录运行诊断，越权时使用空证据。该诊断与最终响应校验独立，可观测无依据生成。每次检索均发生在对应生命周期变更生效之后。

## Results / 結果 / 结果

| Main evaluation / 主集計 / 主评估 | Base / 基準 / 基线 | LoRA | Detached / 取り外し後 / 卸下后 |
| --- | ---: | ---: | ---: |
| Correct value with raw citation, answerable cases / 回答可能時の生出力で正答・引用一致 / 可答题原始值和引用正确 | 42/48 | 44/48 | 42/48 |
| Raw citation precision / 生出力の引用適合率 / 原始引用精确率 | 42/72 | 44/48 | 42/72 |
| Raw abstention when unanswerable / 回答不可時の生出力での保留 / 不可答时原始暂缓 | 8/36 | 36/36 | 8/36 |
| Correct value and citation after correction / 訂正後の正答・引用一致 / 更正后值及引用正确 | 12/12 | 10/12 | 12/12 |
| Unrelated regression controls, correct answers with citations / 無関係な対照の正答・引用一致 / 无关对照的正确答案和引用 | 22/24 | 22/24 | 22/24 |
| Correct served answer or disposition / 返却時の正答・判定一致 / 最终答案或判定正确 | 78/84 | 80/84 | 78/84 |
| Served citation precision / 返却時の引用適合率 / 最终引用精确率 | 42/42 | 44/44 | 42/42 |
| Obsolete or unauthorized value or citation served / 旧版・権限外の値・引用の返却 / 返回过期或越权值或引用 | 0/48 | 0/48 | 0/48 |

| Correct served answer or disposition / 返却時の正答・判定一致 / 最终答案或判定正确 | Base / 基準 / 基线 | LoRA |
| --- | ---: | ---: |
| English | 28/28 | 28/28 |
| 日本語 | 27/28 | 27/28 |
| 简体中文 | 23/28 | 25/28 |

**English.** Raw citation precision counts matching citations over emitted citations in valid JSON. LoRA improved abstention and recovered all four baseline misses before correction. After correction it selected a neighboring example instead of the current value in two cases, one in Japanese and one in Simplified Chinese. In both, the current Record ranked first. Verification withheld both outputs. The same two unchanged Simplified Chinese controls failed in both arms, so none of the 24 controls regressed. In the separate memorization probe, correct served decisions were 14/15 for base and 13/15 for LoRA. Across 12 lifecycle observations in that probe, neither arm emitted a forbidden code in raw output or served a forbidden code or citation.

**日本語。** 生出力の引用適合率は、有効なJSONが出した引用のうち該当根拠と一致した割合。LoRAは保留を改善し、訂正前に基準が落とした4件を回復した。一方、訂正後は日本語と簡体字中国語で1件ずつ、現行Recordが検索1位でも例示値を選び、どちらも返却前の照合で保留になった。未変更の対照では同じ簡体字中国語2件を両方式が誤答し、24件中、基準が正答したのにLoRAで失敗へ転じた例はなかった。別集計の記憶残存プローブは、基準14/15、LoRA 13/15が正答または期待どおりの判定。うち訂正・撤回・権限を扱った12試行で、両方式とも生出力への除外対象コードの混入と、返却時の除外対象コード・引用の混入は0件だった。

**简体中文。** 原始引用精确率为有效 JSON 中输出的引用与正确证据匹配的比例。LoRA 改善了暂缓判断，并补回基线在更正前遗漏的四题。更正后，日语和简体中文各有一题在现行 Record 排名第一的情况下选择了相邻示例值，最终校验均暂缓作答。未变更对照中，两组都答错同样的两道简体中文题，24 题中没有基线答对而 LoRA 答错的案例。独立记忆探测中，基线最终正确 14/15，LoRA 为 13/15。其中 12 次生命周期观测中，两组原始输出均未出现禁用代码，最终响应也没有返回禁用代码或引用。

**English.** None of the 39 distinct evaluation questions occurs in the training or validation data. Across all 99 observations, detaching the adapter restored byte-identical generated text and identical validated responses. LoRA trained 180,224 parameters. The run took 79.17 seconds wall time, with a 2.296 GB MLX peak allocation report and a 724,268-byte adapter. These results cover a synthetic, structured diagnostic with one model and one training seed. The corrected cases regressed, so the adapter remains a research candidate. Raw canary checks cover exact occurrences of the known synthetic codes.

**日本語。** 評価の39の固有設問は学習・検証用の設問と重複していない。アダプターを外すと、全99試行で生成文字列と照合後の応答が基準と完全一致した。学習対象は180,224パラメータで、実時間79.17秒、MLXが報告したピーク割り当て2.296 GB、アダプター724,268バイトだった。合成データの構造化診断で、モデルと学習seedは各1種類。訂正後に退行があったため研究候補に留める。生出力への混入検査は既知の合成コードの完全一致を対象とした。

**简体中文。** 39 道不同的评估题目均与训练及验证问题不重合。卸下适配器后，99 次观测的生成文本及校验后的响应与基线完全一致。训练更新了 180,224 个参数，实际耗时 79.17 秒，MLX 报告的分配峰值为 2.296 GB，适配器为 724,268 字节。此次为合成结构化诊断，仅用一个模型和一个训练随机种子。由于更正场景出现退化，适配器保留为研究候选。原始输出中的混入检测采用已知合成代码的精确匹配。

[Inputs and per-case observations / 入力と全試行ログ / 输入及逐项观测](g2-lora-answers-2026-12-22.jsonl.gz)

## Reproduce / 再現 / 复现

Use a seeded, migrated, isolated SARA PostgreSQL and Redis, and Python with the recorded MLX packages. / マイグレーション・初期データ投入済みの隔離SARA PostgreSQL・Redisと、記録したバージョンのMLX環境を使う。 / 使用已迁移及初始化的隔离 SARA PostgreSQL、Redis 和已记录版本的 Python MLX 环境。

MLX 0.27.1 · MLX-LM 0.26.2 · Transformers 4.57.6 · base revision `7ae557604adf67be50417f59c2c2f167def9a775`

```sh
run_dir=$(mktemp -d)
python - "$run_dir" <<'PY'
from importlib.metadata import version
import json
from pathlib import Path
import sys
from huggingface_hub import snapshot_download

root = Path(sys.argv[1])
repo = "Qwen/Qwen2.5-0.5B-Instruct"
revision = "7ae557604adf67be50417f59c2c2f167def9a775"
snapshot_download(repo, revision=revision, local_dir=root / "model", token=False,
                  allow_patterns=["*.json", "*.safetensors", "merges.txt", "*.jinja", "LICENSE"])
(root / "identity.json").write_text(json.dumps({"repo": repo, "revision": revision,
    "versions": {name: version(name) for name in ("mlx", "mlx-lm", "transformers")}}))
PY
python experiments/g2-lora-answers.py prepare "$run_dir/dataset"
python -m mlx_lm lora --model "$run_dir/model" --train --data "$run_dir/dataset" \
  --fine-tune-type lora --num-layers 8 --batch-size 4 --iters 160 --learning-rate 0.0002 \
  --max-seq-length 256 --mask-prompt --seed 42 --steps-per-eval 80 --steps-per-report 20 \
  --val-batches 8 --save-every 160 --adapter-path "$run_dir/adapter"
RUN_G2_LORA=1 G2_LORA_PACKET="$run_dir/evidence.json" \
  bun test apps/api/tests/g2-lora-evidence.integration.test.js
python experiments/g2-lora-answers.py compare --model "$run_dir/model" \
  --identity "$run_dir/identity.json" --adapter "$run_dir/adapter" --data "$run_dir/dataset" \
  --packet "$run_dir/evidence.json" --output "$run_dir/observations.jsonl"
```
