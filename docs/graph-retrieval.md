# Graph探索と回答用根拠 / Graph traversal and answer evidence / 图遍历与回答证据

🟢 [Done] `POST /api/v1/memory/retrieve` は開始ノードから検証済みRelationを探索し、出典ID・版・題名・URL、根拠の支持／反証、Record版と最大2,000文字の抜粋を返す。Memory、Source、Recordの読取権限が必要。既存の `/traverse` も同じ上限と停止理由を返す。

リクエストには `start_nodes` を指定する。既定の上限は深さ2、ノード100、エッジ500、根拠40（retrieveのみ）、1,500 ms。上限は深さ5、ノード200、エッジ2,000、根拠200、3,000 msまで指定できる。応答の `meta.limits` と `meta.stop_reasons` に適用値と理由を返す。理由は `frontier_exhausted`、`max_depth`、`max_nodes`、`max_edges`、`candidate_limit`、`max_evidence`、`timeout`。タイムアウトは503で部分結果を返さない。

Relation選定と根拠取得は同一の読取スナップショットを使用する。確定検索と同じ条件で、失効・欠落した根拠を含むRelationを除外する。根拠上限に達した場合は一部のRelationに根拠が付かないことがあるため、回答側は打ち切り情報と返された根拠を併せて評価する。

隔離PostgreSQL・Workerなしで統合試験45アサーションが成功。訂正・撤回直後の除外、差し替えと再レビュー、深さ・ノード上限、DBロックによるタイムアウトを確認した。

English. The retrieval endpoint returns verified graph relations and current pinned evidence. Limits and stop reasons are explicit. A timed-out request returns 503 without partial results. Source edits and withdrawals take effect at query time.

简体中文。回答检索接口返回已验证关系和当前有效的固定证据。响应明确显示上限及停止原因。超时返回 503，来源订正与撤回在查询时立即生效。

## Answer guard / 回答の保留判定 / 回答判定

`data.answer_guard` を回答生成の前に読む。`decision: "abstain"` なら具体的な回答の生成を保留する。`reason: "conflicting_evidence"` なら、各 `conflicts[]` の `supporting_evidence_ids` と `counterevidence_ids` を同じ応答の `data.evidence[].id` で引き、支持・反証それぞれの出典を提示する。各根拠には出典ID・版・題名・利用可能なURLが付く。矛盾は同一Relation内で判定する。根拠上限内で両側を残しやすいよう、各Relation・各立場の上位根拠を先に選ぶ。矛盾を確認できず探索が打ち切られた場合は `incomplete_evidence`、有効な支持がなければ `insufficient_evidence` を返す。その他の場合は `allow_generation` を返す。

Read `data.answer_guard` before generating an answer. On `abstain`, withhold the substantive answer. For `conflicting_evidence`, resolve each conflict's `supporting_evidence_ids` and `counterevidence_ids` against `data.evidence[].id` and cite both sides with their source ID, revision, title and URL when available. Conflicts are evaluated within each relation. Retrieval prioritizes the top evidence for each side per relation. If no conflict is established, a truncated traversal returns `incomplete_evidence`. A complete traversal without eligible support returns `insufficient_evidence`. The other outcome is `allow_generation`.

回答生成前读取 `data.answer_guard`。收到 `abstain` 时暂停生成具体答案。遇到 `conflicting_evidence`，使用每项矛盾的 `supporting_evidence_ids` 和 `counterevidence_ids` 在同一响应的 `data.evidence[].id` 中查找记录，展示支持和反证两方的来源 ID、版本、标题及可用链接。仅在同一关系内判断冲突，并优先检索每项关系两方排名最高的证据。未确认冲突且查询提前结束时返回 `incomplete_evidence`。查询完整且缺乏有效支持时返回 `insufficient_evidence`。其余情况返回 `allow_generation`。

The shared generation flow passes evidence to the model adapter only on `allow_generation`. For a conflict it resolves the guard's citation IDs against the same authorized snapshot and returns both sets of source metadata directly. [Paired evaluation](rag-answer-flow-2026-12-03.md).

共通の生成フローは `allow_generation` のときだけ根拠をモデルに渡す。矛盾時は同じ閲覧可能な応答から引用IDを解決し、両側の出典情報を直接返す。[比較評価](rag-answer-flow-2026-12-03.md)。

共用生成流程仅在 `allow_generation` 时向模型传递证据。发生冲突时，在同一份已获授权的检索响应中解析引用 ID，直接返回双方来源信息。[配对评估](rag-answer-flow-2026-12-03.md)。
