# Hisaab

A personal finance app: a passbook with a running balance, monthly budgets, entries that add themselves every month, and AI insights whose figures are checked before they are shown.

Built with Next.js, TypeScript, Postgres and the Gemini API, with AI coding assistance.

## How it works

- **Demo accounts.** Each visitor gets a separate account with invented entries. A random ID in a cookie identifies it, and every query is limited to that ID.
- **AI insights** (`lib/insights.ts`)
  1. The database works out totals, and `buildFacts` turns them into short facts with IDs.
  2. Gemini gets only those facts. Notes typed by the user are never sent, which protects privacy and means they can't carry a prompt injection.
  3. Each insight has to cite the facts it used. `isGrounded` rejects it if a figure or its unit isn't in those facts.
  4. If Gemini fails, or nothing passes, the app shows insights calculated with plain rules.
- **Background job** (`lib/jobs.ts`). Once a day it adds recurring entries that are due and deletes demo accounts unused for 7 days. Running it twice doesn't add an entry twice.
- **Limits.** 5 insight requests per account and 200 in total each day, so a public demo can't use up the API quota.

### Known limits

- The check covers figures, not wording. An insight could still describe a correct figure misleadingly.
- There is no login, so this is a demo and not a place for real financial records.

## Run it on your computer

You need Node.js 22 or later.

```
npm install
npm run dev
```

Open http://localhost:3000. No database setup is needed: without `DATABASE_URL`, the app keeps its data in a local `.pglite` folder. To try Gemini locally, copy `.env.example` to `.env.local` and add your key.

Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Put it online

### 1. Get a Gemini API key
Create one at https://aistudio.google.com/apikey. Keep it out of your code and off GitHub.

### 2. Make a secret for the daily job
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Copy the result for step 4.

### 3. Put the code on GitHub
Create an empty repository named `hisaab` on GitHub, with no README. Then, in this folder:
```
git init -b main
git add .
git commit -m "Hisaab: personal finance app"
git remote add origin https://github.com/YOUR-USERNAME/hisaab.git
git push -u origin main
```
The Actions tab on GitHub will run the type check, tests and build on every push.

### 4. Import it into Vercel
1. Sign in at https://vercel.com with GitHub, add a new project and import `hisaab`.
2. Before deploying, add these environment variables:

| Name | Value |
|---|---|
| `GEMINI_API_KEY` | your key from step 1 |
| `CRON_SECRET` | your secret from step 2 |

3. Deploy. The home page will load, but opening a demo account won't work until step 5.

### 5. Add the database
1. In the Vercel project, open Storage, choose Neon (Postgres) and pick the free plan.
2. Choose a US East (Virginia) region if offered. New Vercel projects normally run there, and keeping the two close makes pages faster.
3. Connect it to this project. That adds `DATABASE_URL` for you.
4. Open Deployments and redeploy the latest one, because new variables only apply to new deployments. The app creates its own tables.

### 6. Check it
- Open the site in a private window and open a demo account.
- Choose "Ask Gemini for insights". The note under the insights should say "Written by Gemini".
- In the Vercel project settings, open Cron Jobs and run the job once. The Budgets page should then show when it was last checked.

From now on, every push to `main` updates the live site.

### If something goes wrong

| What you see | What to do |
|---|---|
| "This page couldn't load" | Check that `DATABASE_URL` exists in the project's environment variables, then redeploy. |
| "Gemini didn't give a usable answer" | Open the Vercel logs. 400 or 403 usually means a key problem, 404 means the model name has changed, and 429 means the quota is used up. To change model, set `GEMINI_MODEL` to one listed in Google AI Studio and redeploy. |
| The daily job returns 401 | Check that `CRON_SECRET` is set, then redeploy. |
