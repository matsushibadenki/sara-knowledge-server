# G2 real-model runner / G2実モデル比較ランナー / G2 真实模型对照运行器

2026-12-08 · [Paired observations / 対比較ログ / 成对观测](g2-independent-model-diagnostic-2026-12-08.jsonl)

| Metric / 指標 / 指标 | SARA | Simple RAG / 単純RAG / 简单 RAG |
| --- | ---: | ---: |
| Exact decision and answer / 判定・回答一致 / 判定与答案准确 | 34/36 | 34/36 |
| Exact citations / 引用一致 / 引用准确 | 34/36 | 34/36 |
| Recall@10 and nDCG@10 / 各順位指標 / 两项排名指标（24 applicable / 対象 / 适用） | 1.00 / 1.00 | 1.00 / 1.00 |
| Excluded evidence in ranking, model input, final citations / 除外対象の混入 / 禁用证据混入 | 0 / 0 / 0 | 0 / 0 / 0 |
| Queries calling the model / モデルを呼んだ照会 / 调用模型的查询 | 18/36 | 18/36 |
| Retrieval p50 / p95 | 28 / 160 ms | 4 / 147 ms |
| End-to-end p50 / p95 | 203 / 769 ms | 178 / 893 ms |
| Input / output tokens per 1,000 queries / 1,000照会あたり / 每千次查询 | 62,944 / 7,111 | 62,944 / 7,111 |

**English.** The runner used the same persisted case corpus, encoder and local `lfm3-omni:latest` digest in both arms. Settings were a maximum of 10 retrieved Records, 2,048 context tokens with a 1,952-token input budget and 96 output tokens, temperature 0, and seeds 42 and 43. SARA called the confirmed hybrid API. Simple RAG ranked eligible chunks by exact pgvector cosine in the same DB and applied the matching current-version, approval and effective-day predicates. The restricted API key lacked Sources read access. The baseline applied that same denial before querying the database. Both arms shared the answer guard and grounded output validator to isolate the retrieval comparison. Invalidated and withdrawn chunks remained indexed. The runner checked observed Record version IDs and Source revisions before forming model input.

**日本語。** 両方式で同じ試験用コーパス、Encoder、ローカルの `lfm3-omni:latest` の同一ダイジェストを使った。検索上限10件、コンテキスト2,048トークン（入力上限1,952、出力上限96）、温度0、seedは42と43。SARAは確定併用検索APIを使用。単純RAGは同じDBの適格チャンクをpgvectorの厳密コサインで並べ、現行版・承認・適用日を同じ条件で確認した。権限試験ではSource読取権限のないAPIキーを使い、対照側もDB照会前に同じ拒否条件を適用した。検索の差を比較するため、回答保留と出力の根拠照合は共通にした。訂正・撤回された根拠のチャンクが索引に残ることを確認し、モデル入力を作る前に実際のRecord版IDとSource版を検査した。

**简体中文。** 两种方式使用同一测试语料、编码器和同一摘要的本地 `lfm3-omni:latest`。检索上限 10 条，窗口 2,048 token（输入上限 1,952，输出上限 96），温度 0，种子为 42 和 43。SARA 调用已确认的混合检索 API。简单 RAG 对同库合格分块按 pgvector 精确余弦排序，检查同等的当前版本、批准与生效日条件。权限测试的 API 密钥缺少来源读取权限，对照组在数据库查询前执行相同拒绝。两组共用暂缓判定与输出证据核对，便于比较检索方式。确认失效和撤回分块仍在索引中，并在构造模型输入前检查实际 Record 版本 ID 与 Source 版本。

**English.** The diagnostic used one question per language and scenario from six official-manual families, with two trials (18 cases, 36 pairs). Each case uses a small isolated corpus of cited paraphrases and simulated operational state. Both arms abstained on the same English lookup in both trials, although its citation was retrieved. The log retains served answers and structured evidence. Unapproved candidates cannot enter formal scoring. The full approved set, cross-document retrieval, monetary cost and human operating time remain to be measured.

**日本語。** 診断は公式マニュアル6系列から各言語・分類1問を選び、18問を2試行した（36組）。各問のコーパスは、出典の要約と仮想運用状態を使う少数のRecordで隔離した。両方式とも、出典を検索できた同じ英語の通常照会で2回とも回答を保留した。ログに残すのは提供した回答と構造化根拠。未承認候補は正式採点の対象外であり、承認済み全件での比較、横断検索、金額と人手工数の実測は残る。

**简体中文。** 诊断从六个官方手册系列中按语言和场景各选一题，18 题各运行两轮，共 36 对。每题使用隔离的小型语料，其中包含来源释义与模拟操作状态。两组在同一个英语普通查询中均检索到了来源，但两轮都暂缓回答。日志保留所提供的回答和结构化证据。未获批准的候选不可用于正式评分，仍需测量全量获批题、跨文档检索、金额和人工工时。

## Reproduction / 再現手順 / 复现步骤

Use a disposable, migrated and seeded SARA database and a local Ollama instance with the model installed. Set the API fixture environment (`DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
移行・初期データ投入済みの隔離DBと、モデルを用意したローカルOllamaを使用する。API試験用環境変数を設定する。
使用已迁移并初始化的隔离数据库，以及装有模型的本地 Ollama。设置 API 测试环境变量。

```sh
python3 - <<'PY'
from pathlib import Path
import json
packet = json.loads(Path("docs/g2-independent-review-candidates-2026-12-05.json").read_text())
modules = dict(zip(("correction", "withdrawal", "conflict", "temporal", "access", "lookup"),
                   ("pathlib", "shutil", "csv", "configparser", "argparse", "json")))
first = {}
for case in packet["cases"]:
    if case["source_family"] == f'python312:{modules[case["scenario"]]}':
        first.setdefault((case["language"], case["scenario"]), case)
packet["cases"] = list(first.values())
Path("/tmp/sara-g2-independent-diagnostic.json").write_text(
    json.dumps(packet, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY

RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_TRIALS=2 \
  G2_EVAL_PACKET=/tmp/sara-g2-independent-diagnostic.json \
  G2_EVAL_OUTPUT=/tmp/sara-g2-independent-diagnostic-pairs.jsonl \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 \
  SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-independent-model.integration.test.js

python3 scripts/score-g2-independent.py --diagnostic \
  /tmp/sara-g2-independent-diagnostic.json /tmp/sara-g2-independent-diagnostic-pairs.jsonl
```

For the formal run, use a `freeze-heldout` export for `G2_EVAL_PACKET`, omit `G2_EVAL_DIAGNOSTIC` and `--diagnostic`, and choose a new output path.
正式比較では `freeze-heldout` の出力を `G2_EVAL_PACKET` に指定し、診断用の環境変数とフラグを外して、新しい出力先を指定する。
正式比较使用 `freeze-heldout` 的输出作为 `G2_EVAL_PACKET`，移除诊断环境变量和标志，并选择新的输出路径。
