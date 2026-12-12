# Roadmap

[日本語](roadmap.md) · **English** · [简体中文](roadmap.zh-CN.md)

Updated December 12, 2026. See the [design assessment and direction](database-direction-review-2026-09-05.md). This roadmap records current progress and implementation order. Earlier progress reports and the [archived roadmap](roadmap-archive-2026-09-05.md) are historical records.

- 🟢 `[Done]` Implemented in the current codebase.
- 🟠 `[Next]` High-priority unfinished work.
- 🔴 `[Later]` Planned for a later stage.
- ⭕️ `[Pending]` On hold until it can be tested outside the development environment.

Done marks an implemented capability. Production readiness and correctness are established by acceptance results. On September 12, 2026, Docker tests covered G0.4 lease expiry, retry limits, stale-claim rejection, database polling during Redis downtime, and fairness across job types. Each gate remains open until its acceptance tests have run and the results are recorded.

## Product goal

**A knowledge database for AI that tracks evidence, versions, verification, corrections, and training use.** Keep PostgreSQL as the storage engine. Start with a shared workspace inside one organization and demonstrate that corrected product specifications and operating procedures reach two types of clients. A general-purpose database engine and successful SNN or RISA research are outside the initial product requirements.

**Decision on December 12, 2026.** Prioritize G2. Both systems scored 90/90 with zero obsolete evidence in the latest diagnostic. Measure how quickly operators can identify affected evidence and training data after a correction. The current SQL met the initial 500 ms search target in three local G3 trials at 205–368 ms p95. Defer further tuning and continue fixing regressions in invalidation, permissions and recovery as they arise. [Diagnostic](g2-csv-conflict-2026-12-09.md) · [Load test](g3-search-plans-2026-12-12.md)

## Existing capabilities

- 🟢 [Done] Monorepo, Bun + Hono, three-language Next.js skeleton, Docker Compose, and lockfile-pinned builds.
- 🟢 [Done] PostgreSQL with extensions, Drizzle schemas and migrations, Redis, MinIO, and Mailpit.
- 🟢 [Done] JWT, refresh-token rotation, API key scopes, roles, login rate limits, CORS, and readiness checks.
- 🟢 [Done] Source and Record CRUD, versioned Record bodies, conflict detection, soft deletion, and restoration.
- 🟢 [Done] Transactional auditing of Source and Record changes, and an administrator audit API.
- 🟢 [Done] Tags, annotations, evaluations, and entry points for version-pinned reviews.
- 🟢 [Done] Synchronous and asynchronous JSON, JSONL, and CSV import/export, with originals, hashes, per-row outcomes, and idempotency keys.
- 🟢 [Done] Worker claims using SKIP LOCKED, chunk progress, cancellation, leases and heartbeats, claim-generation fencing, bounded retries, and periodic recovery.
- 🟢 [Done] Dataset definitions, immutable snapshot membership, manifests, training runs, and metrics.
- 🟢 [Done] Event, Experience, Entity, Concept, and Relation models, with Alias, Evidence, and Verification APIs.
- 🟢 [Done] Bulk Events, bounded traversal, HMAC and nonces, and asynchronous ingestion of 501–10,000 Events.
- 🟢 [Done] Asset upload reservations, signed URLs, hash checks on completion, and provenance bindings.

## G0 — Integrity and implementation contracts (development acceptance complete)

- 🟢 [Done] **G0.1a Reference checks.** Fixed Memory references to Records and added shared polymorphic reference checks and multi-user tests.
- 🟢 [Done] **G0.1b Workspace boundary.** Migrated to a singleton workspace and membership roles. Restricted `created_by` to authorship metadata and applied the same membership boundary to reads, writes, jobs, exports, snapshots, and Asset references. Verified restoration from a pre-migration backup.
- 🟢 [Done] **G0.2a Record approval integrity.** Standard POST, PATCH, synchronous imports, and Worker imports cannot directly set a final workflow state. New Records and new versions of approved Records begin as drafts. Reviews stay pinned to their original version.
- 🟢 [Done] **G0.2b Memory revisions.** Added revision conflict detection to Memory updates, Relation Evidence additions, and Verification. Editing approved or rejected content returns it to candidate status. Decisions pin the target revision and a content snapshot. Verified restore and re-migration from a pre-migration backup.
- 🟢 [Done] **G0.3a Shared contracts and CI.** The API and Worker share Event validation and database conversion, plus import parsing and normalization. One CI job now runs all migrations on an empty database, shared contract tests, and real Worker integration tests.
- 🟢 [Done] **G0.3b Test isolation.** Split authentication, Record provenance/tags/audit, quality and cross-user version-pinned reviews, import/export, synchronous/signed/Worker Memory ingestion, graph/evidence/verification, Asset, and Dataset/Training into independent cases. LIFO cleanup registers IDs before assertions and covers stopping a failed Memory job and reclaiming its child data and objects. [Details](asset-retention-and-test-isolation-progress-2026-10-11.md)

- 🟢 [Done] **G0.4 Job recovery.** Added leases, heartbeats, claim-generation checks on completion, periodic recovery, and retry limits. Timed database polling continues when Redis notifications stop. Round-robin claims prevent starvation across job types. Verified in Docker.
- 🟢 [Done] **G0.5a Asset retention and deletion retries.** Separate staged uploads and finalized originals. Retain referenced Assets. After explicit detachment, commit soft deletion and the durable job together. Retain originals for 24 hours by default and stage uploads until the signed URL expires plus a grace period. Verified Worker polling, bounded retries, lease recovery, stale-claim rejection, and reference protection under storage failure. Added job inspection and administrator retry APIs. [Details](asset-retention-and-test-isolation-progress-2026-10-11.md)
- 🟢 [Done] **G0.5b1 Asset reconciliation.** Report unowned object keys and distinguish missing or corrupt ready originals from storage errors. For objects reappearing after deletion, recheck retention, references, bucket/key, and state before reopening an existing job. Default to read-only and leave unknown objects intact. [Details](asset-reconciliation-progress-2026-10-15.md)
- 🟢 [Done] **G0.5b2 Coordinated backup and restore.** Pause the API and Worker, bundle the DB dump and all current objects in the configured bucket, then restore to DB and MinIO in a separate Compose project. Verify table counts and hashes, all object hashes, version references, and polymorphic references. Reject missing or tampered data and overwriting an existing environment. Attempt to restart original services on failures or coordinated interruption. [Details](coordinated-backup-restore-progress-2026-10-15.md)
- 🟢 [Done] **G0.4b Worker termination tests.** Sent SIGKILL during the Import row transaction, the Export completion update after object upload, and bulk Memory Event insertion. Verified partial rollback, reclaim after natural lease expiry, no gaps or duplicates, and final references, bytes, and hashes using isolated storage and a real Worker. Added to CI. [Details](worker-crash-recovery-progress-2026-10-22.md)
- ⭕️ [Pending] Measure DB and object restore, RPO, and RTO at production volume with production privileges, provider, and a physically separate host.

Source revisions, provenance pins, and Evidence reference pins are implemented in G1. G0 development checks include Worker termination tests. Provider and off-host restore verification remains pending. Add regression tests alongside each fix. Back up existing data and verify restoration before modifying it.

**Acceptance.** Independent tests cover Record endpoints and evidence references, unauthorized and multi-user rejection, approved-content changes, concurrent PATCH, and approval constraints across all import paths. Verified job lease expiry, obsolete claims, Redis downtime, retry limits and fairness, reuse of old signed upload URLs without changing finalized Assets, deletion retries and lease recovery, isolated DB/object restoration with matching references and hashes, and Worker termination/resume during Import, Export, and Memory ingestion. Production and off-host guarantees are pending.

## G1 — Correctable knowledge model (ongoing regression checks)

- 🟢 [Done] Source revisions, interpretation metadata on Record versions, and pinned source revisions. DB triggers cover the API and both import paths. Existing pins carry forward until explicitly replaced, and legacy unknowns remain marked `legacy_unknown`. Snapshot manifest 1.1 records the pin and context. [Details](source-revisions-progress-2026-11-19.md)
- 🟢 [Done] Pin referenced revisions when registering Evidence, and list evidence by source ID and identical content hash. [Details](evidence-reference-pins.md)
- 🟢 [Done] Separate a Relation's effective period from the time it was recorded. Preserve corrections, withdrawals, context, and contradiction counts in version history. [Details](relation-time-history.md)
- 🟢 [Done] Transactional outbox for Source revision changes, Evidence invalidation, exclusion from graph traversal, and Worker revalidation jobs. [Details](evidence-revalidation.md)
- 🟢 [Done] Replace invalid Evidence, record completed re-reviews, and trace impact on Relations, Snapshots, and Training Runs via stored references. [Details](evidence-revalidation.md)
- 🟢 [Done] Inspect source corrections, withdrawals, and legacy unknowns per Snapshot. New manifests pin the selection policy version, Asset references, and their creation-time hashes. [Details](snapshot-impact.md)
- 🟢 [Done] Retain Asset originals referenced by new Snapshots, including after original bindings are detached. [Details](snapshot-impact.md)
- 🟢 [Done] Bundle pinned Record and Source contents with Asset originals and verify SHA-256. [Details](snapshot-bundle.md)
- 🟢 [Done] Generate reproducibility bundles larger than 32 MiB asynchronously, stream downloads, and verify SHA-256. [Details](snapshot-bundle.md#大容量バンドル--large-bundles--大型复现包)

**Acceptance.** Build a Relation and Dataset/Run from v1 evidence and identify downstream dependencies after a v2 correction or withdrawal. New strict reads exclude stale dependencies, and historical Snapshots explain their v1 use. Mark unrecoverable historical states explicitly. Save the end-to-end rebuild test from the change origin to downstream dependencies.

## G2 — Demonstrate value through search and use (current track)

- 🟢 [Done] Three-language lexical search, cursor pagination, and separate candidate and confirmed knowledge. Confirmed search verifies source revisions and invalidation at query time. [Details](lexical-search.md)
- 🟢 [Done] Chunks and embeddings pinned to Record and encoder revisions. Hybrid lexical/pgvector API excludes invalid evidence in confirmed mode. [Details](hybrid-search.md)
- 🟢 [Done] Measured top-result hits and latency for lexical and hybrid search on a fixed synthetic multilingual corpus. [Details](search-benchmark.md)
- 🟢 [Done] Graph traversal reports stop reasons, limits, and timeouts. The answer-context API excludes invalid evidence. [Details](graph-retrieval.md)
- 🟢 [Done] OpenAPI contracts for graph retrieval and asynchronous bundles, plus CLI tools for answer contexts and training bundles. [Details](retrieval-clients.md)
- 🟢 [Done] OpenAPI contract for abstention. The CLI retrieves the pre-answer decision and citations for both sides of conflicts and rejects missing or inconsistent decisions. [Details](retrieval-clients.md#prepare-an-answer--回答前の判定--回答前的判定)
- 🟢 [Done] Minimal three-language admin UI for Record search, source revisions, diffs, and review. [Details](admin-review.md)
- 🟢 [Done] Fixed API evaluation set for corrections, withdrawals, historical dates, permissions, and conflicts, with a trilingual comparison. [Details](retrieval-fixed-evaluation.md)
- 🟢 [Done] Nine-question pilot against simple RAG with matched corpus, local model, and generation budget. [Details](rag-pilot-2026-12-03.md)
- 🟢 [Done] Two runs on 324 synthetic held-out questions (108 per language) with matched corpus, local model, and generation budget. Verified that invalid or unauthorized evidence stayed out of model inputs and final answers. [Details](rag-heldout-2026-12-03.md)
- 🟢 [Done] Abstain when the same Relation has support and counterevidence, and cite both valid sides. On 324 questions, detected 36/36 conflicts and returned zero invalid or unauthorized evidence. [Details](rag-conflict-revalidation-2026-12-03.md)
- 🟢 [Done] Apply the abstention decision before generation and return both conflicting sources without a model call. Recompared SARA and simple RAG on the fixed 324 questions. [Details](rag-answer-flow-2026-12-03.md)
- 🟢 [Done] Search editions with explicit effective dates. A pilot with 15 official manuals and 12 distinct questions (36 across three languages) verified historical dates, corrections, withdrawals, and current permissions. [Details](g2-manual-evaluation-2026-12-03.md)
- 🟢 [Done] Measured an offline LLM-only control on fixed official-document questions and verified exclusion of corrected, withdrawn, and unauthorized evidence during concurrent PostgreSQL reindexing. [Details](g2-manual-controls-2026-12-03.md)
- 🟢 [Done] Fixed 300 trilingual review candidates from ten official manuals. Initial human approvals were zero. See the review tally for current progress. [Details](g2-manual-review-2026-12-03.md)
- 🟢 [Done] Added 30 lifecycle cases for corrections, withdrawals, conflicts, applicability dates, and permissions. Prepared CSV review for 330 candidates and checks for obsolete versions. Split sources shared with preliminary evaluations into a separate group. [Details](g2-lifecycle-review-2026-12-03.md)
- 🟢 [Done] Presented source sections, option locations, and expected outcomes side by side in the 30-case lifecycle review packet. Validate and tally approvals, returns for revision, and actual work seconds. [Details](g2-lifecycle-review-2026-12-03.md)
- 🟢 [Done] Ran a shared 36-question diagnostic benchmark for Graphiti + Neo4j. Native extraction timed out, so retrieval and answering used pre-registered edges. [Details](g2-graphiti-2026-12-03.md)
- 🟢 [Done] Reproduced Graphiti extraction retries caused by truncated JSON. Constrained output arrays, ingested 15 documents using native extraction, and compared on the fixed 36 questions. [Details](g2-graphiti-native-retry-2026-12-03.md)
- 🟢 [Done] Measured processing time, API operations, and database row sizes for 1,000 queries and 1,000 correction cycles against the actual SARA API. [Details](g2-operations-2026-12-03.md)
- 🟢 [Done] Finalize a dataset from human approval CSVs after verifying 100 approved questions per language and approvals across all five lifecycle categories. See review tallies for approval progress.
- 🟢 [Done] Compared three systems on one correction and one withdrawal over the same two revisions. Verified exclusion of obsolete and unauthorized evidence and measured propagation time including Graphiti re-extraction. [Details](g2-live-lifecycle-2026-12-03.md)
- 🟢 [Done] Aggregate and finalize split human review CSVs, and re-export only undecided questions. Prevent duplicate completed decisions and double-counted work time. [Details](g2-lifecycle-review-2026-12-03.md#split-submissions-and-resume--分割提出と再開--分批提交与续审)
- 🟢 [Done] Tally candidates, decisions, and approvals by language, scenario, and split. Report gaps to 100 per language, group multilingual coverage by source family, and flag scenarios lacking approvals by split and language. [Details](g2-lifecycle-review-2026-12-03.md)
- 🟢 [Done] Added an independent G2 export that checks source overlap and counts only held-out human approvals and scenario coverage. [Trilingual specification and verification](g2-lifecycle-review-2026-12-03.md#independent-g2-export--独立したg2評価セットの確定--独立-g2-评估集定稿)
- 🟢 [Done] Prepared 108 independent candidates per language from 12 official Python manual pages, checked against an inventory of 22 development and pilot URLs. The review sheet shows expected outcomes and source locations for five lifecycle scenarios and regular lookups. [Review packet](g2-independent-review-2026-12-05.md)
- 🟢 [Done] Filter independent review assignments by language and scenario, resume against all submitted sheets, and validate active review time for every completed held-out decision. [Assignment workflow](g2-independent-review-2026-12-05.md#assignments-and-time-tracking--分担と実作業時間--分工与实际工时)
- 🟢 [Done] Report the maximum attainable approvals, exhausted lifecycle scenarios, and minimum candidate replenishment from independent review submissions. [Candidate capacity](g2-independent-review-2026-12-05.md#candidate-capacity--候補の充足見込み--候选容量)
- 🟢 [Done] Block independent export on repeated normalized questions or intent leakage across splits. Verified zero flagged cases in the current 324-question packet. [Verification](g2-independent-review-2026-12-05.md#duplicate-checks--設問の重複検査--题目重复检查)
- 🟢 [Done] Added a paired scorer for the frozen independent set with per-language and per-scenario answer, citation, ranking and forbidden-evidence metrics. [Trilingual specification](g2-independent-scoring.md)
- 🟢 [Done] Validate declared corpus, model, encoder, retrieval and generation budgets, and seeds for paired G2 runs. Reject overruns and report retrieval and total p50/p95 and tokens per 1,000 queries. [Trilingual specification](g2-independent-scoring.md)
- 🟢 [Done] Connected the real-model paired runner to the independent scorer. The trilingual 18-case, two-trial diagnostic used matched corpus, model and budgets and found zero excluded-evidence leaks in both arms. [Trilingual results](g2-independent-model-diagnostic-2026-12-08.md)
- 🟢 [Done] Added shared-corpus retrieval to the G2 runner. In 66 trilingual pairs with confusable documents and edition-boundary questions, no obsolete, out-of-period or unauthorized evidence appeared. Each arm cited another policy group in six cases. [Trilingual results](g2-independent-shared-2026-12-08.md)
- 🟢 [Done] Added opt-in context restriction to the top-ranked policy group. In 66 diagnostic pairs, SARA improved from 45 to 64 exact answers, used 65% fewer input tokens, and returned no forbidden evidence. [Trilingual results](g2-leading-group-context-2026-12-08.md)
- 🟢 [Done] Added opt-in policy-group selection by task description to the shared-corpus runner. In 66 diagnostic pairs with 14 added lookalikes, wrong-group citations when rank one was wrong fell from 24/28 to 10/28 for SARA and from 30/36 to 14/36 for simple RAG. Forbidden evidence remained at zero. [Trilingual results](g2-confusable-context-2026-12-08.md)
- 🟢 [Done] Added explicit edition-boundary scoping to historical search. On the fixed 66-pair diagnostic, historical exact answers rose from 8/18 for SARA and 10/18 for simple RAG to 18/18 each. Zero wrong-group citations on historical questions and zero forbidden-evidence leaks. [Trilingual results](g2-edition-boundary-2026-12-08.md)
- 🟢 [Done] Added edition-series search for questions without a stated cutoff, with task matching and pre-model abstention for ambiguity. In 96 paired diagnostic trials, both systems answered 18/18 unstated-cutoff cases and abstained on 12/12 ambiguous same-day cases with zero forbidden-evidence leaks. [Trilingual results](g2-edition-series-2026-12-09.md)
- 🟢 [Done] Read effective editions of the selected series and cite both sides without generation when reviewed assertions disagree. In 126 paired diagnostic trials, both systems held with both citations on 12/12 conflicts, answered 6/6 agreement queries and excluded all forbidden evidence. [Trilingual results](g2-edition-overlap-2026-12-09.md)
- 🟢 [Done] Added normalized comparison of timeout, retry count and automatic retry in trilingual prose. In 90 paired trials both systems held 18/18 conflicts with both cites and no model call, answered 18/18 equivalent statements and excluded forbidden evidence. [Trilingual results](g2-edition-prose-2026-12-09.md)
- 🟢 [Done] Scoped confirmed retrieval to an exact procedure ID and held empty scopes before generation. In the same 90 paired trials, both systems held 6/6 withdrawal queries without generation, reduced wrong citations from two to zero, and answered 6/6 same-procedure corrections. [Trilingual results](g2-procedure-withdrawal-2026-12-09.md)
- 🟢 [Done] Read eligible procedure evidence independently of ranking and indexing before generation. On the fixed 90 pairs, both systems held 2/2 English CSV conflicts with both citations and no model calls, reaching 90/90 with zero wrong citations or forbidden evidence. [Trilingual results](g2-csv-conflict-2026-12-09.md)
- 🟢 [Done] Recheck diagnostic source exposure during review, freeze, execution and scoring. Excluded 216 of 324 cases from formal evaluation and retained the original approval records. [Audit and review workflow](g2-independent-review-2026-12-05.md#source-isolation-after-diagnostic-runs--診断実行後の出典分離--诊断运行后的来源隔离)
- 🟢 [Done] Added 72 candidates per language from eight official pages unused in diagnostics, restoring 108 eligible candidates per language. Existing submissions carry over. [Trilingual verification](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] The retrieval CLI accepts a known procedure or edition series and effective date. It verifies the answer decision, returns both sources on conflict, and holds when evidence is missing or incomplete. [Trilingual details](retrieval-clients.md)
- 🟢 [Done] Returned G2 evaluation candidates can be revised and resubmitted. The prior decision and work time are retained, and only an approved current version counts toward formal evaluation. [Trilingual workflow and verification](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Export review batches with a row limit and priority for lifecycle scenarios with no eligible approvals. The Japanese queue now prioritizes conflicts, effective dates and access cases. [Trilingual workflow](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Included G3 development fixtures in independent source checks. Excluded nine MDN pages while retaining 108 eligible cases per language in the current packet. [Trilingual verification](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Excluded 12 Kubernetes pages used for G3 natural queries while retaining 108 candidates per language and eight eligible Japanese approvals. [Trilingual record](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Excluded nine Pro Git development pages and matched equivalent Unicode and percent-encoded source URLs. Rechecked 108 candidates per language and eight eligible Japanese approvals. [Trilingual record](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Excluded the nine MDN browser API pages used for retrieval tests and revalidated all 324 candidates against the existing review ledger. [Trilingual record](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Excluded the nine observer API pages used for the multi-chunk comparison. Rechecked 108 candidates per language and eight eligible Japanese approvals. [Trilingual record](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Applied Universal Brain Model’s split principle to translated editions of the same versioned Python library reference page. A simulated translation exposure excluded 27 cases. The actual ledger retains 324 candidates and eight eligible approvals. [Trilingual results](g2-independent-review-supplement-2026-12-09.md)
- 🟢 [Done] Export review cards showing the question, expected decision, included and excluded evidence, and the CSV identity in each language. Generated five pending cards per language. [Trilingual workflow](g2-independent-review-supplement-2026-12-09.md#review-cards--レビューカード--审核卡片)
- 🟢 [Done] The model runner and scorer recheck each human review and its SHA-256 against the question, expected result and sources. CI checks that the development inventory leaves at least 100 eligible candidates and all five lifecycle scenarios per language. [Verification](g2-independent-scoring.md#approval-integrity)
- 🟠 [Next] Reserve the 108 eligible candidates per language for independent evaluation. Seek 100 more approvals in English, 92 in Japanese and 100 in Simplified Chinese, starting with uncovered scenarios. [Resume review](g2-independent-review-supplement-2026-12-09.md#review-cards--レビューカード--审核卡片)
- 🟢 [Done] Implemented paired correction and evidence investigation with correctness checks, operator timing and cost estimation. Both arms completed 2/2 automated tasks correctly with zero stale evidence, including before reindexing. [Trilingual method and results](g2-operator-comparison-2026-12-12.md)
- 🟠 [Next] Run the counterbalanced human study and assess whether SARA saves at least 30% of active time at equivalent correctness.
- ⭕️ [Pending] Decide on a limited production pilot once independent results and measured operator time are available.

**Acceptance.** Measure the [G2 success criteria](success-criteria.md). Compare with simple PostgreSQL + pgvector RAG using identical corpus, model, and budget. Include Graphiti under comparable conditions where feasible and rank only executed configurations. Strict reads must exclude invalid knowledge during index rebuilds.

## G3 — Limited production pilot (after G2 demonstrates value)

- 🟢 [Done] Tested confirmed evidence retrieval and exclusion of obsolete revisions during corrections at 10,000 and 100,000 Records/Relations/Evidence with 20 concurrent clients. After removing redundant source-pin checks, both runs met p95 ≤ 500 ms and error rate < 1%. [Details](g3-retrieval-load-2026-12-04.md)
- 🟢 [Done] Measured lexical and hybrid search at 10,000 and 100,000 items with 20 clients, plus revalidation job wait time and vector indexing lag. Obsolete revisions were excluded while stale chunks remained indexed. [Details](g3-search-load-2026-12-04.md)
- 🟢 [Done] At 100,000 items and 20 clients, lexical p95 was 331 ms and hybrid with literal matches was 319 ms. Vector fallback timed out in 0/20 requests. Reverified obsolete revision exclusion before index updates. [Details](g3-search-retest-2026-12-04.md)
- 🟢 [Done] Recovered a missing character in identifiers with numeric suffixes at 10,000 and 100,000 Records and 20 concurrent clients. Both runs hit 20/20 in the top ten with no typo-query timeouts. Reverified obsolete revision exclusion before index updates. [API and load results](hybrid-search.md#g3-missing-character-load-test--g3-文字欠落の負荷試験--g3-缺字负载测试)
- 🟢 [Done] Measured obsolete revision exclusion, job wait and replacement indexing percentiles for 12 concurrent Source corrections at 10,000 and 100,000 Records. Both runs returned zero obsolete revisions and the real Worker returned 12/12 Relations to candidate status. [Trilingual results](g3-correction-burst-2026-12-04.md)
- 🟢 [Done] Measured overlapping search with 20 readers and 12 Source corrections at 10,000 and 100,000 Records. Post-correction probes found no obsolete revisions. Recorded Worker backlog, queue wait and replacement visibility. [Trilingual results](g3-search-correction-overlap-2026-12-05.md)
- 🟢 [Done] Filtered below-threshold chunks before exact vector aggregation. On the synthetic 100,000-Record/20-client test, p95 went from 3,512 to 553 ms. Unified revalidation timestamps on the database clock and observed all 12 Relations return to candidate. [Trilingual results](hybrid-search.md#exact-vector-fallback--厳密ベクトル補完--精确向量补充)
- 🟢 [Done] Indexed exact procedure and edition-series scopes. At 100K Records and 20 concurrent clients, procedure-scoped vector fallback p95 fell from 341 to 28–29 ms, with 100/100 complete hits per path and zero obsolete editions returned after correction. [Trilingual measurements](hybrid-search.md#indexed-procedure-and-series-scope--手順版系列の索引--规程与版本系列索引)
- 🟢 [Done] Added HNSW and term-matched candidates to unscoped vector fallback. At 100K Records and 20 clients, p95 fell from 438 to 50–59 ms and top-10 hits rose from 50/84 to 79/84. No obsolete versions appeared in 20 post-correction probes while old chunks remained. [Trilingual measurements](hybrid-search.md#unscoped-vector-fallback--範囲指定なしのベクトル補完--无范围向量补充)
- 🟢 [Done] At 100K Records and 20 clients with trilingual manual excerpts, top-ten hits without intact terms rose from 0/72 to 72/72 and false hits fell from 16/48 to 0/48. Correction-overlap p95 rose from 32 to 49–112 ms. Retrieved all three replacements with zero obsolete versions. [Trilingual measurements](hybrid-search.md#manual-search-with-no-intact-terms--完全一致語のない実文書検索--无完整词项的实文档搜索)
- 🟢 [Done] Ran trilingual Kubernetes queries at 100K Records with 20 clients and 12 corrections across four waves. Top-ten hits rose from 117/192 to 144/192 and false hits fell from 11/72 to 0/72. Correction-overlap p95 fell from 406 to 101–129 ms and index catch-up p95 from 569 to 110–194 ms. No obsolete versions returned while old chunks remained. [Trilingual measurements](hybrid-search.md#natural-queries-during-repeated-corrections--自然な照会と連続訂正--自然查询与连续更正)
- 🟢 [Done] Added word segmentation and a bigram index for natural Japanese and Chinese questions. On 100K Records including 18 manual pages, about 66 seconds of corrections with 20 clients hit 96/96 per language with zero false hits. Search p95 under corrections was 238 ms and index catch-up p95 was 206 ms. No obsolete versions returned in 8,832 probes. [Trilingual measurements](hybrid-search.md#japanese-and-chinese-question-segmentation--日本語中国語の自然な照会の語分割--日语和中文自然查询分词)
- 🟢 [Done] Tuned pending GIN entries on trigram and CJK indexes. Search p95 and index catch-up improved under repeated corrections at 100K Records and 20 clients. Each language retained 96/96 hits and obsolete returns stayed at zero. A separate Git corpus exposed an unsupported English match that now gets filtered out. [Trilingual measurements](g3-search-gin-2026-12-09.md)
- 🟢 [Done] Added adjacent-term recovery, intersections for saturated cues and local corroboration for Japanese and Simplified Chinese. Verified the five missed Git questions and retested fresh MDN pages and corrections at 100K Records with 20 readers. [Trilingual measurements](g3-cjk-context-2026-12-09.md)
- 🟢 [Done] Reused CJK candidate ID lists and checked for literal cues before proximity scoring. At 100K Records and 20 readers during corrections, search p95 fell from 76.4 to 71.3 ms and index catch-up p95 from 108.0 to 92.5 ms. Git and MDN held 48/48 per language, with zero false hits and obsolete returns. [Trilingual measurements](g3-cjk-performance-2026-12-09.md)
- 🟢 [Done] Ranked CJK results using nearby terms and cosine from the same chunk. Pro Git top-one hits improved from 136/144 to 144/144. Measured fresh multi-chunk manuals and sustained corrections at 100K Records with 20 readers. Zero obsolete versions returned. [Trilingual measurements](g3-context-ranking-2026-12-09.md)
- 🟢 [Done] Added deduplicated paragraph indexing for long prose and retrieved English candidates by topical term. At 100K Records and 20 readers, observer first hits rose from 112/144 to 144/144. Git and MDN also hit 144/144 each, with zero false hits across the three. Retested obsolete-revision exclusion during corrections with fixed resources. [Trilingual measurements](g3-long-passages-2026-12-09.md)
- 🟢 [Done] Skip windows starting in exact JSON mirrors when building new indexes. Repeated load tests with previously unused manual pages and synthetic long documents at 10,000 Records and 20 readers reduced chunks from 83,333 to 69,996, kept 144/144 first hits and returned zero obsolete revisions during corrections. [Trilingual measurements](g3-mirrored-prose-2026-12-10.md)
- 🟢 [Done] Preserved unique JSON fields while skipping duplicate prose windows. At 100,000 mixed Records and 20 clients, chunks fell from 777,076 to 765,617, first-place hits held at 144/144, and 0/10,560 post-correction reads returned an obsolete revision. Total allocation and post-load search p95 still need repeat measurements. [Trilingual results](g3-mixed-prose-2026-12-11.md)
- 🟢 [Done] Reduced hybrid search work for counting and duplicate scoring. At 100,000 mixed Records, the two revised runs had first-pass p95 of 76.6–91.7 ms and warmed p95 of 42.5–54.2 ms. HNSW allocation varied across builds with identical vectors and input order. [Trilingual results](g3-search-phases-2026-12-11.md)
- 🟢 [Done] Alternated four 100,000-Record, 20-client trials with 108 corrections in 36 waves each. The highest revalidation wait p95 fell from 496.4 to 42.1 ms and the highest index catch-up p95 fell from 153.1 to 111.8 ms. A shared-index comparison reproduced the wait gain and saw higher catch-up p95. No obsolete revisions returned in 290,861 guarded reads across six trials. [Trilingual results](g3-sustained-corrections-2026-12-11.md)
- 🟢 [Done] In four 100,000-Record and 20-client correction trials with the same initial index, search admission represented about 70% of the slowest 5% of reads. Deduplicating CJK runs lowered replacement Record API p95 from 254–259 to 149–161 ms. Obsolete returns were 0/64,215. [Trilingual measurements](g3-search-latency-2026-12-12.md)
- 🟢 [Done] Attribute occupied search-slot time to individual queries and capture their execution plans and buffer counts after each correction run. Identified high-cost English trigram and Japanese CJK candidate probes at 100,000 Records and 20 clients. [Trilingual measurements](g3-search-plans-2026-12-12.md)
- 🔴 [Later] Measure planning and execution separately for frequent-term candidate probes under concurrent corrections. Keep a rewrite only after repeated shared-index trials improve search p95 and admission wait without increasing index catch-up.
- 🔴 [Later] Database least privilege, audit coverage and retention, restore drills, migration rollback, and operational metrics.
- 🔴 [Later] Verify XServer VPS Cloud extensions, connectivity, and backup capabilities. Implement the HTTPS boundary between App VPS + Managed PostgreSQL + NFS and standard VPS Workers.
- 🔴 [Later] Select an object storage approach. NFS, backups, and S3 APIs have separate roles.
- 🔴 [Later] Run a two-week pilot with at least two independent users and measure onboarding, correction, and investigation time.
- 🔴 [Later] Finalize distribution licensing, external data terms, and deletion, withdrawal, and retention policies.

**Acceptance.** Meet the SLO and recovery objectives in a fixed environment. Users continue to use corrections and evidence tracing. Document costs, incident response, and limitations. If the pilot shows insufficient value, narrow the scope to a storage API or data-management platform and stop expanding the standalone database feature set.

## G4 — Expansion after validation

- 🔴 [Later] Asset processing, media metadata extraction, and derived Asset lineage. Deferred from the earlier Next list.
- 🔴 [Later] Staging for more than 10,000 Events, streaming import/export, and large asynchronous Snapshots and splits.
- 🔴 [Later] Incremental WordPress sync and retries, trainer callbacks, training run comparison, and checkpoint details.
- 🔴 [Later] Versioned Data Refinery assessments and eligibility by rights and purpose. Adopt coverage or information gain if they improve on simple selection.
- 🔴 [Later] Consider multi-organization SaaS, safeguards such as RLS, partitioning, and distribution based on measured needs.

## Research track — independent of the database release

- 🟢 [Done] Tested WhiteMatter-inspired sharing of revision- and profile-pinned evidence fragments. All 300 synthetic packs matched uncached rendering. [Trilingual results](evidence-fragment-pool.md)
- 🟢 [Done] Tested PHOTON-inspired hierarchical evidence filtering with final checks on original entries. Seven synthetic cases matched a flat scan. [Trilingual results](hierarchical-evidence.md)
- 🟢 [Done] Offline experiment resumes bounded follow-ups for topics affected by corrections, withdrawals, or conflicts. Matched the full scan on three affected topics out of 100. [Design and verification](evidence-followups.md)
- 🟢 [Done] Offline evaluation of recurrent-state lineage inspired by RWKV-7. Reuse on append and rebuild on correction, withdrawal, or permission changes. All six cases matched full replay. [Details](rwkv-recurrent-evidence.md)
- 🟢 [Done] Compared state reuse with full replay using pinned RWKV-7 World 0.1B weights. Measured answer and citation accuracy, latency, state size, and peak RSS in three languages. Corrections, withdrawals, and permission downgrades started from fresh state. [Details](rwkv-recurrent-evidence.md)
- 🔴 [Later] Evaluate real documents and instruction-tuned models for citation accuracy in free-form answers, long contexts, and state invalidation across workers after permission changes. Keep the feature on the research track.

- 🔴 [Later] Semantic condensation SC-0–SC-2. Compare volume and contextual diversity, extract concepts conditionally, match existing concepts, and bound repeated searches. Evaluate on held-out cases and keep generated examples separate from independent evidence. [Details](semantic-condensation-and-concept-discovery.md)

- 🟢 [Done] **Incremental evidence-pack rebuild (offline).** `bun experiments/evidence-delta.js`. With fixed dependencies across 1,000 synthetic packs, a correction, withdrawal, or approval revocation rebuilt two packs each, an addition rebuilt one, and an unrelated change rebuilt zero. Broad changes and missing history triggered a full rebuild, using an authoritative snapshot for missing history. All outcomes matched a full rebuild. Counts measure packs processed only.
- 🟢 [Done] Applied RISA dependency-level invalidation and reuse conditions, and SARA Engine matched-input comparisons, to synthetic evidence-pack replay. All 664 responses matched full recomputation across revisions, permissions, and withdrawals. [Details](related-projects-evidence-cache-2026-12-04.md)
- 🔴 [Later] Compare incremental and full rebuilds on real data after pinning and invalidation are available. Include index maintenance, verification, and rebuild time and memory. Require zero reused withdrawn evidence. Evaluate separating reasoning and verbalization with evidence packs, and study local backpropagation independently.

- 🟢 [Done] **Evidence budgeting and routing (offline).** `bun experiments/evidence-routing.js`. Extract evidence for confirmed ID lookups. Escalate missing, ambiguous, over-budget, or unsupported cases. Use corrected evidence after incremental rebuild and block the compact path after withdrawal. Synthetic JSON shrank from 95 to 52 UTF-8 bytes.
- 🔴 [Later] Compare against fixed routing with real models. Measure quality, input tokens, total cost including follow-up review, and latency. Compare quantization, KV management, and speculative decoding after choosing an inference server.

- 🟢 [Done] **Quality-gated evidence-pack pruning (offline).** `bun experiments/evidence-pruning.js`. Separate candidate selection and validation queries. Accept compaction only when evidence, versions, and routes agree with the original. Synthetic results shrank from six to three entries and 305 to 154 bytes. A fixed three-entry control regressed on a mixed Chinese/English query and fell back to the original.
- 🔴 [Later] If a trainer is introduced, compare full-width, small-width from initialization, and random pruning at the same training stage. Include search and failed branches in GPU time to reach equal quality.

- 🟢 [Done] **Explicit stopping criteria for evidence lookups (offline).** Inspired by CRAM §4.2, the fast path requires a unique match for each requested evidence ID. Escalate missing, ambiguous, or over-budget cases. `bun experiments/evidence-stop.js` required two lookups versus scanning 1,000 entries with a prebuilt index. End-to-end speed remains unmeasured. [Paper](https://arxiv.org/html/2611.17309v1)
- 🔴 [Later] Before production adoption, guarantee the same snapshot, permission boundary, and version pins. Compare against full scanning including index construction and updates.

- 🟢 [Done] **Paired evaluation and candidate rollback.** Applied an evaluation method from the self-weight-editing paper to the evidence pruning experiment. Log input hashes, before/after outcomes for every query, and rejection reasons. A validation set that rejects all candidates prevents false adoption. Run `bun experiments/evidence-pruning.js --json`. [Paper](https://arxiv.org/html/2611.21885v1) [Details](paired-evidence-evaluation-progress-2026-11-19.md)
- 🔴 [Later] Separate exploration, selection, and final evaluation for real models. Use paired runs with identical seeds and token budgets and measure total cost and domain regressions. Keep weight self-editing independent of automated production database changes.

- 🟢 [Done] Adapted StepJEPA’s intermediate-state interventions into a research diagnostic that replaces or removes a link in a chain of evidence. Across 18 synthetic trilingual cases with a local model, replacing the link yielded 6/6 correct answers and 3/6 complete citations. Removing the link yielded 0/6 abstentions. [Trilingual results](stepjepa-evidence-intervention-2026-12-11.md)

- 🟢 [Done] **Explainable retrieval ranking and reconstruction.** Applied iWSP's explicit computation and reconstruction-audit ideas to retrieval. Score title and body matches separately and report contributions. On synthetic trilingual fixtures, compared against ID order and independently reconstructed rankings. Run `bun experiments/interpretable-ranking.js`. [Paper](https://arxiv.org/html/2611.18114v1)
- 🔴 [Later] Compare lexical ordering, explainable ranking, and hybrid embeddings on the fixed G2 set. Include misleading titles, spelling variants, corrections, and withdrawals, and verify quality and reproducibility before production use.

- 🟢 [Done] **Evolution strategies for ranking weights.** Applied the perturbation, evaluation, and update loop from Evolution Strategies at Scale §3 to title/body weighting offline. Fixed weights, grid search, and evolution strategies each scored top-1 on 3 of 6 held-out cases. Grid search took five tuning evaluations, evolution strategies took 65, and all excluded every simulated invalid source. Run `bun experiments/ranking-evolution.js`. The trial did not establish an advantage for evolution strategies. [Paper](https://arxiv.org/html/2509.24372v3)
- 🔴 [Later] Re-evaluate evolution strategies with equal evaluation budgets, multiple seeds, and an independent held-out set as ranking features and tuning dimensions grow.

- 🔴 [Later] Structure, Delta, Transformation, structural sharing, discovery of unknown relations, factorization, and composition.
- 🔴 [Later] Cross-modal Factors, self-organizing Units and Assemblies, Stability, Replay, and Spectral scoring.
- 🟢 [Done] Tested review candidate selection with fixed anchors on synthetic data. [Details](platonic-anchor-selection.md)
- 🔴 [Later] Compare against random and stratified selection at equal budgets on real cross-modal data split by original source. Measure which attributes anchor-based selection misses.
- 🔴 [Later] Fractal Canopy FC-0–5, HLC-0–4, ICP-0–5, SNN-L0–5, and RISA/SARA Engine.

See the [archived roadmap](roadmap-archive-2026-09-05.md) and research documents for detailed tasks and stage names. Define one hypothesis, a simple baseline, a held-out split, a compute budget, and failure criteria before each study. Add a production schema only after a small experiment demonstrates value. G0–G3 must remain viable if research fails.

## Progress update rules

1. Mark unfinished work Next only for the active gate. Promote later items when their dependencies are complete.
2. When marking an item Done, record the changes, migrations, test commands, results, and remaining limitations in the progress report.
3. Evaluate correct corrections, reproducible evidence, and reduced user effort. API and table counts are implementation details.
4. Decide whether to continue or narrow scope at each gate. Research additions cannot substitute for unmet acceptance criteria. Update all three language editions together.
