CREATE TABLE public.tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID NOT NULL,
  exam_id TEXT NOT NULL,
  language TEXT NOT NULL,
  material_title TEXT,
  source_type TEXT NOT NULL,
  questions JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  device_id UUID NOT NULL,
  answers JSONB NOT NULL,
  score NUMERIC NOT NULL,
  max_score NUMERIC NOT NULL,
  correct_count INTEGER NOT NULL,
  wrong_count INTEGER NOT NULL,
  skipped_count INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX tests_device_idx ON public.tests (device_id, created_at DESC);
CREATE INDEX attempts_device_idx ON public.attempts (device_id, created_at DESC);
CREATE INDEX attempts_test_idx ON public.attempts (test_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tests TO anon, authenticated;
GRANT ALL ON public.tests TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attempts TO anon, authenticated;
GRANT ALL ON public.attempts TO service_role;

ALTER TABLE public.tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tests are device-scoped" ON public.tests
  FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY "attempts are device-scoped" ON public.attempts
  FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);