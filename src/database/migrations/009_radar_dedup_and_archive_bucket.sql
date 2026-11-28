-- ============================================================================
-- Migration 009: Canonical Source URL Dedup + Tournament Archives Bucket
-- Idempotent & Non-Destructive — preserves all existing rows.
-- ============================================================================

-- NOTE: no lower(): Instagram/YouTube IDs are case-sensitive. The backend re-canonicalizes
--       (canonicalizeMediaUrl) on every write; this backfill is only a best-effort seed.
-- 1. submissions.source_url_canonical + safe backfill + conditional UNIQUE index
ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS source_url_canonical TEXT;

UPDATE public.submissions
SET source_url_canonical = NULLIF(
  regexp_replace(
    regexp_replace(
      trim(COALESCE(NULLIF(trim(payload->>'external_url'), ''), NULLIF(trim(proof_url), ''))),
      '[?#].*$',
      ''
    ),
    '/+$',
    ''
  ),
  ''
)
WHERE source_url_canonical IS NULL
  AND COALESCE(NULLIF(trim(payload->>'external_url'), ''), NULLIF(trim(proof_url), '')) IS NOT NULL;

DO $$
DECLARE
  v_dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_dup_count
  FROM (
    SELECT source_url_canonical
    FROM public.submissions
    WHERE source_url_canonical IS NOT NULL
    GROUP BY source_url_canonical
    HAVING COUNT(*) > 1
  ) dup;

  IF v_dup_count = 0 THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_submissions_source_url_canonical ON public.submissions (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  ELSE
    RAISE NOTICE 'submissions possui % URL(s) canônica(s) duplicada(s); criando índice não-único idx_submissions_source_url_canonical.', v_dup_count;
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_submissions_source_url_canonical ON public.submissions (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  END IF;
END $$;

-- 2. moments.source_url_canonical + safe backfill + conditional UNIQUE index
ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS source_url_canonical TEXT;

UPDATE public.moments
SET source_url_canonical = NULLIF(
  regexp_replace(
    regexp_replace(
      trim(external_url),
      '[?#].*$',
      ''
    ),
    '/+$',
    ''
  ),
  ''
)
WHERE source_url_canonical IS NULL
  AND external_url IS NOT NULL
  AND trim(external_url) <> '';

DO $$
DECLARE
  v_dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_dup_count
  FROM (
    SELECT source_url_canonical
    FROM public.moments
    WHERE source_url_canonical IS NOT NULL
    GROUP BY source_url_canonical
    HAVING COUNT(*) > 1
  ) dup;

  IF v_dup_count = 0 THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_moments_source_url_canonical ON public.moments (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  ELSE
    RAISE NOTICE 'moments possui % URL(s) canônica(s) duplicada(s); criando índice não-único idx_moments_source_url_canonical.', v_dup_count;
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_moments_source_url_canonical ON public.moments (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  END IF;
END $$;

-- 3. Public Storage Bucket: tournament-archives (images + PDF up to 10 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tournament-archives',
  'tournament-archives',
  TRUE,
  10485760,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'public_read_tournament_archives_bucket'
  ) THEN
    CREATE POLICY "public_read_tournament_archives_bucket"
      ON storage.objects
      FOR SELECT
      USING (bucket_id = 'tournament-archives');
  END IF;
END $$;

-- VERIFY:
-- SELECT indexname, indexdef FROM pg_indexes WHERE tablename IN ('submissions', 'moments') AND indexname LIKE '%source_url_canonical%';
-- SELECT id, name, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'tournament-archives';
