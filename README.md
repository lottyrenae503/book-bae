# BookBae Studio

BookBae Studio is an author's command center for books, memoirs, poetry, lyrics, workbooks and other written projects.

## Stack
- Next.js App Router + React + TypeScript
- Supabase Auth and Postgres
- Supabase publishable key only in the browser
- Vercel-compatible deployment

## Local setup
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Add the BookBae Supabase project URL and publishable key.
5. Run `npm run dev`.

## Current foundation
- Email sign-up and sign-in
- Private project bookshelf backed by Supabase Row Level Security
- Book/project creation for fiction, nonfiction, memoir, self-help, workbooks, children's books, poetry and lyrics
- Chapter creation, editing and manual save
- Knowledge Bank entries linked to a project
- Workspace overview, templates and author-hub navigation

## Planned connected hubs
Character and worldbuilding tools, research vault, writing planner, goals and progress, publishing workflow, published library, manuscript export (PDF/DOCX/EPUB), and richer editor autosave.

## AI Visual Studio
The Media & Visual Studio includes a server-side image-generation endpoint using Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`). Generated images are saved to the user's private `writer-media` Supabase Storage bucket and recorded in `media_assets`.

To enable generation, configure these server environment variables in the deployment provider:
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN` (a token authorized for Workers AI inference)

The endpoint currently limits each account to 10 generated visuals per day. Cloudflare Workers AI documents a 10,000-Neuron daily free allocation; usage beyond that requires a paid Workers plan and is billed by model usage. See [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and the [FLUX.1 schnell model reference](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/).

## Environment variables
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `CLOUDFLARE_ACCOUNT_ID` (server only)
- `CLOUDFLARE_API_TOKEN` (server only)

Never add a Supabase secret, service-role key, or Cloudflare API token to frontend environment variables or commit real credentials to GitHub.