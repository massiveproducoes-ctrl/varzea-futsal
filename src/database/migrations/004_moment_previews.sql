-- ============================================================================
-- Migration 004: Moment Animated Previews (MP4/WebP) & Schema Sync
-- ============================================================================

-- 1. Sync public.moments columns for community submissions and animated previews
ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS context TEXT,
  ADD COLUMN IF NOT EXISTS creator_name TEXT,
  ADD COLUMN IF NOT EXISTS preview_url TEXT;

-- 2. Allow moments to be published before thumbnail/duration/creator_id are populated
ALTER TABLE public.moments
  ALTER COLUMN thumbnail_url DROP NOT NULL,
  ALTER COLUMN duration_seconds DROP NOT NULL,
  ALTER COLUMN creator_id DROP NOT NULL;

-- 3. Public Supabase Storage bucket for generated MP4 previews and WebP posters
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'moment-previews',
  'moment-previews',
  TRUE,
  5242880, -- 5 MB
  ARRAY['video/mp4', 'image/webp', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 4. Public read policy for moment-previews objects
DROP POLICY IF EXISTS "public_read_moment_previews_objects" ON storage.objects;
CREATE POLICY "public_read_moment_previews_objects"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'moment-previews');
