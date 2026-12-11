CREATE OR REPLACE FUNCTION dataset.search_cjk_bigrams(document text) RETURNS text[]
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT CASE WHEN octet_length(document) = char_length(document) THEN ARRAY[]::text[] ELSE ARRAY(
    SELECT DISTINCT grams.pair
    FROM (
      SELECT DISTINCT part[1] COLLATE "C" AS segment
      FROM regexp_matches(document COLLATE "C",
        U&'[\3040-\30FF\3400-\4DBF\4E00-\9FFF\F900-\FAFF\+020000-\+0323AF]{2,}', 'g') AS runs(part)
    ) runs
    CROSS JOIN LATERAL (
      SELECT letter || lead(letter) OVER (ORDER BY position) AS pair
      FROM unnest(string_to_array(runs.segment, NULL)) WITH ORDINALITY AS points(letter, position)
    ) grams
    WHERE grams.pair IS NOT NULL
  ) END;
$$;
