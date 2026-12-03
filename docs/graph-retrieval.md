# Graph探索と回答用根拠 / Graph traversal and answer evidence / 图遍历与回答证据

🟢 [Done] `POST /api/v1/memory/retrieve` は開始ノードから検証済みRelationを探索し、出典ID・版・題名・URL、根拠の支持／反証、Record版と最大2,000文字の抜粋を返す。Memory、Source、Recordの読取権限が必要。既存の `/traverse` も同じ上限と停止理由を返す。

リクエストには `start_nodes` を指定する。既定の上限は深さ2、ノード100、エッジ500、根拠40（retrieveのみ）、1,500 ms。上限は深さ5、ノード200、エッジ2,000、根拠200、3,000 msまで指定できる。応答の `meta.limits` と `meta.stop_reasons` に適用値と理由を返す。理由は `frontier_exhausted`、`max_depth`、`max_nodes`、`max_edges`、`candidate_limit`、`max_evidence`、`timeout`。タイムアウトは503で部分結果を返さない。

Relation選定と根拠取得は同一の読取スナップショットを使用する。確定検索と同じ条件で、失効・欠落した根拠を含むRelationを除外する。根拠上限に達した場合は一部のRelationに根拠が付かないことがあるため、回答側は打ち切り情報と返された根拠を併せて評価する。

隔離PostgreSQL・Workerなしで統合試験45アサーションが成功。訂正・撤回直後の除外、差し替えと再レビュー、深さ・ノード上限、DBロックによるタイムアウトを確認した。

English. The retrieval endpoint returns verified graph relations and current pinned evidence. Limits and stop reasons are explicit. A timed-out request returns 503 without partial results. Source edits and withdrawals take effect at query time.

简体中文。回答检索接口返回已验证关系和当前有效的固定证据。响应明确显示上限及停止原因。超时返回 503，来源订正与撤回在查询时立即生效。
