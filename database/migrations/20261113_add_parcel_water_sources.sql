-- Apply before deploying the backend that reads/writes these columns.
-- Water data is stored only in PostgreSQL; Google Sheet A:P is unchanged.
BEGIN;

ALTER TABLE app.parcels
  ADD COLUMN water_sources text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN water_source_other text;

ALTER TABLE app.parcels
  ADD CONSTRAINT parcels_water_sources_chk CHECK (
    cardinality(water_sources) <= 6
    AND (cardinality(water_sources) = 0 OR array_ndims(water_sources) = 1)
    AND array_position(water_sources, NULL) IS NULL
    AND water_sources <@ ARRAY['rain','irrigation','surface','pond','groundwater','other']::text[]
  ),
  ADD CONSTRAINT parcels_water_source_other_chk CHECK (
    CASE WHEN 'other' = ANY(water_sources)
      THEN water_source_other IS NOT NULL
        AND char_length(btrim(water_source_other)) BETWEEN 1 AND 200
      ELSE water_source_other IS NULL
    END
  );

COMMIT;
