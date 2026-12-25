import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const MAX_QUERY_LENGTH = 240;
const MAX_DRAFT_LENGTH = 12000;
const MAX_SOURCES = 5;

type AuthUser = { id?: string };
type WikiPage = { pageid?: number; title?: string; extract?: string; fullurl?: string };
type WikiResponse = { query?: { pages?: Record<string, WikiPage> } };
type OpenAlexWork = { id?: string; doi?: string | null; title?: string | null; publication_year?: number | null; abstract_inverted_index?: Record<string, number[]> | null; primary_location?: { landing_page_url?: string | null } | null; authorships?: Array<{ author?: { display_name?: string } }> };
type OpenAlexResponse = { results?: OpenAlexWork[] };
type CloudflareResponse = { success?: boolean; errors?: Array<{ message?: string }>; result?: { response?: string } };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function verifyUser(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) throw new Error("Supabase is not configured.");
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { error: "Please sign in to use Research Studio.", status: 401 as const };
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) return { error: "Your session could not be verified. Please sign in again.", status: 401 as const };
  const user = await response.json() as AuthUser;
  if (!user.id) return { error: "Your session could not be verified. Please sign in again.", status: 401 as const };
  return { userId: user.id, supabaseUrl, supabaseKey, token };
}

async function verifyBook(supabaseUrl: string, supabaseKey: string, token: string, userId: string, bookId: string) {
  const url = new URL(`${supabaseUrl}/rest/v1/books`);
  url.searchParams.set("select", "id");
  url.searchParams.set("id", `eq.${bookId}`);
  url.searchParams.set("user_id", `eq.${userId}`);
  const response = await fetch(url, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) return false;
  const rows = await response.json() as Array<{ id: string }>;
  return rows.length > 0;
}

async function askCloudflare(prompt: string) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) return { response: "", unavailable: true };
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [
        { role: "system", content: "You are BookBae Studio's editorial research assistant. Be accurate, practical, and transparent about uncertainty. Never invent facts, quotations, citations, or source details. Preserve the author's voice. Return useful structured plain text, not markdown tables." },
        { role: "user", content: prompt },
      ], max_tokens: 1100, temperature: 0.25 }),
      cache: "no-store",
    },
  );
  const data = await response.json().catch(() => null) as CloudflareResponse | null;
  if (!response.ok || !data?.success || !data.result?.response) {
    const detail = data?.errors?.[0]?.message;
    throw new Error(detail || "The writing assistant could not complete that request.");
  }
  return { response: data.result.response.trim(), unavailable: false };
}

export async function POST(request: NextRequest) {
  let body: { action?: unknown; query?: unknown; bookId?: unknown; text?: unknown; mode?: unknown };
  try { body = await request.json(); } catch { return fail("The request was not valid JSON.", 400); }

  const auth = await verifyUser(request).catch(() => ({ error: "The app's Supabase connection is not configured.", status: 500 as const }));
  if ("error" in auth) return fail(auth.error ?? "Your session could not be verified.", auth.status ?? 401);

  const action = typeof body.action === "string" ? body.action : "";
  const bookId = typeof body.bookId === "string" ? body.bookId : "";
  if (!bookId) return fail("Choose a project before using project-linked research tools.", 400);
  const ownsBook = await verifyBook(auth.supabaseUrl, auth.supabaseKey, auth.token, auth.userId, bookId);
  if (!ownsBook) return fail("That project could not be found in your account.", 403);

  if (action === "research") {
    const query = typeof body.query === "string" ? body.query.trim().slice(0, MAX_QUERY_LENGTH) : "";
    if (query.length < 2) return fail("Enter at least two characters to search.", 400);
    const wikiUrl = new URL("https://en.wikipedia.org/w/api.php");
    wikiUrl.searchParams.set("action", "query");
    wikiUrl.searchParams.set("generator", "search");
    wikiUrl.searchParams.set("gsrsearch", query);
    wikiUrl.searchParams.set("gsrlimit", "3");
    wikiUrl.searchParams.set("prop", "extracts|info");
    wikiUrl.searchParams.set("exintro", "1");
    wikiUrl.searchParams.set("explaintext", "1");
    wikiUrl.searchParams.set("exchars", "1800");
    wikiUrl.searchParams.set("inprop", "url");
    wikiUrl.searchParams.set("format", "json");
    wikiUrl.searchParams.set("origin", "*");
    const openAlexUrl = new URL("https://api.openalex.org/works");
    openAlexUrl.searchParams.set("search", query);
    openAlexUrl.searchParams.set("per-page", "4");
    openAlexUrl.searchParams.set("select", "id,doi,title,publication_year,abstract_inverted_index,primary_location,authorships");
    const [wikiResponse, openAlexResponse] = await Promise.all([
      fetch(wikiUrl, { headers: { "User-Agent": "BookBaeStudio/1.0 (research discovery)" }, cache: "no-store" }),
      fetch(openAlexUrl, { headers: { "User-Agent": "BookBaeStudio/1.0 (research discovery)" }, cache: "no-store" }),
    ]);
    if (!wikiResponse.ok && !openAlexResponse.ok) return fail("Research providers are temporarily unavailable.", 502);
    const wikiData: WikiResponse = wikiResponse.ok ? await wikiResponse.json() as WikiResponse : {};
    const openAlexData: OpenAlexResponse = openAlexResponse.ok ? await openAlexResponse.json() as OpenAlexResponse : {};
    const wikiSources = Object.values(wikiData.query?.pages ?? {}).filter((page) => page.title && page.fullurl).slice(0, 3).map((page) => ({ title: page.title!, url: page.fullurl!, extract: (page.extract ?? "").slice(0, 1500), provider: "Wikipedia" }));
    const academicSources = (openAlexData.results ?? []).filter((work) => work.title).slice(0, 4).map((work) => {
      const abstractIndex = work.abstract_inverted_index ?? {};
      const abstractWords: string[] = [];
      for (const [token, positions] of Object.entries(abstractIndex)) for (const position of positions) abstractWords[position] = token;
      const abstract = abstractWords.filter(Boolean).join(" ").slice(0, 1800);
      const url = work.doi || work.primary_location?.landing_page_url || work.id || "";
      const authors = (work.authorships ?? []).map((item) => item.author?.display_name).filter(Boolean).slice(0, 3).join(", ");
      const details = [authors ? "Authors: " + authors : "", work.publication_year ? "Year: " + work.publication_year : "", abstract].filter(Boolean).join("\n");
      return { title: work.title!, url, extract: details, provider: "OpenAlex · scholarly work" };
    }).filter((source) => source.url);
    const sources = [...wikiSources, ...academicSources].slice(0, MAX_SOURCES);
    if (!sources.length) return NextResponse.json({ sources: [], summary: "", message: "No results found. Try a broader search phrase." });
    const sourceText = sources.map((source, index) => "[" + (index + 1) + "] " + source.title + "\nProvider: " + source.provider + "\nURL: " + source.url + "\nReference text: " + source.extract).join("\n\n");
    let summary = "";
    let aiUnavailable = false;
    try {
      const result = await askCloudflare("Research question: " + query + "\n\nUse only the reference material below. Explain key findings in concise, reader-friendly language. Separate established information from uncertainty. Add [1], [2] style markers after claims so the author can trace them to the supplied source list. If the references do not answer part of the question, say so. Do not invent facts.\n\n" + sourceText);
      summary = result.response;
      aiUnavailable = result.unavailable;
    } catch {
      aiUnavailable = true;
    }
    return NextResponse.json({
      sources: sources.map(({ title, url, extract, provider }, index) => ({ id: index + 1, title, url, description: extract.slice(0, 420), provider })),
      summary,
      aiUnavailable,
      message: aiUnavailable ? "Sources are ready. AI summaries are temporarily unavailable, so review the source excerpts directly." : "",
    });
  }
  if (action === "polish") {
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const mode = typeof body.mode === "string" ? body.mode : "general";
    if (!text) return fail("Paste a passage to review.", 400);
    if (text.length > MAX_DRAFT_LENGTH) return fail(`Keep each review under ${MAX_DRAFT_LENGTH.toLocaleString()} characters for now.`, 413);
    try {
      const result = await askCloudflare(`Review this author's own draft in ${mode} mode. Do not rewrite the passage wholesale. Return: 1) the strongest elements worth preserving, 2) specific grammar, spelling, punctuation or clarity issues with short quoted fragments only, 3) repeated words or phrases, 4) continuity or consistency questions, and 5) a short prioritized revision checklist. Distinguish objective errors from optional style choices. Never claim a fact-check was performed. Keep feedback constructive and protect the author's voice.\n\nDRAFT:\n${text}`);
      return NextResponse.json({ review: result.response });
    } catch (error) {
      return fail(error instanceof Error ? error.message : "The editorial review could not be completed.", 502);
    }
  }

  return fail("That Research Studio action is not supported.", 400);
}
