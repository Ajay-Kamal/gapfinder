# GapFinder AI

GapFinder helps students identify knowledge gaps and focus their study time. Upload course materials, take a diagnostic quiz, review topic-level results, and follow a revision plan that updates as you learn.

## What it does

- Accepts syllabi, study materials, and past papers as PDF or TXT files.
- Builds a topic map from a syllabus.
- Generates source-grounded quizzes and topic explanations.
- Tracks quiz results and highlights strong, moderate, and weak topics.
- Creates revision plans based on topic performance and past-paper frequency.

## How it works

GapFinder uses Supabase for authentication, database storage, and private file storage. PostgreSQL with pgvector retrieves relevant excerpts from uploaded materials. Gemini creates embeddings; Groq generates structured AI responses.

Retrieval and generation are kept separate: quiz questions, revision activities, and explanations are based on retrieved excerpts. If the uploaded material does not cover a topic, the app should say so rather than fill in an answer from general knowledge. Quiz scoring is deterministic and uses the stored correct answers.

## Requirements

- Node.js 20 or newer
- A Supabase project
- A Gemini API key for embeddings
- A Groq API key for AI-generated content

## Local setup

### 1. Configure Supabase

In the Supabase SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql) once. It sets up the tables, row-level security policies, pgvector retrieval functions, and the private `materials` storage bucket.

For quick local registration, you can disable email confirmation under **Authentication → Providers → Email**. For a real deployment, configure email confirmation and redirect URLs to match your app.

### 2. Configure environment variables

Copy the example file and fill in the values:

```powershell
Copy-Item .env.example .env.local
```

Set these values in `.env.local`:

| Variable                        | Purpose                                               |
| ------------------------------- | ----------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase project URL                                  |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable/anon key                         |
| `GEMINI_API_KEY`                | Server-side embeddings                                |
| `GROQ_API_KEY`                  | Server-side AI generation                             |
| `GROQ_MODEL`                    | Optional Groq model; defaults to `openai/gpt-oss-20b` |
| `SUPABASE_SERVICE_ROLE_KEY`     | Optional; required only by the demo seed script       |

Keep `.env.local` private. Never expose the Supabase service-role key in client-side code or commit any real API keys.

### 3. Install and start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), register, and create a subject to get started.

### Optional: create the demo account

Add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`, then run:

```bash
npm run seed
```

The script creates `demo@gapfinder.dev` with password `Demo@12345`. This account is for development and demos only; do not use these credentials in production.

## Typical workflow

1. Create a subject.
2. Upload the syllabus to generate its topic map.
3. Upload relevant notes or textbook chapters.
4. Upload past papers to estimate topic frequency.
5. Generate and complete a diagnostic quiz.
6. Review topic gaps, ask for source-grounded explanations, and create a revision plan.
7. Re-test to update your progress.

## Limits

- Maximum upload size: 5 MB per file.
- Accepted formats: PDF and TXT.
- PDFs must contain selectable text; scanned/image-only PDFs are not supported.
- Up to 150 text chunks are processed per document.
- Quizzes contain 3–12 questions.

## Production deployment

1. Push the project to your Git provider and import it into Vercel.
2. Add the required environment variables from the table above in the Vercel project settings.
3. Do not add `SUPABASE_SERVICE_ROLE_KEY` unless a deployed server-side feature explicitly needs it. The demo seed script is a local administrative tool.
4. Confirm the Supabase schema and private storage bucket are in place.
5. Configure Supabase authentication redirect URLs and email settings for the production domain.
6. Deploy and test registration, login, uploads, quiz generation/submission, explanations, and revision plans.

Build locally with:

```bash
npm run build
npm run start
```

## Security notes

- Row-level security restricts database records to their owner.
- The `materials` bucket is private and its policies restrict access to each user's folder.
- API routes require an authenticated session.
- Gemini and Groq keys are used server-side and should not use `NEXT_PUBLIC_` prefixes.
