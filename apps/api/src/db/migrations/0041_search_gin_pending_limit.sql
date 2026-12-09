-- Bound read amplification while preserving buffered GIN updates.
ALTER INDEX "dataset"."record_versions_lexical_idx" SET (gin_pending_list_limit = 256);--> statement-breakpoint
ALTER INDEX "dataset"."record_versions_cjk_bigrams_idx" SET (gin_pending_list_limit = 256);
