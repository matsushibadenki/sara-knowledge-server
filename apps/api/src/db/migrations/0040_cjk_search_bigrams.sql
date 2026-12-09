CREATE FUNCTION "dataset"."search_cjk_bigrams"(document text)
RETURNS text[]
LANGUAGE plpgsql IMMUTABLE STRICT PARALLEL SAFE
AS $$
DECLARE
  previous text;
  point text;
  code_point int;
  grams text[] := ARRAY[]::text[];
BEGIN
  IF octet_length(document) = char_length(document) THEN
    RETURN grams;
  END IF;
  FOREACH point IN ARRAY string_to_array(document, NULL) LOOP
    code_point := ascii(point);
    -- Kana, unified and compatibility ideographs, and supplementary Han.
    IF code_point BETWEEN 12352 AND 12543 OR code_point BETWEEN 13312 AND 19903
        OR code_point BETWEEN 19968 AND 40959 OR code_point BETWEEN 63744 AND 64255
        OR code_point BETWEEN 131072 AND 205743 THEN
      IF previous IS NOT NULL THEN
        grams := array_append(grams, previous || point);
      END IF;
      previous := point;
    ELSE
      previous := NULL;
    END IF;
  END LOOP;
  RETURN ARRAY(SELECT DISTINCT gram FROM unnest(grams) AS parts(gram));
END
$$;--> statement-breakpoint
ALTER TABLE "dataset"."record_versions" ADD COLUMN "cjk_search_bigrams" text[] GENERATED ALWAYS AS (dataset.search_cjk_bigrams(lower(normalize(coalesce("context_snapshot"->>'title','') || ' ' || coalesce("plain_text",'') || ' ' || "content"::text, NFKC)))) STORED;--> statement-breakpoint
CREATE INDEX "record_versions_cjk_bigrams_idx" ON "dataset"."record_versions" USING gin ("cjk_search_bigrams") WHERE "dataset"."record_versions"."is_current" AND "dataset"."record_versions"."deleted_at" IS NULL;
