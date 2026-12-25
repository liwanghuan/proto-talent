# ProtoTalent: Job-Readiness MVP (demo)

Built from [`SKILL.md`](SKILL.md). A student uploads a resume, picks a role and pastes a JD. The app then produces a skill-gap diagnosis and readiness score, a 2–4 week plan, a mock interview and a report.

## Run locally

Requires Node 20+.

```bash
npm install
cp .env.example .env      # skip if .env already exists
npm run setup             # creates the SQLite DB and seeds an invite code + admin
npm run dev               # http://localhost:3000
```

- **Student:** go to *Log in*, enter any email and invite code `PILOT2026`. In dev, the magic link appears on the page (and in the server console).
- **Admin:** log in with `admin@prototalent.local` (no invite code needed). You land on `/admin`.
- On the upload step, "or use a sample" and "Fill sample JD" load the synthetic fixtures. Real PDF/DOCX uploads work too.

### AI providers
Set one API key in `.env` and restart. With no key, every AI step uses a **deterministic mock** (keyword heuristics) and a yellow banner says so.

| Provider | Key in `.env` | Default models (main / light) | Notes |
|---|---|---|---|
| Claude (Anthropic) | `ANTHROPIC_API_KEY` | `claude-sonnet-5-5` / `claude-haiku-5-5` | Default when its key is set |
| DeepSeek | `DEEPSEEK_API_KEY` | `deepseek-v4-pro` / `deepseek-flash` | Reachable from mainland China |
| Qwen (Alibaba Cloud Model Studio) | `DASHSCOPE_API_KEY` | `qwen-plus` / `qwen-flash` | Reachable from mainland China. Set `QWEN_BASE_URL` to your key's region |

- With several keys set, `LLM_PROVIDER=auto` picks Claude, then DeepSeek, then Qwen. Set `LLM_PROVIDER` to `anthropic`, `deepseek`, `qwen` or `mock` to choose one.
- `LLM_MODEL_MAIN` / `LLM_MODEL_LIGHT` override the active provider's models.
- Qwen has no built-in prices, so the admin cost figures stay at $0 until you set `LLM_PRICES` (see `.env.example`).
- The admin dashboard shows which provider is active.

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Vitest unit + offline acceptance tests (5 fixtures × 3 roles) |
| `npm run test:e2e` | Playwright full-flow test, desktop + mobile (needs Playwright browsers) |
| `npm run typecheck` | TypeScript strict check |
| `npm run jobs:followups` | Day-14/45 outcome follow-up emails (printed to the console) |
| `npm run jobs:retention` | Deletes student data older than 12 months |
| `npm run db:reset` | Wipes and reseeds the local DB |

GitHub Actions (`.github/workflows/ci.yml`) runs the typecheck, unit tests, production build and end-to-end tests on every pull request and on `main`. It uses the mock AI provider, so it needs no API keys.

## Where things are
- `lib/scoring/readiness.ts`: readiness score and gap priority (pure functions, §7)
- `lib/llm/`: client wrapper (validation, retry, cost logging), one prompt + zod schema per task, mock provider
- `lib/diagnosis/`: pipeline, verbatim-quote enforcement, resume-rewrite fabrication check
- `lib/interview/engine.ts`: interview state machine (follow-up rules, scoring means)
- `components/JobCoach.tsx` and `app/api/diagnosis/[id]/coach/route.ts` provide the job-search coach on the diagnosis page
- `lib/coach/jobCoach.ts`, `lib/llm/prompts/jobCoach.ts` and `lib/llm/schemas/jobCoach.ts` assemble and validate the coach context and replies
- `lib/privacy/`: contact redaction, AES-GCM resume encryption, consent text, hard delete
- `lib/skills/taxonomy/*.json`, `lib/skills/resources.json`, `fixtures/`: **placeholders** for the founder to replace (§14)
- `docs/backlog.md`: open questions and deferred items · `docs/progress.md`: status
