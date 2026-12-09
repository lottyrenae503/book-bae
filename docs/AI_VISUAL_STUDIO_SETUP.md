# AI Visual Studio setup

The AI Visual Studio uses Cloudflare Workers AI with the FLUX.1 [schnell] text-to-image model. Generated JPEGs are saved to the signed-in writer's private Supabase `writer-media` bucket and recorded in `public.media_assets`.

## Required server environment variables

Add these in the Vercel project settings under **Settings → Environment Variables**:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`

Use a Cloudflare API token with the Workers AI permissions required by Cloudflare's current REST API setup (Workers AI Read and Workers AI Edit). Keep both values server-only. Do not prefix them with `NEXT_PUBLIC_`, and do not put them in browser code or commit their values to GitHub.

After adding or changing environment variables, redeploy the Vercel project so the server route receives them.

## Usage and limits

The app currently limits each account to 10 saved visual assets per calendar day. Cloudflare Workers AI has a separate free allocation of 10,000 Neurons per day. That provider allowance may be reached before the app's 10-image cap, depending on actual model usage. Requests can fail when the provider's daily allowance is exhausted. Usage above the free allocation requires a Workers Paid plan and is billed by Cloudflare.

## What the feature does

1. The browser sends the signed-in Supabase access token and the image prompt to the Next.js API route.
2. The server verifies the session and confirms that the selected book belongs to that user.
3. The server calls Cloudflare Workers AI. The Cloudflare API token never reaches the browser.
4. The generated image is uploaded to the user's private Supabase Storage folder and its metadata is saved in `media_assets`.
5. The Media Library creates a short-lived signed URL for previewing the saved image.

The API route does not use the Supabase service-role key and does not make the media bucket public.
