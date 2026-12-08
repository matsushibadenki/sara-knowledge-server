# G2 shared-corpus model comparison / G2の横断検索・実モデル比較 / G2 跨文档真实模型对照

2026-12-08 · [Paired observations, JSONL gzip / 対比較ログ / 成对观测](g2-independent-shared-2026-12-08.jsonl.gz)

| Metric / 指標 / 指标 | SARA | Simple RAG / 単純RAG / 简单 RAG |
| --- | ---: | ---: |
| Exact decision and answer / 判定・回答一致 / 判定与答案准确 | 45/66 | 42/66 |
| Exact citations / 引用一致 / 引用准确 | 45/66 | 42/66 |
| Recall@10 / nDCG@10 (54 applicable / 対象 / 适用) | 1.000 / 0.997 | 1.000 / 0.970 |
| Historical decision and answer / 時点質問の判定・回答一致 / 时点题判定与答案准确 | 8/18 | 6/18 |
| Other policy group ranked / 別の運用ケースが検索結果に出現 / 检索到其他策略组 | 58/66 | 60/66 |
| Other policy group cited / 別の運用ケースを引用 / 引用其他策略组 | 6/66 | 6/66 |
| Forbidden in ranking, model input and final citations / 除外対象の混入 / 禁用证据混入 | 0 / 0 / 0 | 0 / 0 / 0 |
| Queries calling the model / モデル呼び出し照会 / 调用模型的查询 | 52/66 | 54/66 |
| Retrieval p50 / p95 | 35 / 184 ms | 6 / 35 ms |
| End-to-end p50 / p95 | 441 / 2007 ms | 404 / 2159 ms |
| Input / output tokens per 1,000 queries / 1,000照会あたり / 每千次查询 | 286,515 / 12,864 | 356,758 / 13,106 |

**English.** The diagnostic used 33 questions (11 intents in three languages), two trials, and one shared corpus of 16 Records from seven manual families. Translations share the same Record and the model receives the requested-language paraphrase. Related but different commands include CSV reading, writing and header detection, and ZIP listing, metadata and opening. Historical cases query before, exactly on, and after the simulated edition switch. Both arms used the same PostgreSQL corpus, `char-ngram-hash/1`, local `lfm3-omni:latest` digest, top 10 retrieval, 1,952 input and 96 output tokens, temperature zero, and seeds 42 and 43. SARA used confirmed hybrid search; the baseline used exact cosine over the same eligible Records. Both used the same conflict guard on the policy group of the first retrieved Record and the same grounded output validator. Retrieval never received the gold policy-group ID.

**日本語。** 三言語11意図の33問を2試行し、公式マニュアル7系列由来の16 Recordを共通コーパスとして検索した。翻訳は同じRecordにまとめ、モデルには照会言語の要約を渡した。紛らわしい資料にはCSVの読み込み・書き込み・ヘッダー判定と、ZIPの一覧・メタデータ・読み込みを含めた。時点質問は仮想の版切替前・当日・後を含む。両方式で同じPostgreSQLコーパス、`char-ngram-hash/1`、ローカルの `lfm3-omni:latest` の同一ダイジェスト、検索上限10件、入力1,952・出力96トークン、温度0、seed 42・43を使用した。SARAは確定併用検索、対照は同じ適格Recordへの厳密コサイン検索を用いた。両方式で検索1位の運用グループに共通の矛盾判定をかけ、同じ出力照合を行った。検索には正解グループIDを渡していない。

**简体中文。** 共 11 个意图、三语 33 题、每题两轮。在同一语料中检索来自七个手册系列的 16 条 Record。译文使用同一 Record，模型读取查询语言的释义。易混淆操作包括 CSV 读写和表头判断，以及 ZIP 列表、元数据和打开操作。历史题覆盖模拟版本切换前、当天及之后。两组使用同一 PostgreSQL 语料、`char-ngram-hash/1`、本地 `lfm3-omni:latest` 同一摘要、检索上限 10 条、输入上限 1,952 与输出上限 96 token、温度 0、随机种子 42 和 43。SARA 使用确认模式混合检索，对照对相同合格记录执行精确余弦检索。两组均在首条检索记录所属策略组执行相同的冲突判断，并采用同一输出核对规则。检索端不接收正确策略组 ID。

**English.** Old and withdrawn index chunks remained present. Before dispatch, the runner checked actual Record version IDs, current Source revisions, effective days, and read scope. It observed zero ineligible references through ranking, model input and served citations. Each arm nevertheless cited another policy group's eligible evidence on six queries. Historical answer quality remained low despite full Recall@10, and the sample is too small to establish an advantage. Independent-set approval, wider corpora and repeated operational measurements remain open.

**日本語。** 訂正前と撤回済みの索引チャンクを残した状態で比較した。モデル呼び出し前に実際のRecord版ID、現行Source版、適用日、読取権限を照合し、検索結果・モデル入力・最終引用に不適格な根拠は0件だった。有効だが別の運用ケースの根拠を引用した照会は各6件あった。Recall@10は1.0でも時点質問の正答率は低かった。この規模では優位性は判定できず、独立セットの人手承認、より広いコーパス、運用条件での反復計測が残る。

**简体中文。** 比较时保留更正前和已撤回的索引分块。调用模型前核对实际 Record 版本 ID、当前 Source 版本、生效日和读取权限，检索结果、模型输入和最终引用中的不合格证据均为零。两组各有六次引用其他策略组的合格证据。尽管 Recall@10 为 1.0，时点题的答案质量仍低。本次规模不足以证明优势，独立集人工批准、更广语料和运行条件下的重复测量仍待完成。

## Reproduction / 再現手順 / 复现步骤

Use a disposable, migrated and seeded database with an empty manual corpus and local Ollama. / マニュアルが未登録の移行・初期データ投入済み隔離DBとローカルOllamaを使用する。 / 使用已迁移、初始化且未登记手册的隔离数据库，以及本地 Ollama。

```sh
python3 - <<'PY'
from pathlib import Path
import json
p = json.loads(Path("docs/g2-independent-review-candidates-2026-12-05.json").read_text())
modules = {
    "correction": {"pathlib"}, "withdrawal": {"shutil"}, "conflict": {"csv"},
    "temporal": {"configparser", "zipfile", "subprocess"},
    "access": {"argparse"}, "lookup": {"csv", "pathlib", "shutil", "zipfile"},
}
first = {}
for case in p["cases"]:
    module = case["source_family"].split(":")[-1]
    if module in modules[case["scenario"]]:
        first.setdefault((case["language"], case["scenario"], module), case)
p["cases"] = list(first.values())
Path("/tmp/sara-g2-shared-diagnostic.json").write_text(
    json.dumps(p, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY

RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_SHARED_CORPUS=1 G2_EVAL_TRIALS=2 \
  G2_EVAL_PACKET=/tmp/sara-g2-shared-diagnostic.json \
  G2_EVAL_OUTPUT=/tmp/sara-g2-shared-run.jsonl \
  SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest \
  bun test apps/api/tests/g2-independent-model.integration.test.js

python3 scripts/score-g2-independent.py --diagnostic \
  /tmp/sara-g2-shared-diagnostic.json /tmp/sara-g2-shared-run.jsonl
```

For the formal comparison use a `freeze-heldout` packet and omit both diagnostic settings. / 正式比較は `freeze-heldout` の出力を使い、診断の環境変数とフラグを外す。 / 正式比较使用 `freeze-heldout` 输出并移除诊断环境变量和标志。
