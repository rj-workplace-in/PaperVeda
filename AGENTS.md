<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules

- Identity: anonymous device UUID in localStorage by default, with OPTIONAL email/password sign-in; tests/attempts carry device_id plus nullable user_id, and sign-in claims the device's rows via `claimDeviceData`. Why: the app must work without an account.
- Freemium state (daily credits, share bonus, streak) lives in `public.app_state` keyed `device:<uuid>`/`user:<uuid>`, server-only (RLS on, no client grants), enforced in `generateTest`; rules are pure functions in `src/lib/credit-logic.ts` covered by `src/test/credits.test.ts`. Why: credits must not be editable from the browser.
- App pages render inside `AppShell` (sidebar + credit badge); language and auth come from `src/lib/providers.tsx`. `/print/$testId` is a light, watermarked print layout exported via the browser's Save as PDF.
- All Lovable AI Gateway calls stay server-side. The provider is created per request in `src/server/gateway.server.ts`; the exam generator (`src/lib/generate-test.functions.ts`) pins `google/gemini-3.8-flash` and parses its JSON defensively with zod-free coercion — keep parsing tolerant, never trust model output shape.
- Long papers are generated in stages: one analysis call (key points, may carry the uploaded media), then one ~25-question call per batch — one batch per difficulty tier, extra batches when a tier needs more than 25. Batches run sequentially; do not cap any batch at the exam's default `questionCount`.
- Generated tests are stored as one JSONB blob in `public.tests.questions`; attempts store per-question choices plus duration in `public.attempts.answers`. Topic-level weakness stats are computed client-side in `src/lib/progress.ts`, not stored.
- tsconfig has `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature` and `exactOptionalPropertyTypes`: index arrays defensively, use bracket notation for index-signature records, and type optional fields as `field?: T | undefined` when callers pass explicit undefined.
