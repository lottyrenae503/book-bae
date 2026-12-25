"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Globe2, Lightbulb, Plus, Search, Trash2, Pencil, X, Save, Users } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import ResearchStudio from "@/components/research-studio";

type BookOption = { id: string; title: string };
type Entry = { id: string; book_id: string; kind: string; title: string; content: string; tags: string[]; updated_at?: string };

type Props = {
  section: "knowledge" | "characters" | "research";
  userId: string;
  books: BookOption[];
  activeBookId: string;
  onBookChange: (id: string) => void;
  onSendToWritingDesk: (content: string) => void;
};

const views = {
  knowledge: {
    title: "Knowledge Bank",
    eyebrow: "IDEAS WORTH KEEPING",
    description: "A home for notes, outlines, character details and discoveries tied to each project.",
    kinds: ["note", "outline", "character", "worldbuilding", "research", "timeline", "memory", "thesis", "exercise", "illustration"],
  },
  characters: {
    title: "Characters & Worlds",
    eyebrow: "BUILD A WORLD THAT FEELS ALIVE",
    description: "Keep character profiles, relationships, places, lore and timelines together.",
    kinds: ["character", "worldbuilding", "timeline"],
  },
  research: {
    title: "Research Vault",
    eyebrow: "KEEP THE RECEIPTS WITH THE STORY",
    description: "Collect source notes, useful facts, thesis ideas and research leads for your project.",
    kinds: ["research", "thesis", "note"],
  },
} as const;

const labels: Record<string, string> = {
  note: "General note", outline: "Outline", character: "Character", worldbuilding: "Worldbuilding",
  research: "Research", timeline: "Timeline", memory: "Memory", thesis: "Thesis",
  exercise: "Exercise", illustration: "Illustration",
};

export default function KnowledgeHubs({ section, userId, books, activeBookId, onBookChange, onSendToWritingDesk }: Props) {
  const config = views[section];
  const allowedKinds: readonly string[] = config.kinds;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [kind, setKind] = useState<string>(section === "characters" ? "character" : section === "research" ? "research" : "note");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [knowledgeQuestion, setKnowledgeQuestion] = useState("");
  const [knowledgeAnswer, setKnowledgeAnswer] = useState("");
  const [knowledgeSources, setKnowledgeSources] = useState<string[]>([]);
  const [askingKnowledge, setAskingKnowledge] = useState(false);

  useEffect(() => {
    // Clear project-specific assistant state whenever the selected book changes.
    setKnowledgeQuestion("");
    setKnowledgeAnswer("");
    setKnowledgeSources([]);
    setError("");
    setMessage("");
    if (!activeBookId) { setEntries([]); return; }
    let live = true;
    getSupabase().from("knowledge_entries").select("*").eq("book_id", activeBookId).eq("user_id", userId).order("updated_at", { ascending: false })
      .then(({ data, error: loadError }) => {
        if (!live) return;
        if (loadError) setError(loadError.message);
        else setEntries(data ?? []);
      });
    return () => { live = false; };
  }, [activeBookId, userId]);

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => allowedKinds.includes(entry.kind))
      .filter((entry) => filter === "all" || entry.kind === filter)
      .filter((entry) => !q || entry.title.toLowerCase().includes(q) || entry.content.toLowerCase().includes(q) || (entry.tags ?? []).some((tag) => tag.toLowerCase().includes(q)));
  }, [entries, config.kinds, filter, search]);

  function resetForm() {
    setTitle(""); setContent(""); setTagsText(""); setEditingId(null);
    setKind(section === "characters" ? "character" : section === "research" ? "research" : "note");
  }

  function startEdit(entry: Entry) {
    setEditingId(entry.id); setTitle(entry.title); setContent(entry.content);
    setTagsText((entry.tags ?? []).join(", ")); setKind(entry.kind);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveEntry(event: React.FormEvent) {
    event.preventDefault();
    if (!activeBookId || !title.trim()) return;
    setBusy(true); setError(""); setMessage("");
    const payload = {
      user_id: userId, book_id: activeBookId, kind, title: title.trim(), content: content.trim(),
      tags: tagsText.split(",").map((tag) => tag.trim()).filter(Boolean),
      updated_at: new Date().toISOString(),
    };
    const result = editingId
      ? await getSupabase().from("knowledge_entries").update(payload).eq("id", editingId).eq("user_id", userId).select().single()
      : await getSupabase().from("knowledge_entries").insert(payload).select().single();
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    setEntries((old) => editingId ? old.map((entry) => entry.id === editingId ? result.data : entry) : [result.data, ...old]);
    resetForm(); setMessage(editingId ? "Entry updated." : "Saved to your vault.");
  }

  async function deleteEntry(id: string) {
    if (!window.confirm("Delete this entry from this project?")) return;
    const { error: deleteError } = await getSupabase().from("knowledge_entries").delete().eq("id", id).eq("user_id", userId);
    if (deleteError) setError(deleteError.message);
    else { setEntries((old) => old.filter((entry) => entry.id !== id)); if (editingId === id) resetForm(); setMessage("Entry deleted."); }
  }

  return (
    <div className="author-hub knowledge-hub">
      <div className="page-heading">
        <div><span className="eyebrow">{config.eyebrow}</span><h1>{config.title}</h1><p className="muted">{config.description}</p></div>
        <label className="hub-book-picker">Project
          <select value={activeBookId} onChange={(event) => onBookChange(event.target.value)}>
            <option value="">Choose a project</option>
            {books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}
          </select>
        </label>
      </div>

      {!activeBookId ? <div className="empty-state"><BookOpen size={27}/><h3>Choose a project first</h3><p>Each vault is organized by project, so your notes stay with the right manuscript.</p></div> : (
        <>
          {section === "research" && <ResearchStudio userId={userId} activeBookId={activeBookId} onSendToWritingDesk={onSendToWritingDesk} onEntrySaved={(entry) => setEntries((old) => [entry, ...old.filter((item) => item.id !== entry.id)])} />}
          {section === "knowledge" && (
            <section className="knowledge-assistant-panel">
              <div className="knowledge-assistant-heading">
                <span className="eyebrow">YOUR PROJECT, YOUR SOURCE OF TRUTH</span>
                <h2><Lightbulb size={19}/> Ask My Knowledge Bank</h2>
                <p className="muted">Ask a question about the notes, characters, research and ideas saved in this project. Answers use your saved entries, not guesses about your story.</p>
              </div>
              <form onSubmit={async (event) => {
                event.preventDefault();
                if (!knowledgeQuestion.trim() || askingKnowledge) return;
                setAskingKnowledge(true); setKnowledgeAnswer(""); setKnowledgeSources([]); setError("");
                try {
                  const { data: sessionData } = await getSupabase().auth.getSession();
                  const token = sessionData.session?.access_token;
                  if (!token) throw new Error("Please sign in again to ask about this project.");
                  const response = await fetch("/api/knowledge/ask", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ bookId: activeBookId, question: knowledgeQuestion.trim() }),
                  });
                  const result = await response.json();
                  if (!response.ok) throw new Error(result.error || "The Knowledge Bank could not answer right now.");
                  setKnowledgeAnswer(result.answer || "I couldn't find enough information in this project's saved entries to answer that.");
                  setKnowledgeSources(result.sources ?? []);
                } catch (askError) {
                  setError(askError instanceof Error ? askError.message : "Something went wrong.");
                } finally { setAskingKnowledge(false); }
              }}>
                <label htmlFor="knowledge-question">What would you like to find or connect?</label>
                <textarea id="knowledge-question" value={knowledgeQuestion} onChange={(event) => setKnowledgeQuestion(event.target.value)} placeholder="Example: What have I decided about my main character's childhood?" rows={3}/>
                <button className="primary-button" disabled={askingKnowledge || !knowledgeQuestion.trim()}>{askingKnowledge ? "Checking your project notes…" : <><Search size={15}/> Ask my Knowledge Bank</>}</button>
              </form>
              {knowledgeAnswer && <div className="knowledge-answer">
                <h3>From your project notes</h3>
                <p>{knowledgeAnswer}</p>
                {!!knowledgeSources.length && <small>Entries consulted: {knowledgeSources.join(" · ")}</small>}
                <button type="button" className="secondary-button" onClick={() => onSendToWritingDesk(knowledgeAnswer)}> <BookOpen size={15}/> Send answer to Writing Desk</button>
              </div>}
            </section>
          )}
          <div className="knowledge-layout">
            <form className="hub-form knowledge-editor" onSubmit={saveEntry}>
              <h2>{editingId ? <Pencil size={18}/> : <Plus size={18}/>} {editingId ? "Edit entry" : section === "characters" ? "Add to your story world" : section === "research" ? "Save a research note" : "Capture an idea"}</h2>
              <label>Entry type<select value={kind} onChange={(event) => setKind(event.target.value)}>{config.kinds.map((value) => <option key={value} value={value}>{labels[value] ?? value}</option>)}</select></label>
              <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder={section === "characters" ? "Character name or place" : section === "research" ? "Research topic or source" : "Give this entry a name"}/></label>
              <label>Details<textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder={section === "characters" ? "Appearance, personality, history, relationships, rules of the world…" : section === "research" ? "Key facts, source details, questions to verify, useful links…" : "Write down the detail while it is fresh…"}/></label>
              <label>Tags <span className="muted">(comma separated)</span><input value={tagsText} onChange={(event) => setTagsText(event.target.value)} placeholder="family, setting, source, chapter 2"/></label>
              <div className="knowledge-form-actions"><button className="primary-button" disabled={busy || !title.trim()}>{busy ? "Saving…" : <><Save size={15}/> {editingId ? "Update entry" : "Save entry"}</>}</button>{editingId && <button type="button" className="secondary-button" onClick={resetForm}><X size={15}/> Cancel</button>}</div>
              {error && <p className="error hub-feedback">{error}</p>}{message && <p className="hub-success">{message}</p>}
            </form>

            <section className="knowledge-results">
              <div className="knowledge-tools">
                <div className="knowledge-search"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search titles, notes and tags"/></div>
                <select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter entries">
                  <option value="all">All types</option>{config.kinds.map((value) => <option key={value} value={value}>{labels[value] ?? value}</option>)}
                </select>
              </div>
              <div className="knowledge-count"><span>{visibleEntries.length} {visibleEntries.length === 1 ? "entry" : "entries"}</span><span>{section === "characters" ? <Users size={14}/> : section === "research" ? <Globe2 size={14}/> : <Lightbulb size={14}/>} {books.find((book) => book.id === activeBookId)?.title}</span></div>
              {visibleEntries.length ? visibleEntries.map((entry) => (
                <article className="knowledge-entry" key={entry.id}>
                  <div className="knowledge-entry-top"><span className="knowledge-kind">{labels[entry.kind] ?? entry.kind}</span><div><button type="button" onClick={() => startEdit(entry)} aria-label="Edit entry"><Pencil size={15}/></button><button type="button" onClick={() => deleteEntry(entry.id)} aria-label="Delete entry"><Trash2 size={15}/></button></div></div>
                  <h3>{entry.title}</h3><p>{entry.content || "No details added yet."}</p><button type="button" className="secondary-button knowledge-use-button" onClick={() => onSendToWritingDesk(`[From Knowledge Bank: ${entry.title}]\\n${entry.content}`)}><BookOpen size={14}/> Use in Writing Desk</button>
                  {!!entry.tags?.length && <div className="knowledge-tags">{entry.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
                  <small>Updated {entry.updated_at ? new Date(entry.updated_at).toLocaleDateString() : "recently"}</small>
                </article>
              )) : <div className="empty-state compact"><Lightbulb size={25}/><h3>{search || filter !== "all" ? "No matching entries" : "Your vault is ready"}</h3><p>{search || filter !== "all" ? "Try another search or filter." : "Save your first entry using the form."}</p></div>}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

