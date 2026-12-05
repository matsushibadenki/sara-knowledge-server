# Resuming evidence review / 根拠の再検証を再開する / 恢复证据复核

**English.** A final answer and its evidence dependencies have different lifecycles. This offline planner turns trusted correction, withdrawal, or conflict events into follow-up candidates for affected topics. It stores topic IDs, an event cursor, and pending work, with withdrawals ranked before conflicts and corrections. Explicit acknowledgements match the latest queued event for a topic. Replay after a restart keeps unfinished work, and a gap in the event feed blocks progress. The budget limits candidates emitted per batch. Candidates carry no answer text or evidence payload.

**日本語。** 回答が終わっても、その根拠が変われば再検証できる。オフライン試作では、信頼済みの訂正・撤回・矛盾イベントから、依存する問いだけを再検証候補にする。保存対象は問いのID、イベントの読取位置、未完了の候補。撤回、矛盾、訂正の順に優先し、各バッチの提示件数に上限を設ける。完了通知は同じ問いの最新イベント番号と一致する場合にだけ受理する。再起動後は未完了分から再開し、イベントの欠落を検出したら処理を止める。候補に回答本文や根拠データは含めない。

**简体中文。** 回答结束后，依据变化仍可触发复核。离线试验将可信的更正、撤回和冲突事件转换为受影响问题的复核候选。保存问题 ID、事件游标及待处理任务，按撤回、冲突、更正排序，并限制每批候选数量。只有确认消息与该问题的最新事件编号一致时才移除任务。重启后恢复未完成任务，发现事件流缺口时暂停处理。候选不包含答案正文或证据内容。

## Result / 結果 / 结果

- English. On 100 synthetic topics with fixed dependencies, both full scanning and event-based selection identified the same three affected topics. A budget of two emitted them in two batches. Tests also covered retry after serialization, a superseded acknowledgement, and an event gap. Connecting to live data requires reliable event delivery, authoritative dependency tracking, and current revision and permission checks before retrieval.
- 日本語。固定した依存関係を持つ合成100問で、全件走査とイベント方式が同じ3問を選んだ。1回2件の上限で2バッチに分けた。保存・復元後の再提示、古い完了通知、新着イベントの欠落も試験した。実データとの接続には、イベント配信と依存関係の正確さ、および根拠取得時の最新版と権限の確認が必要。
- 简体中文。在 100 个依赖关系固定的合成问题中，全量扫描和事件选择均识别出相同的 3 个受影响问题。按每批上限 2 个分两批处理。测试覆盖序列化恢复、过时确认和事件缺口。连接真实数据前需验证事件投递与依赖追踪，并在检索时检查当前版本及权限。

```sh
bun experiments/evidence-followups.js
bun test experiments/evidence-followups.test.js
```
