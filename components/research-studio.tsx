"use client";

import { useMemo, useState } from "react";
import { BookOpen, BookmarkPlus, BookText, Globe2, Lightbulb, LoaderCircle, Music2, Search, Sparkles, WandSparkles } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Props = { userId: string; activeBookId: string };
type WebResult = { title: string; description: string; url: string };
type WordResult = { word: string; score?: number; numSyllables?: number };

const schemes = ["AABB", "ABAB", "ABBA", "ABCB", "AAAA", "自由 verse"];
const tabs = [
  { id: "discover", label: "Research & Discovery", icon: Globe2 },
  { id: "rhyme", label: "Rhyme Studio", icon: Music2 },
  { id: "polish", label: "Publishing Polish", icon: WandSparkles },
] as const;

export default function ResearchStudio({ userId, activeBookId }: Props) {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("discover");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WebResult[]>([]);
  const [researchBusy, setResearchBusy] = useState(false);
  const [researchError, setResearchError] = useState("");
  const [word, setWord] = useState("");
  const [rhymes, setRhymes] = useState<WordResult[]>([]);
  const [wordBusy, setWordBusy] = useState(false);
  const [wordError, setWordError] = useState("");
  const [definition, setDefinition] = useState("");
  const [scheme, setScheme] = useState("AABB");
  const [lines, setLines] = useState(["", "", "", ""]);
  const [polishText, setPolishText] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [saveBusy, setSaveBusy] = useState("");

  const polishNotes = useMemo(() => {
    const text = polishText.trim();
    if (!text) return [];
    const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
    const counts = new Map<string, number>();
    words.forEach((item) => counts.set(item, (counts.get(item) ?? 0) + 1));
    const repeated = [...counts.entries()].filter(([item, count]) => count > 3 && item.length > 3).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
    const longSentences = sentences.filter((s) => s.split(/\\s+/).length > 30).length;
    return [
      `${words.length} words across ${sentences.length} sentences.`,
      repeated.length ? `Words appearing more than three times: ${repeated.map(([item, count]) => `${item} (${count})`).join(", ")}.` : "No obvious overused words found in this sample.",
      longSentences ? `${longSentences} sentence(s) are longer than 30 words. Consider checking their rhythm and clarity.` : "No sentences longer than 30 words detected.",
    ];
  }, [polishText]);

  async function searchResearch(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setResearchBusy(true); setResearchError(""); setSavedMessage("");
    try {
      const response = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query.trim())}&format=json&origin=*&srlimit=8`);
      if (!response.ok) throw new Error("Research search is temporarily unavailable.");
      const data = await response.json();
      const items: WebResult[] = (data.query?.search ?? []).map((item: any) => ({
        title: item.title,
        description: String(item.snippet ?? "").replace(/<[^>]*>/g, ""),
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`,
      }));
      setResults(items);
      if (!items.length) setResearchError("No results found. Try a broader search phrase.");
    } catch (error) { setResearchError(error instanceof Error ? error.message : "Could not complete the search."); }
    finally { setResearchBusy(false); }
  }

  async function lookupWord(event: React.FormEvent) {
    event.preventDefault();
    if (!word.trim()) return;
    setWordBusy(true); setWordError(""); setDefinition(""); setSavedMessage("");
    try {
      const [rhymeResponse, dictionaryResponse] = await Promise.all([
        fetch(`https://api.datamuse.com/words?rel_rhy=${encodeURIComponent(word.trim())}&max=30`),
        fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.trim())}`),
      ]);
      if (!rhymeResponse.ok) throw new Error("The rhyme search is temporarily unavailable.");
      const rhymeData = await rhymeResponse.json();
      setRhymes((rhymeData ?? []).map((item: any) => ({ word: item.word, score: item.score, numSyllables: item.numSyllables })));
      if (dictionaryResponse.ok) {
        const dictionaryData = await dictionaryResponse.json();
        const meaning = dictionaryData?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
        setDefinition(meaning ?? "No short definition was returned.");
      } else setDefinition("No dictionary definition was found for this word.");
      if (!rhymeData?.length) setWordError("No close rhymes found. Try a different word or a shorter sound.");
    } catch (error) { setWordError(error instanceof Error ? error.message : "Could not look up that word."); }
    finally { setWordBusy(false); }
  }

  async function saveToVault(title: string, content: string, kind: "research" | "note", tag: string) {
    if (!activeBookId) return;
    setSaveBusy(title); setSavedMessage(""); setResearchError(""); setWordError("");
    const { error } = await getSupabase().from("knowledge_entries").insert({
      user_id: userId, book_id: activeBookId, kind, title, content,
      tags: [tag, "research-studio"], updated_at: new Date().toISOString(),
    });
    setSaveBusy("");
    if (error) setSavedMessage(error.message);
    else setSavedMessage(`Saved “${title}” to this project's Research Vault.`);
  }

  const schemeLetters = scheme === "自由 verse" ? ["A", "B", "C", "D"] : scheme.split("");

  return (
    <section className="research-studio">
      <div className="research-studio-intro">
        <div><span className="eyebrow">TOOLS FOR EVERY KIND OF WRITER</span><h2>Research & Creative Language Studio</h2><p>Explore a subject, discover stronger words, shape rhymes and review a draft. Save useful discoveries to the active project.</p></div>
        <span className="research-project-label"><BookOpen size={14}/> Project-linked</span>
      </div>
      <div className="research-studio-tabs" role="tablist" aria-label="Research tools">
        {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "active" : ""} onClick={() => { setTab(item.id); setSavedMessage(""); }}><item.icon size={16}/>{item.label}</button>)}
      </div>
      {savedMessage && <p className="research-feedback" role="status">{savedMessage}</p>}
      {!activeBookId && <p className="research-feedback">Choose a project above to save research and words to its vault.</p>}

      {tab === "discover" && <div className="research-tool-grid">
        <div className="research-tool-card">
          <span className="research-tool-icon"><Search size={18}/></span><h3>Internet Research</h3><p>Search reference material and open source pages without leaving your writing workspace.</p>
          <form className="research-inline-form" onSubmit={searchResearch}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a topic, place, person or idea"/><button className="primary-button" disabled={researchBusy || !query.trim()}>{researchBusy ? <LoaderCircle className="spin" size={15}/> : <Search size={15}/>} Search</button></form>
          <small>Search provider: Wikipedia. Each result links to its original page. Verify facts with primary sources before publication.</small>
          {researchError && <p className="research-error">{researchError}</p>}
          <div className="research-result-list">{results.map((item) => <article className="research-result" key={item.url}><div><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a><p>{item.description}</p><small>{item.url}</small></div><button type="button" title="Save source to this project" disabled={!activeBookId || !!saveBusy} onClick={() => saveToVault(item.title, `${item.description}\\n\\nSource: ${item.url}`, "research", "source")}><BookmarkPlus size={16}/></button></article>)}</div>
        </div>
        <div className="research-tool-card research-ideas-card"><span className="research-tool-icon"><Lightbulb size={18}/></span><h3>Idea Discovery</h3><p>Use a topic as a launch point. Explore different angles before deciding what belongs in your work.</p><div className="idea-prompts"><span>What is commonly misunderstood?</span><span>What changed over time?</span><span>Whose perspective is missing?</span><span>What detail would make this feel real?</span><span>What questions still need reliable answers?</span></div><small>Idea prompts are starting points, not facts. Keep research and creative interpretation distinct.</small></div>
        <div className="research-tool-card"><span className="research-tool-icon"><BookText size={18}/></span><h3>Dictionary & Word Insight</h3><p>Look up a word in Rhyme Studio to see a concise definition and related sound options. Use the results to build vocabulary with intention.</p><button type="button" className="secondary-button" onClick={() => setTab("rhyme")}>Open word bank <Music2 size={15}/></button></div>
      </div>}

      {tab === "rhyme" && <div className="rhyme-studio-layout">
        <div className="research-tool-card">
          <span className="research-tool-icon"><Music2 size={18}/></span><h3>Smart Word Bank</h3><p>Find rhymes, check syllable counts and explore a definition when a line gets stuck.</p>
          <form className="research-inline-form" onSubmit={lookupWord}><input value={word} onChange={(event) => setWord(event.target.value)} placeholder="Enter a word, e.g. light"/><button className="primary-button" disabled={wordBusy || !word.trim()}>{wordBusy ? <LoaderCircle className="spin" size={15}/> : <Search size={15}/>} Find words</button></form>
          {definition && <div className="word-definition"><b>{word}</b><p>{definition}</p></div>}
          {wordError && <p className="research-error">{wordError}</p>}
          <div className="rhyme-word-grid">{rhymes.map((item) => <div className="rhyme-word" key={item.word}><button type="button" onClick={() => setWord(item.word)}>{item.word}</button><small>{item.numSyllables ? `${item.numSyllables} syllables` : "Rhyme match"}</small><button type="button" title="Save word to your collection" disabled={!activeBookId || !!saveBusy} onClick={() => saveToVault(item.word, `Word: ${item.word}\\nRhyme search for: ${word}\\nSyllables: ${item.numSyllables ?? "not provided"}`, "note", "word-bank")}><BookmarkPlus size={14}/></button></div>)}</div>
          <small>Rhyme matches are ranked suggestions. Some are near or slant rhymes, so read them aloud and choose what fits.</small>
        </div>
        <div className="research-tool-card">
          <span className="research-tool-icon"><Sparkles size={18}/></span><h3>Rhyme Scheme Builder</h3><p>Choose a pattern and draft into each line slot. Matching letters show which lines should rhyme.</p>
          <label className="research-field-label">Rhyme pattern<select value={scheme} onChange={(event) => setScheme(event.target.value)}>{schemes.map((item) => <option key={item} value={item}>{item === "自由 verse" ? "Free verse" : item}</option>)}</select></label>
          <div className="scheme-lines">{schemeLetters.map((letter, index) => <label key={index}><span>{index + 1}<b>{letter}</b></span><textarea value={lines[index] ?? ""} onChange={(event) => setLines((old) => old.map((line, i) => i === index ? event.target.value : line))} placeholder={`Line ${index + 1} ending in rhyme ${letter}`}/></label>)}</div>
          <button type="button" className="secondary-button" disabled={!activeBookId || !lines.some((line) => line.trim())} onClick={() => saveToVault(`Rhyme draft · ${scheme}`, lines.map((line, index) => `${index + 1} [${schemeLetters[index]}]: ${line}`).join("\\n"), "note", "rhyme-draft")}>Save rhyme draft <BookmarkPlus size={15}/></button>
        </div>
      </div>}

      {tab === "polish" && <div className="research-tool-grid">
        <div className="research-tool-card polish-card"><span className="research-tool-icon"><WandSparkles size={18}/></span><h3>Publishing Polish</h3><p>Paste a passage for a quick mechanical review. This first-pass checker flags patterns for you to inspect; it does not rewrite or replace your voice.</p><textarea value={polishText} onChange={(event) => setPolishText(event.target.value)} placeholder="Paste a paragraph or passage to review…"/>{polishNotes.length > 0 && <div className="polish-findings">{polishNotes.map((note) => <p key={note}>{note}</p>)}</div>}<small>Use your editor and a full proofreading pass for grammar, punctuation, consistency, formatting and final publication checks.</small></div>
        <div className="research-tool-card"><span className="research-tool-icon"><BookOpen size={18}/></span><h3>Writer's craft checklist</h3><ul className="polish-checklist"><li>Is each paragraph doing a clear job?</li><li>Are names, dates and places consistent?</li><li>Are quotations and outside facts attributed?</li><li>Does the tone suit the intended reader?</li><li>Have you checked spelling, punctuation and formatting?</li><li>Does the final manuscript follow your publisher's specifications?</li></ul></div>
      </div>}
      <p className="research-attribution">Research results and dictionary/rhyme data are supplied by their linked services. Always verify facts and retain source details. Saved entries are private to the signed-in author's project under the app's existing account and book access rules.</p>
    </section>
  );
}
