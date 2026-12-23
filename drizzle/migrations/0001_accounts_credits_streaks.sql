ALTER TABLE public.tests ADD COLUMN user_id UUID;
ALTER TABLE public.attempts ADD COLUMN user_id UUID;

CREATE INDEX tests_user_idx ON public.tests (user_id, created_at DESC);
CREATE INDEX attempts_user_idx ON public.attempts (user_id, created_at DESC);

-- Per-identity freemium state: daily AI credits, share bonus and study streak.
-- Server-only access (no anon/authenticated grants, RLS on with no policies).
CREATE TABLE public.app_state (
  identity_key TEXT PRIMARY KEY,
  credits_date DATE NOT NULL DEFAULT CURRENT_DATE,
  credits_remaining INTEGER NOT NULL DEFAULT 5,
  shares_date DATE,
  streak INTEGER NOT NULL DEFAULT 0,
  last_active_date DATE,
  total_generations INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.app_state TO service_role;

COMMENT ON COLUMN public.tests.user_id IS 'Optional account owner: set when the creator signs in; anonymous device rows keep it NULL';
COMMENT ON COLUMN public.attempts.user_id IS 'Optional account owner: set when the creator signs in; anonymous device rows keep it NULL';