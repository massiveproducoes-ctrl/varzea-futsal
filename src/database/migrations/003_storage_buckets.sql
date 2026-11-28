-- ============================================================================
-- Migration 003: Supabase Storage Buckets & Access Policies
-- References: C03, D06, RF10, RF11, RF12, RN02
-- ============================================================================

-- 1. Public editorial media bucket (team badges, avatars, venue photos, 9:16 covers)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'public-media',
  'public-media',
  TRUE,
  3145728, -- 3 MB
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Private submission proofs bucket (accessed exclusively via short-lived Signed URLs in admin API)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'submission-proofs',
  'submission-proofs',
  FALSE,
  5242880, -- 5 MB
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access ONLY for objects inside public-media; submission-proofs stays completely private.
DROP POLICY IF EXISTS "public_read_public_media_objects" ON storage.objects;
CREATE POLICY "public_read_public_media_objects"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'public-media');
