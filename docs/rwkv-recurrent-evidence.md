# Recurrent state and evidence provenance / 再帰状態と根拠の来歴 / 递归状态与证据来源

2026-12-04 · [RWKV-7 Goose, arXiv v2](https://arxiv.org/html/2503.14456v2)

| Change / 変更 / 变更 | State reused / 状態再利用 / 复用状态 | Updates / 更新回数 / 更新次数 | Full replay / 全再生 / 完整重放 |
| --- | --- | ---: | ---: |
| Append / 追記 / 追加 | yes | 1 | 65 |
| Correction / 訂正 / 更正 | no | 64 | 64 |
| Withdrawal / 撤回 / 撤回 | no | 63 | 63 |
| Reorder / 並べ替え / 重排 | no | 64 | 64 |
| Permission change / 権限変更 / 权限变更 | no | 32 | 32 |
| Model change / モデル変更 / 模型变更 | no | 64 | 64 |

**English.** RWKV-7 is a candidate for future long-stream inference comparisons. The paper reports fixed-size recurrent state with respect to token history. Its recall results depend on state size and task, and the reported base models have no instruction tuning. Knowledge Server can use its source revisions to test when a downstream state may safely be resumed.

The offline fixture uses a fixed-size SHA-256 chain as a surrogate state. Resume requires the same model and caller scope and the same ordered prefix of eligible evidence, including IDs, revisions and text. When the prefix changes, the fixture rebuilds from the supplied authorized evidence. All six comparisons matched full replay. Counts exclude digest and I/O costs. The test uses trusted in-process checkpoints and does not execute RWKV-7. Before adopting a real backend, pin the model, tokenizer, prompt and checkpoint lineage, and measure recall, citations, latency and memory against freshly generated state.

**日本語。** RWKV-7は長い入力を扱う推論の比較候補。論文では入力履歴の長さに対して一定サイズの再帰状態を報告する一方、想起性能は状態サイズと課題に依存し、報告モデルはベースモデルである。Knowledge Serverの出典版を使うと、下流モデルの状態を安全に再開できる条件を検証できる。

オフライン試験では、固定長のSHA-256チェーンで再帰状態を模した。同じモデルと権限、同じ順序・ID・版・本文の許可済み根拠を前半に持つ場合だけ状態を再利用する。前半が変われば、渡された許可済み根拠で再構築する。6ケースすべてで全再生と状態が一致した。件数は状態更新のみで、ハッシュ照合やI/Oの費用は含めない。試験ではプロセス内の信頼済みチェックポイントを使い、RWKV-7の実行は行っていない。実モデルの比較ではモデル、トークナイザー、プロンプトと状態の来歴を固定して、想起・引用・遅延・メモリを測る。

**简体中文。** RWKV-7 可作为长输入推理的后续对照。论文报告递归状态大小不随输入历史增长，同时召回效果受状态大小与任务影响，报告中的模型为基础模型。Knowledge Server 可以利用来源版本检验下游状态何时可安全恢复。

离线试验使用固定长度的 SHA-256 链模拟递归状态。模型、权限以及获授权证据前缀的顺序、ID、版本和正文完全一致时才复用状态。前缀变化时使用所提供的获授权证据重新构建。六个场景均与完整重放一致。计数只涵盖状态更新，不含摘要检查与 I/O。试验使用进程内可信检查点，未运行 RWKV-7。引入真实模型前须固定模型、分词器、提示词及检查点来源，并测量召回、引用、时延和内存。

```sh
bun experiments/recurrent-evidence-replay.js
```
