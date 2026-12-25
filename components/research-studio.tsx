"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, BookmarkPlus, BookText, Globe2, Lightbulb, LoaderCircle, Music2, Search, Sparkles, WandSparkles, PenLine } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Props = { userId: string; activeBookId: string; onSendToWritingDesk: (content: string) => void; onEntrySaved: (entry: SavedEntry) => void };
type WebResult = { id: number; title: string; description: string; url: string; provider: string };
type WordResult = { word: string; score?: number; numSyllables?: number };
type SavedWord = { id: string; title: string; content: string };
type SavedEntry = { id: string; book_id: string; kind: string; title: string; content: string; tags: string[]; updated_at?: string };
type ResearchResponse = { sources: WebResult[]; summary: string; aiUnavailable?: boolean; message?: string };

const schemes = ["AABB", "ABAB", "ABBA", "ABCB", "AAAA", "Free verse"];
const tabs = [
  { id: "discover", label: "Research & Discovery", icon: Globe2 },
  { id: "rhyme", label: "Rhyme Studio", icon: Music2 },
  { id: "polish", label: "Publishing Polish", icon: WandSparkles },
] as const;

export default function ResearchStudio({ userId, activeBookId, onSendToWritingDesk, onEntrySaved }: Props) {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("discover");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WebResult[]>([]);
  const [summary, setSummary] = useState("");
  const [researchBusy, setResearchBusy] = useState(false);
  const [researchError, setResearchError] = useState("");
  const [researchNotice, setResearchNotice] = useState("");
  const [word, setWord] = useState("");
  const [rhymes, setRhymes] = useState<WordResult[]>([]);
  const [synonyms, setSynonyms] = useState<string[]>([]);
  const [wordBusy, setWordBusy] = useState(false);
  const [wordError, setWordError] = useState("");
  const [definition, setDefinition] = useState("");
  const [rhymeMode, setRhymeMode] = useState<"perfect" | "near">("perfect");
  const [syllableFilter, setSyllableFilter] = useState("all");
  const [scheme, setScheme] = useState("AABB");
  const [lines, setLines] = useState(["", "", "", ""]);
  const [writingMode, setWritingMode] = useState<"song" | "poetry">("song");
  const [songSection, setSongSection] = useState("Verse");
  const [poetryForm, setPoetryForm] = useState("Free verse");
  const [lineText, setLineText] = useState("");
  const [lineEndWord, setLineEndWord] = useState("");
  const [lineMatches, setLineMatches] = useState<WordResult[]>([]);
  const [lineBusy, setLineBusy] = useState(false);
  const [savedWords, setSavedWords] = useState<SavedWord[]>([]);
  const [polishText, setPolishText] = useState("");
  const [polishReview, setPolishReview] = useState("");
  const [polishBusy, setPolishBusy] = useState(false);
  const [polishError, setPolishError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [saveBusy, setSaveBusy] = useState("");

  useEffect(() => {
    if (!activeBookId) { setSavedWords([]); return; }
    let live = true;
    getSupabase().from("knowledge_entries").select("id,title,content,tags")
      .eq("book_id", activeBookId).eq("user_id", userId).contains("tags", ["word-bank"])
      .order("updated_at", { ascending: false }).limit(40)
      .then(({ data }) => {
        if (live) setSavedWords((data ?? []) as SavedWord[]);
      });
    return () => { live = false; };
  }, [activeBookId, userId]);

  const polishNotes = useMemo(() => {
    const text = polishText.trim();
    if (!text) return [];
    const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
    const counts = new Map<string, number>();
    words.forEach((item) => counts.set(item, (counts.get(item) ?? 0) + 1));
    const repeated = [...counts.entries()].filter(([item, count]) => count > 3 && item.length > 3).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
    const longSentences = sentences.filter((s) => s.split(/\s+/).length > 30).length;
    return [
      `${words.length} words across ${sentences.length} sentences.`,
      repeated.length ? `Words appearing more than three times: ${repeated.map(([item, count]) => `${item} (${count})`).join(", ")}.` : "No obvious overused words found in this sample.",
      longSentences ? `${longSentences} sentence(s) are longer than 30 words. Consider checking their rhythm and clarity.` : "No sentences longer than 30 words detected.",
    ];
  }, [polishText]);

  async function getAccessToken() {
    const { data, error } = await getSupabase().auth.getSession();
    if (error || !data.session?.access_token) throw new Error("Your session expired. Sign in again and retry.");
    return data.session.access_token;
  }

  async function callResearchApi(payload: Record<string, string>) {
    const token = await getAccessToken();
    const response = await fetch("/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...payload, bookId: activeBookId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The request could not be completed.");
    return data;
  }

  async function searchResearch(event: FormEvent) {
    event.preventDefault();
    if (!query.trim() || !activeBookId) return;
    setResearchBusy(true); setResearchError(""); setResearchNotice(""); setSavedMessage(""); setSummary(""); setResults([]);
    try {
      const data = await callResearchApi({ action: "research", query: query.trim() }) as ResearchResponse;
      setResults(data.sources ?? []);
      setSummary(data.summary ?? "");
      setResearchNotice(data.message ?? "");
      if (!data.sources?.length) setResearchError(data.message || "No results found. Try a broader search phrase.");
    } catch (error) { setResearchError(error instanceof Error ? error.message : "Could not complete the search."); }
    finally { setResearchBusy(false); }
  }

  async function lookupWord(event?: FormEvent, value = word) {
    event?.preventDefault();
    if (!value.trim()) return;
    setWordBusy(true); setWordError(""); setDefinition(""); setSavedMessage("");
    try {
      const relation = rhymeMode === "perfect" ? "rel_rhy" : "rel_nry";
      const [rhymeResponse, dictionaryResponse, synonymResponse] = await Promise.all([
        fetch(`https://api.datamuse.com/words?${relation}=${encodeURIComponent(value.trim())}&md=s&max=50`),
        fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(value.trim())}`),
        fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(value.trim())}&max=16`),
      ]);
      if (!rhymeResponse.ok) throw new Error("The rhyme search is temporarily unavailable.");
      const rhymeData = await rhymeResponse.json();
      setRhymes((rhymeData ?? []).map((item: WordResult) => ({ word: item.word, score: item.score, numSyllables: item.numSyllables })));
      if (synonymResponse.ok) {
        const synonymData = await synonymResponse.json();
        setSynonyms((synonymData ?? []).map((item: WordResult) => item.word));
      } else setSynonyms([]);
      if (dictionaryResponse.ok) {
        const dictionaryData = await dictionaryResponse.json();
        const meaning = dictionaryData?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
        setDefinition(meaning ?? "No short definition was returned.");
      } else setDefinition("No dictionary definition was found for this word.");
      if (!rhymeData?.length) setWordError("No close rhymes found. Try a different word or switch to near rhymes.");
    } catch (error) { setWordError(error instanceof Error ? error.message : "Could not look up that word."); }
    finally { setWordBusy(false); }
  }

  async function findLineMatches(event: FormEvent) {
    event.preventDefault();
    if (!lineEndWord.trim()) return;
    setLineBusy(true);
    try {
      const relation = rhymeMode === "perfect" ? "rel_rhy" : "rel_nry";
      const response = await fetch(`https://api.datamuse.com/words?${relation}=${encodeURIComponent(lineEndWord.trim())}&md=s&max=24`);
      if (!response.ok) throw new Error("Line suggestions are temporarily unavailable.");
      const data = await response.json();
      setLineMatches((data ?? []).map((item: WordResult) => ({ word: item.word, numSyllables: item.numSyllables })));
    } catch (error) { setWordError(error instanceof Error ? error.message : "Could not find line endings."); }
    finally { setLineBusy(false); }
  }

  async function saveToVault(title: string, content: string, kind: "research" | "note", tag: string) {
    if (!activeBookId) return;
    setSaveBusy(title); setSavedMessage(""); setResearchError(""); setWordError("");
    const { data, error } = await getSupabase().from("knowledge_entries").insert({
      user_id: userId, book_id: activeBookId, kind, title, content,
      tags: [tag, "research-studio"], updated_at: new Date().toISOString(),
    }).select("*").single();
    setSaveBusy("");
    if (error) setSavedMessage(error.message);
    else {
      if (data) { onEntrySaved(data as SavedEntry); if (tag === "word-bank") setSavedWords((old) => [data as SavedWord, ...old.filter((item) => item.title !== title)]); }
      setSavedMessage(`Saved “${title}” to this project's Research Vault.`);
    }
  }

  function sendToDesk(content: string) {
    if (!activeBookId || !content.trim()) return;
    onSendToWritingDesk(content.trim());
    setSavedMessage("Sent to the Writing Desk and saved in the active chapter.");
  }

  async function runPolishReview() {
    if (!polishText.trim() || !activeBookId) return;
    setPolishBusy(true); setPolishError(""); setPolishReview("");
    try {
      const data = await callResearchApi({ action: "polish", text: polishText.trim(), mode: writingMode === "song" ? "song lyrics" : "poetry or prose" });
      setPolishReview(data.review ?? "");
    } catch (error) { setPolishError(error instanceof Error ? error.message : "The editorial review could not be completed."); }
    finally { setPolishBusy(false); }
  }

  const schemeLetters = scheme === "Free verse" ? ["A", "B", "C", "D"] : scheme.split("");

  return (
    <section className="research-studio">
      <div className="research-studio-intro">
        <div><span className="eyebrow">TOOLS FOR EVERY KIND OF WRITER</span><h2>Research & Creative Language Studio</h2><p>Explore sources, discover stronger words, shape rhymes and review a draft. Save useful discoveries to the active project.</p></div>
        <span className="research-project-label"><BookOpen size={14}/> Project-linked</span>
      </div>
      <div className="research-studio-tabs" role="tablist" aria-label="Research tools">
        {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "active" : ""} onClick={() => { setTab(item.id); setSavedMessage(""); }}><item.icon size={16}/>{item.label}</button>)}
      </div>
      {savedMessage && <p className="research-feedback" role="status">{savedMessage}</p>}
      {!activeBookId && <p className="research-feedback">Choose a project above to use project-linked research and save discoveries.</p>}

      {tab === "discover" && <div className="research-tool-grid">
        <div className="research-tool-card research-wide-card">
          <span className="research-tool-icon"><Search size={18}/></span><h3>Internet Research</h3><p>Search encyclopedia and scholarly reference sources, get an AI-assisted overview, and keep the original links with your notes.</p>
          <form className="research-inline-form" onSubmit={searchResearch}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a topic, place, person or idea" disabled={!activeBookId}/><button className="primary-button" disabled={!activeBookId || researchBusy || !query.trim()}>{researchBusy ? <LoaderCircle className="spin" size={15}/> : <Search size={15}/>} Search sources</button></form>
          {researchError && <p className="research-error">{researchError}</p>}
          {researchNotice && <p className="research-notice">{researchNotice}</p>}
          {summary && <div className="research-ai-summary"><div><Sparkles size={15}/><b>Research overview</b></div><p>{summary}</p><button type="button" className="secondary-button" disabled={!activeBookId || !!saveBusy} onClick={() => saveToVault(`Research: ${query}`, `${summary}\n\nSources:\n${results.map((item, index) => `[${index + 1}] ${item.title} — ${item.url}`).join("\n")}`, "research", "research-summary")}>Save overview and sources <BookmarkPlus size={14}/></button><button type="button" className="secondary-button" disabled={!activeBookId} onClick={() => sendToDesk(summary + "\n\nSources:\n" + results.map((item, index) => `[${index + 1}] ${item.title} — ${item.url}`).join("\n"))}><PenLine size={14}/> Send to Writing Desk</button></div>}
          <div className="research-result-list">{results.map((item) => <article className="research-result" key={item.url}><div><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a><p>{item.description}</p><small>{item.provider} · {item.url}</small></div><button type="button" title="Save source to this project" disabled={!activeBookId || !!saveBusy} onClick={() => saveToVault(item.title, `${item.description}\n\nSource: ${item.url}`, "research", "source")}><BookmarkPlus size={16}/></button><button type="button" title="Send source to Writing Desk" disabled={!activeBookId} onClick={() => sendToDesk(item.title + "\n" + item.description + "\nSource: " + item.url)}><PenLine size={16}/></button></article>)}</div>
          <small>Available search coverage currently includes Wikipedia and open scholarly metadata. Use source links to verify details and consult primary sources before publication.</small>
        </div>
        <div className="research-tool-card research-ideas-card"><span className="research-tool-icon"><Lightbulb size={18}/></span><h3>Idea Discovery</h3><p>Use a topic as a launch point. Explore different angles before deciding what belongs in your work.</p><div className="idea-prompts"><span>What is commonly misunderstood?</span><span>What changed over time?</span><span>Whose perspective is missing?</span><span>What detail would make this feel real?</span><span>What questions still need reliable answers?</span></div><button type="button" className="secondary-button" disabled={!activeBookId} onClick={() => saveToVault(`Idea prompts: ${query || "New project"}`, "What is commonly misunderstood?\nWhat changed over time?\nWhose perspective is missing?\nWhat detail would make this feel real?\nWhat questions still need reliable answers?", "note", "idea-prompts")}>Save idea prompts <BookmarkPlus size={14}/></button><small>Prompts are creative starting points, not facts.</small></div>
        <div className="research-tool-card"><span className="research-tool-icon"><BookText size={18}/></span><h3>Dictionary & Word Insight</h3><p>Find definitions, synonyms, rhyme families and syllable counts in one place.</p><button type="button" className="secondary-button" onClick={() => setTab("rhyme")}>Open word bank <Music2 size={15}/></button></div>
      </div>}

      {tab === "rhyme" && <div className="rhyme-studio-layout">
        <div className="research-tool-card">
          <span className="research-tool-icon"><Music2 size={18}/></span><h3>Smart Word Bank</h3><p>Find perfect or near rhymes, check syllables, and explore definitions and related words.</p>
          <form className="research-inline-form" onSubmit={(event) => lookupWord(event)}><input value={word} onChange={(event) => setWord(event.target.value)} placeholder="Enter a word, e.g. light"/><button className="primary-button" disabled={wordBusy || !word.trim()}>{wordBusy ? <LoaderCircle className="spin" size={15}/> : <Search size={15}/>} Find words</button></form>
          <div className="word-search-options"><label>Rhyme type<select value={rhymeMode} onChange={(event) => setRhymeMode(event.target.value as "perfect" | "near")}><option value="perfect">Perfect rhymes</option><option value="near">Near / slant rhymes</option></select></label><label>Syllable count<select value={syllableFilter} onChange={(event) => setSyllableFilter(event.target.value)}><option value="all">Any count</option><option value="2">2+ syllables</option><option value="3">3+ syllables</option></select></label></div>
          {definition && <div className="word-definition"><b>{word}</b><p>{definition}</p></div>}
          {wordError && <p className="research-error">{wordError}</p>}
          <div className="rhyme-word-grid">{rhymes.filter((item) => syllableFilter === "all" || (item.numSyllables ?? 0) >= Number(syllableFilter)).map((item) => <div className="rhyme-word" key={item.word}><button type="button" onClick={() => setWord(item.word)}>{item.word}</button><small>{item.numSyllables ? `${item.numSyllables} syllables` : "Rhyme match"}</small><button type="button" title="Save word to your collection" disabled={!activeBookId || !!saveBusy} onClick={() => saveToVault(item.word, `Word: ${item.word}\nRhyme search for: ${word}\nSyllables: ${item.numSyllables ?? "not provided"}`, "note", "word-bank")}><BookmarkPlus size={14}/></button><button type="button" title="Send word to Writing Desk" disabled={!activeBookId} onClick={() => sendToDesk(item.word)}><PenLine size={14}/></button></div>)}</div>
          {!!synonyms.length && <div className="synonym-list"><b>Related words & synonyms</b><div>{synonyms.map((item) => <button key={item} type="button" onClick={() => { setWord(item); lookupWord(undefined, item); }}>{item}</button>)}</div></div>}
          <small>Rhyme matches are ranked suggestions. Multisyllabic matches can be explored with the syllable filter. Read candidates aloud and choose what fits.</small>
        </div>

        <div className="research-tool-card">
          <span className="research-tool-icon"><Sparkles size={18}/></span><h3>Songwriting & Poetry Workbench</h3><p>Shape a lyric or poem using a structure that supports the sound and meaning.</p>
          <div className="word-search-options"><label>Writing mode<select value={writingMode} onChange={(event) => setWritingMode(event.target.value as "song" | "poetry")}><option value="song">Songwriting</option><option value="poetry">Poetry</option></select></label>{writingMode === "song" ? <label>Song section<select value={songSection} onChange={(event) => setSongSection(event.target.value)}>{["Verse", "Chorus", "Hook", "Bridge", "Outro"].map((item) => <option key={item}>{item}</option>)}</select></label> : <label>Poetry form<select value={poetryForm} onChange={(event) => setPoetryForm(event.target.value)}>{["Free verse", "Couplet", "Sonnet", "Haiku", "Limerick"].map((item) => <option key={item}>{item}</option>)}</select></label>}</div>
          <label className="research-field-label">Rhyme pattern<select value={scheme} onChange={(event) => setScheme(event.target.value)}>{schemes.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <div className="scheme-lines">{schemeLetters.map((letter, index) => <label key={index}><span>{index + 1}<b>{letter}</b></span><textarea value={lines[index] ?? ""} onChange={(event) => setLines((old) => old.map((line, i) => i === index ? event.target.value : line))} placeholder={`Line ${index + 1}, rhyme group ${letter}`}/></label>)}</div>
          <button type="button" className="secondary-button" disabled={!activeBookId || !lines.some((line) => line.trim())} onClick={() => saveToVault(`${writingMode === "song" ? songSection : poetryForm} · ${scheme}`, lines.map((line, index) => `${index + 1} [${schemeLetters[index]}]: ${line}`).join("\n"), "note", "rhyme-draft")}>Save draft to project <BookmarkPlus size={15}/></button><button type="button" className="secondary-button" disabled={!activeBookId || !lines.some((line) => line.trim())} onClick={() => sendToDesk(lines.map((line, index) => `${index + 1} [${schemeLetters[index]}]: ${line}`).join("\n"))}><PenLine size={14}/> Send to Writing Desk</button>
        </div>

        <div className="research-tool-card">
          <span className="research-tool-icon"><WandSparkles size={18}/></span><h3>Line Builder</h3><p>Enter a line and the word you want to rhyme with. Try alternatives without losing the thought.</p>
          <textarea className="line-builder-text" value={lineText} onChange={(event) => setLineText(event.target.value)} placeholder="Write your line here…"/>
          <form className="research-inline-form" onSubmit={findLineMatches}><input value={lineEndWord} onChange={(event) => setLineEndWord(event.target.value)} placeholder="Find a rhyme for…"/><button className="primary-button" disabled={lineBusy || !lineEndWord.trim()}>{lineBusy ? <LoaderCircle className="spin" size={15}/> : <Search size={15}/>} Find endings</button></form>
          <div className="line-match-list">{lineMatches.slice(0, 18).map((item) => <button key={item.word} type="button" onClick={() => setLineText((old) => old.trim() ? old.replace(/([A-Za-z'-]+)([.!?,;:]*)$/, `${item.word}$2`) : item.word)}>{item.word}{item.numSyllables ? <small> · {item.numSyllables} syllables</small> : null}</button>)}</div>
          <div className="research-action-row"><button type="button" className="secondary-button" disabled={!activeBookId || !lineText.trim()} onClick={() => saveToVault("Line Builder draft", lineText, "note", "line-builder")}>Save line <BookmarkPlus size={14}/></button><button type="button" className="secondary-button" disabled={!activeBookId || !lineText.trim()} onClick={() => sendToDesk(lineText)}><PenLine size={14}/> Send to Writing Desk</button></div>
        </div>

        <div className="research-tool-card">
          <span className="research-tool-icon"><BookOpen size={18}/></span><h3>Personal Word Collection</h3><p>Words saved from your word bank stay with this project and appear here for quick reuse.</p>
          {savedWords.length ? <div className="saved-word-list">{savedWords.map((item) => <button key={item.id} type="button" onClick={() => { setWord(item.title); setTab("rhyme"); lookupWord(undefined, item.title); }}>{item.title}</button>)}</div> : <p className="muted">No saved words in this project's collection yet. Use the bookmark beside a word to add one.</p>}
        </div>
      </div>}

      {tab === "polish" && <div className="research-tool-grid">
        <div className="research-tool-card polish-card research-wide-card"><span className="research-tool-icon"><WandSparkles size={18}/></span><h3>Publishing Polish</h3><p>Get an editorial review of your own passage. The assistant identifies opportunities and explains them so you stay in control of every change.</p><textarea value={polishText} onChange={(event) => { setPolishText(event.target.value); setPolishReview(""); }} placeholder="Paste a passage or chapter excerpt to review…" />{polishNotes.length > 0 && <div className="polish-findings">{polishNotes.map((note) => <p key={note}>{note}</p>)}</div>}<button type="button" className="primary-button" disabled={!activeBookId || polishBusy || !polishText.trim()} onClick={runPolishReview}>{polishBusy ? <LoaderCircle className="spin" size={15}/> : <Sparkles size={15}/>} Review my writing</button>{polishError && <p className="research-error">{polishError}</p>}{polishReview && <div className="polish-ai-review"><b>Editorial feedback</b><p>{polishReview}</p><div className="research-action-row"><button type="button" className="secondary-button" onClick={() => saveToVault("Publishing Polish review", polishReview, "note", "editorial-review")}>Save feedback to Research Vault <BookmarkPlus size={14}/></button><button type="button" className="secondary-button" onClick={() => sendToDesk(polishReview)}><PenLine size={14}/> Send to Writing Desk</button></div></div>}<small>For now, review passages up to 12,000 characters. Suggestions are editorial guidance, not a substitute for fact-checking, proofreading or publisher specifications.</small></div>
        <div className="research-tool-card"><span className="research-tool-icon"><BookOpen size={18}/></span><h3>Writer's craft checklist</h3><ul className="polish-checklist"><li>Is each paragraph doing a clear job?</li><li>Are names, dates and places consistent?</li><li>Are quotations and outside facts attributed?</li><li>Does the tone suit the intended reader?</li><li>Have you checked spelling, punctuation and formatting?</li><li>Does the final manuscript follow your publisher's specifications?</li></ul></div>
      </div>}
      <p className="research-attribution">Research results, dictionary definitions and rhyme suggestions come from linked services. Verify facts and retain source details. Saved entries are scoped to the signed-in author's selected project.</p>
    </section>
  );
}
