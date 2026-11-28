-- ============================================================================
-- Migration 010: Engagement Quick Wins — Reactions JSONB + Atomic RPC
-- Idempotent & Non-Destructive — preserves all existing rows.
-- ============================================================================

ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{"brabo":0,"absurdo":0,"respeito":0}'::jsonb;

CREATE OR REPLACE FUNCTION public.increment_moment_reaction(
  p_moment_id UUID,
  p_kind TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reactions JSONB;
BEGIN
  IF p_kind NOT IN ('brabo', 'absurdo', 'respeito') THEN
    RAISE EXCEPTION 'Tipo de reação inválido: %. Use brabo, absurdo ou respeito.', p_kind
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.moments
  SET reactions = jsonb_set(
    COALESCE(reactions, '{"brabo":0,"absurdo":0,"respeito":0}'::jsonb),
    ARRAY[p_kind],
    to_jsonb(COALESCE((reactions->>p_kind)::INTEGER, 0) + 1),
    TRUE
  )
  WHERE id = p_moment_id
  RETURNING reactions INTO v_reactions;

  RETURN v_reactions;
END;
$$;

-- VERIFY:
-- SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'moments' AND column_name = 'reactions';
-- SELECT proname FROM pg_proc WHERE proname = 'increment_moment_reaction';
