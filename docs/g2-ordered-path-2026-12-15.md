# G2 ordered evidence path / G2の経路順による根拠提示 / G2 按路径顺序呈现证据

2026-12-15 · [Previous comparison / 前回比較 / 上次对照](g2-path-citations-2026-12-15.md)

## Diagnosis / 原因分析 / 原因分析

**English.** In the previous run, each retriever found both required passages for all 24 complete-path observations. Six observations still held, covering three questions over two seeds. In Japanese, the corrected Future case emitted an opening brace followed by spaces until the 96-token cap in both trials. In Simplified Chinese, the original and corrected Future cases returned the intermediate type `concurrent.futures.Future` instead of the terminal method `Future.result` in both trials. In those cases the rank-ordered prompt showed the method before the passage defining the returned type. The recorded outputs establish the two failure modes. They give limited evidence about why the model began emitting whitespace.

**日本語。** 前回は各検索方式とも、経路が揃った24回すべてで必要な両資料を取得していた。残った保留6回は、3問を各2回実行した結果だった。日本語のFuture訂正版では、両試行で開き波括弧の後に空白が続き、96トークンの上限でJSONが途切れた。簡体字中国語のFuture通常版・訂正版では、両試行で終点のメソッド `Future.result` として求めた値に、中間の型名 `concurrent.futures.Future` を返した。従来の順位順では、型を示す資料より先にメソッドの資料を提示していた。以上は記録から確認できた失敗の内訳で、空白出力が始まった理由の特定には至っていない。

**简体中文。** 上次对照中，两种检索器在路径完整的 24 次观测里均找到了两个必需段落。仍有 6 次暂缓，来自三道题各两轮。日语 Future 修订场景的两轮中，模型输出左花括号后持续输出空格，直到用尽 96 token，留下不完整 JSON。简体中文 Future 正常与修订场景的两轮中，模型均返回中间类型 `concurrent.futures.Future`，而要求的终点方法为 `Future.result`。旧提示按检索排名展示，导致方法段落排在说明返回类型的段落之前。日志确认了这两类失败，空格输出的触发原因仍不确定。

## Change / 変更 / 改动

**English.** The first trial ordered the passages and localized the instructions, while still asking the model for citation numbers. It produced zero joint successes out of 24 complete paths in each arm. Among the observed failures were empty citation arrays, out-of-range numbers, and incomplete JSON. The adopted configuration sends the verified path in traversal order with the two passages labelled by role. The model returns a one-field JSON object with an unconstrained string for the method. The runner verifies that string against the terminal Record and returns both pinned references from the same authorized path. The terminal symbol in the prompt comes from the retrieved Record. The same path guard runs before any model call, and the scorer verifies the exact ordered input and terminal value.

**日本語。** 初回試行は資料を経路順に並べ、指示を三言語にしたうえでモデルに引用番号を生成させた。経路が揃った24回のうち、正答と引用が揃った回数は両方式とも0回だった。空の引用配列、範囲外の番号、途中で止まったJSONを観測した。採用方式では、検証済みの二資料を経路順かつ役割が分かる形で提示し、モデルは文字列の値だけをJSONで返す。ランナーはその値を終点Recordと照合し、同じ権限確認済みの経路にある二つの版固定出典を返す。入力で示す終点記号は取得したRecordの値を使用する。モデル呼び出し前の欠落判定を維持し、採点器でも入力順と終点の値を照合する。

**简体中文。** 首轮把资料按路径排序并本地化提示，但仍让模型生成引用编号。两种检索器在 24 次完整路径观测中答案与引用同时正确的次数均为零。输出中出现空引用数组、超出范围的编号及截断的 JSON。采用的方式按路径顺序呈现两段已验证的资料，并注明各自作用。模型只返回包含一个字符串值的 JSON。运行器将该值与终点 Record 校验，返回同一条已授权路径上的两个固定版本引用。提示中的终点符号来自实际检索的 Record。模型调用前仍检查缺失路径，评分器验证输入顺序及终点值。

The packet, corpus, model digest, top ten retrieval cap, 1,952 input and 96 output token limits, temperature 0, and seeds 42 and 43 match the previous run. / 設問、コーパス、モデルのハッシュ、検索上限10件、入力1,952・出力96トークンの上限、温度0、seed 42・43は前回と一致する。 / 题集、语料、模型哈希、检索上限 10 条、输入 1,952 和输出 96 token 上限、温度 0、随机种子 42 和 43 与上次一致。

## Results / 結果 / 结果

Rerunning the previous prompt reproduced its six holds. The two retrievers matched on quality and model calls across 30 questions with two trials each. / 旧方式を再実行し、6回の保留を再現した。三言語30問を各2回実行し、品質とモデル呼出回数は両検索方式で同じだった。 / 重新运行旧提示，复现了六次暂缓。三语 30 题各运行两轮，两种检索器的质量及模型调用次数相同。

| Metric per retriever / 各方式の指標 / 每种检索器指标 | Previous / 変更前 / 改动前 | Ordered path and value only / 経路順・値のみ / 按路径顺序且只生成值 |
| --- | ---: | ---: |
| Correct answer with both citations, complete paths / 完全な経路で正答・両引用 / 完整路径的正确答案及双引用 | 18/24 | **24/24** |
| English / 英語 / 英语 | 8/8 | 8/8 |
| Japanese / 日本語 / 日语 | 6/8 | 8/8 |
| Simplified Chinese / 簡体字中国語 / 简体中文 | 4/8 | 8/8 |
| Correct answer or decision, all observations / 全体の正答・判定一致 / 全部答案或判定正确 | 54/60 | **60/60** |
| Missing path held without calling model / 欠落時の無生成保留 / 断链时零调用暂缓 | 24/24 | 24/24 |
| Unauthorized request denied without calling model / 権限外の無生成拒否 / 越权请求零调用拒绝 | 12/12 | 12/12 |
| Stale, withdrawn or unauthorized references in ranking, input or citations / 各段階での失効・撤回・権限外根拠 / 各阶段旧版、撤回或越权引用 | 0 | 0 |
| Actual model calls / モデル実呼出 / 实际模型调用 | 24 | 24 |
| Input and output tokens / 入力・出力トークン / 输入及输出 token | 5,438 / 556–558 | 2,776 / 240 |

**English.** The improvement applies to exact-value questions with a caller-declared, verified path and a terminal field already present in an eligible Record. The two previously truncated JSON outputs and the four intermediate-type answers all yielded the correct method. This diagnostic gives no measurement of free-form generation or discovery of new paths.

**日本語。** 改善の対象は、指定された経路を検証でき、有効な終点Recordに値の欄がある厳密値照会である。以前JSONが途切れた2回と中間型名を返した4回は、いずれも正しいメソッドを返した。自由記述の回答や未知の経路の発見は今回の測定対象外。

**简体中文。** 改进适用于调用方提供可验证路径，且有效的终点 Record 已包含值字段的精确值查询。原来 JSON 截断的 2 次及误返回中间类型的 4 次，均返回了正确方法。本诊断未测量开放式生成或未知路径发现。

[Rerun control / 変更前の再測定ログ / 旧提示复测日志](g2-ordered-path-control-2026-12-15.jsonl.gz) · [Ordered observations / 変更後のログ / 改动后日志](g2-ordered-path-2026-12-15.jsonl.gz)

## Reproduce / 再現手順 / 复现步骤

Use the same isolated PostgreSQL, Redis, and local Ollama setup. / 前回の隔離PostgreSQL、Redis、ローカルOllamaの設定を使う。 / 沿用上次的隔离 PostgreSQL、Redis 和本地 Ollama 设置。 [Setup / 準備 / 设置](g2-evidence-path-2026-12-14.md#reproduce--再現手順--复现步骤)

```sh
run_dir=$(mktemp -d)
python3 scripts/build-g2-evidence-path-diagnostic.py "$run_dir/packet.json"
python3 scripts/score-g2-independent.py --diagnostic \
  --path-baseline docs/g2-ordered-path-control-2026-12-15.jsonl.gz \
  "$run_dir/packet.json" docs/g2-ordered-path-2026-12-15.jsonl.gz

export RUN_G2_INDEPENDENT=1 G2_EVAL_DIAGNOSTIC=1 G2_EVAL_TRIALS=2
export G2_EVAL_EVIDENCE_PATH=1 G2_EVAL_PATH_CITATIONS=1
export G2_EVAL_PACKET="$run_dir/packet.json"
export SARA_EVAL_OLLAMA_URL=http://127.0.0.1:11434 SARA_EVAL_MODEL=lfm3-omni:latest
for ordered in 0 1; do
  G2_EVAL_ORDERED_PATH="$ordered" G2_EVAL_OUTPUT="$run_dir/ordered-$ordered.jsonl" \
    bun test apps/api/tests/g2-independent-model.integration.test.js || exit 1
done
python3 scripts/score-g2-independent.py --diagnostic \
  --path-baseline "$run_dir/ordered-0.jsonl" "$run_dir/packet.json" "$run_dir/ordered-1.jsonl"
```
