import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const MAX_PROMPT_LENGTH = 1400;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const DAILY_GENERATION_LIMIT = 10;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function safeFileName(value: string) {
  return value.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-70) || "book-visual";
}

export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cloudflareToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!supabaseUrl || !supabaseKey) {
    return jsonError("The app's Supabase connection is not configured.", 500);
  }
  if (!cloudflareAccountId || !cloudflareToken) {
    return jsonError("AI image generation is not connected yet. Add the Cloudflare account settings to the server environment.", 503);
  }

  const authorization = request.headers.get("authorization") ?? "";
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) return jsonError("Please sign in before generating an image.", 401);

  const headers = { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` };
  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers, cache: "no-store" });
  if (!userResponse.ok) return jsonError("Your session could not be verified. Please sign in again.", 401);
  const user = await userResponse.json() as { id?: string };
  if (!user.id) return jsonError("Your session could not be verified. Please sign in again.", 401);

  let body: { prompt?: unknown; bookId?: unknown; title?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonError("The image request was not valid.", 400);
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const bookId = typeof body.bookId === "string" && body.bookId ? body.bookId : null;
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "Book visual";

  if (prompt.length < 8 || prompt.length > MAX_PROMPT_LENGTH) {
    return jsonError(`Describe the image in 8 to ${MAX_PROMPT_LENGTH} characters.`, 400);
  }

  if (bookId) {
    const bookUrl = new URL(`${supabaseUrl}/rest/v1/books`);
    bookUrl.searchParams.set("id", `eq.${bookId}`);
    bookUrl.searchParams.set("user_id", `eq.${user.id}`);
    bookUrl.searchParams.set("select", "id");
    const bookResponse = await fetch(bookUrl, { headers, cache: "no-store" });
    if (!bookResponse.ok) return jsonError("We couldn't verify that book. Refresh your bookshelf and try again.", 400);
    const ownedBooks = await bookResponse.json() as Array<{ id: string }>;
    if (!ownedBooks.length) return jsonError("That book isn't available in your account.", 403);
  }

  const since = new Date();
  since.setHours(0, 0, 0, 0);
  const usageUrl = new URL(`${supabaseUrl}/rest/v1/media_assets`);
  usageUrl.searchParams.set("select", "id");
  usageUrl.searchParams.set("user_id", `eq.${user.id}`);
  usageUrl.searchParams.set("asset_type", "eq.visual");
  usageUrl.searchParams.set("created_at", `gte.${since.toISOString()}`);
  usageUrl.searchParams.set("limit", String(DAILY_GENERATION_LIMIT));
  const usageResponse = await fetch(usageUrl, { headers, cache: "no-store" });
  if (usageResponse.ok) {
    const recentVisuals = await usageResponse.json() as Array<{ id: string }>;
    if (recentVisuals.length >= DAILY_GENERATION_LIMIT) {
      return jsonError("You've reached today's 10-visual limit. Your allowance will reset tomorrow.", 429);
    }
  }

  const cloudflareResponse = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/run/${MODEL}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${cloudflareToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, steps: 4 }),
      cache: "no-store",
    },
  );

  const cloudflareData = await cloudflareResponse.json().catch(() => null) as
    | { success?: boolean; errors?: Array<{ message?: string }>; result?: { image?: string } }
    | null;

  if (!cloudflareResponse.ok || !cloudflareData?.success || !cloudflareData.result?.image) {
    const detail = cloudflareData?.errors?.[0]?.message;
    return jsonError(detail ? `The image service couldn't complete the request: ${detail}` : "The image service couldn't complete that request. Please try again shortly.", 502);
  }

  const imageBytes = Buffer.from(cloudflareData.result.image, "base64");
  if (!imageBytes.length || imageBytes.length > MAX_IMAGE_BYTES) {
    return jsonError("The generated image was empty or too large to save.", 502);
  }

  const fileName = `${safeFileName(title)}-${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`;
  const storagePath = `${user.id}/${crypto.randomUUID()}-${fileName}`;
  const encodedPath = storagePath.split("/").map(encodeURIComponent).join("/");
  const storageUrl = `${supabaseUrl}/storage/v1/object/writer-media/${encodedPath}`;
  const uploadResponse = await fetch(storageUrl, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "image/jpeg",
      "x-upsert": "false",
      "cache-control": "3600",
    },
    body: new Uint8Array(imageBytes),
    cache: "no-store",
  });
  if (!uploadResponse.ok) {
    return jsonError("The image was generated, but couldn't be saved to your private Media Library.", 502);
  }

  const assetResponse = await fetch(`${supabaseUrl}/rest/v1/media_assets`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      user_id: user.id,
      book_id: bookId,
      storage_path: storagePath,
      file_name: fileName,
      mime_type: "image/jpeg",
      file_size: imageBytes.length,
      asset_type: "visual",
    }),
    cache: "no-store",
  });

  if (!assetResponse.ok) {
    await fetch(storageUrl, { method: "DELETE", headers, cache: "no-store" }).catch(() => undefined);
    return jsonError("The image was created but its library record couldn't be saved. Please try again.", 502);
  }

  const savedAssets = await assetResponse.json() as Array<{ id: string; book_id: string | null; storage_path: string; file_name: string; mime_type: string; file_size: number; asset_type: "visual"; created_at: string }>;
  const asset = savedAssets[0];
  if (!asset) return jsonError("The image was saved, but the library did not return its record.", 502);

  return NextResponse.json({ asset, message: "Your AI-generated visual is saved in your private Media Library." });
}
