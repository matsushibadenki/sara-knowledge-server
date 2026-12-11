CREATE FUNCTION memory.notify_evidence_revalidation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('sara_evidence_revalidation', '');
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER evidence_revalidation_notify
AFTER INSERT ON memory.evidence_revalidation_jobs
FOR EACH STATEMENT EXECUTE FUNCTION memory.notify_evidence_revalidation();
