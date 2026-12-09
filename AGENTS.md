<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Ambrace web app rules

Read `README.md` first; it is the source of truth. The rules that matter most:

- **Static export only.** `output: "export"` to S3 + CloudFront. No Next.js server: no proxy, route handlers, server actions or dynamic `[id]` pages (use `?id=`).
- **Sign-in is Amazon Cognito via AWS Amplify** (`lib/auth/`), not Clerk. API calls send the Cognito **access token** (`getAuthToken` in `lib/api/axios.ts`).
- **Frozen voice engine.** Files listed in `scripts/freeze-engine.mjs` are checksummed by `tests/frozen-engine.test.ts`. Change them only deliberately, with a test, then `npm run engine:freeze`.
- **No score.** Feedback is per-concept stages (starting, building, secure, extending) written by the backend from the transcript. Accounts are `student` or `teacher` only.
- **Gemini keys never reach the browser.** The backend mints a short-lived, constrained Live token.
- **Privacy.** No transcripts, names, school details or phone numbers in PostHog or logs (`docs/analytics.md`).
- **Brand.** Ember (`#FF6B4A`) is the student's one forward action; Ink text on Ember; no gradients or glows. Tokens in `app/globals.css`, logos in `public/brand/`.
- **Checks before handing over:** `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
