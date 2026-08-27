# Clutter Advisor

## Deploy (Vercel — simplest path)

1. Push this folder to a GitHub repo (see the git steps you already have).
2. Go to vercel.com → sign in with GitHub → "Add New Project" → import the repo.
3. Before deploying, add an environment variable:
   - Name: `ANTHROPIC_API_KEY`
   - Value: your Anthropic API key (from console.anthropic.com)
4. Click Deploy. Vercel gives you a live URL (e.g. `clutter-advisor.vercel.app`).
5. Every future `git push` to the connected branch auto-redeploys.

## Local testing (optional)

Requires the Vercel CLI (`npm i -g vercel`):

```
vercel dev
```

This runs the frontend and the `/api/analyze` function together on localhost, using a `.env.local` file for `ANTHROPIC_API_KEY` (never commit this file — it's already in `.gitignore`).

## What's still not built

- No accounts, auth, or saved history — every visit starts fresh.
- No payments — all monetization from the original outline is still undecided.
- No rate limiting — right now anyone with the URL can call `/api/analyze` as much as they want, which spends your API credits. Worth adding basic rate limiting (e.g. by IP) before sharing the link publicly.
