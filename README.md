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

## Environment variables
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Never add a Supabase secret or service-role key to frontend environment variables.