"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, Plus, Target, Trash2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type BookOption = { id: string; title: string; daily_word_goal: number };
type Milestone = { id: string; book_id: string; title: string; due_date: string; done: boolean };
type WritingBlock = { id: string; book_id: string; title: string; starts_at: string; duration_minutes: number; completed: boolean };
type WritingSession = { id: string; book_id: string; session_date: string; words: number; minutes: number; note: string };

type Props = {
  section: "planner" | "goals";
  userId: string;
  books: BookOption[];
  activeBookId: string;
  onBookChange: (id: string) => void;
};

function localDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function AuthorHubs({ section, userId, books, activeBookId, onBookChange }: Props) {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [blocks, setBlocks] = useState<WritingBlock[]>([]);
  const [sessions, setSessions] = useState<WritingSession[]>([]);
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDate, setMilestoneDate] = useState(localDate(7));
  const [blockTitle, setBlockTitle] = useState("Writing session");
  const [blockDate, setBlockDate] = useState(`${localDate()}T18:00`);
  const [blockMinutes, setBlockMinutes] = useState("45");
  const [sessionWords, setSessionWords] = useState("");
  const [sessionMinutes, setSessionMinutes] = useState("");
  const [sessionNote, setSessionNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeBook = books.find((book) => book.id === activeBookId) ?? null;
  const dailyGoal = activeBook?.daily_word_goal ?? 1000;
  const todayWords = sessions.filter((session) => session.session_date === localDate()).reduce((sum, session) => sum + session.words, 0);
  const weekWords = sessions.filter((session) => {
    const date = new Date(`${session.session_date}T12:00:00`);
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    start.setHours(0, 0, 0, 0);
    return date >= start && date <= today;
  }).reduce((sum, session) => sum + session.words, 0);
  const weekMinutes = sessions.filter((session) => {
    const date = new Date(`${session.session_date}T12:00:00`);
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    start.setHours(0, 0, 0, 0);
    return date >= start && date <= today;
  }).reduce((sum, session) => sum + session.minutes, 0);
  const progress = Math.min(100, Math.round((todayWords / Math.max(1, dailyGoal)) * 100));
  const recentSessions = useMemo(() => sessions.slice(0, 7), [sessions]);

  const loadHubData = useCallback(async (bookId: string) => {
    setError("");
    const supabase = getSupabase();
    if (section === "planner") {
      const [milestoneResult, blockResult] = await Promise.all([
        supabase.from("milestones").select("*").eq("book_id", bookId).order("due_date"),
        supabase.from("writing_blocks").select("*").eq("book_id", bookId).order("starts_at"),
      ]);
      if (milestoneResult.error) setError(milestoneResult.error.message);
      else setMilestones(milestoneResult.data ?? []);
      if (blockResult.error) setError(blockResult.error.message);
      else setBlocks(blockResult.data ?? []);
    } else {
      const result = await supabase.from("writing_sessions").select("*").eq("book_id", bookId).order("session_date", { ascending: false }).limit(60);
      if (result.error) setError(result.error.message);
      else setSessions(result.data ?? []);
    }
  }, [section]);

  useEffect(() => {
    if (activeBookId) loadHubData(activeBookId);
    else { setMilestones([]); setBlocks([]); setSessions([]); }
  }, [activeBookId, loadHubData]);

  async function addMilestone(event: React.FormEvent) {
    event.preventDefault();
    if (!activeBookId || !milestoneTitle.trim()) return;
    setBusy(true); setError(""); setMessage("");
    const { data, error } = await getSupabase().from("milestones").insert({
      user_id: userId, book_id: activeBookId, title: milestoneTitle.trim(), due_date: milestoneDate,
    }).select().single();
    setBusy(false);
    if (error) setError(error.message);
    else { setMilestones((items) => [...items, data].sort((a, b) => a.due_date.localeCompare(b.due_date))); setMilestoneTitle(""); setMessage("Milestone added."); }
  }

  async function toggleMilestone(item: Milestone) {
    const { error } = await getSupabase().from("milestones").update({ done: !item.done }).eq("id", item.id);
    if (error) setError(error.message);
    else setMilestones((items) => items.map((row) => row.id === item.id ? { ...row, done: !row.done } : row));
  }

  async function deleteMilestone(id: string) {
    const { error } = await getSupabase().from("milestones").delete().eq("id", id);
    if (error) setError(error.message);
    else setMilestones((items) => items.filter((item) => item.id !== id));
  }

  async function addBlock(event: React.FormEvent) {
    event.preventDefault();
    if (!activeBookId || !blockTitle.trim()) return;
    setBusy(true); setError(""); setMessage("");
    const { data, error } = await getSupabase().from("writing_blocks").insert({
      user_id: userId, book_id: activeBookId, title: blockTitle.trim(),
      starts_at: new Date(blockDate).toISOString(), duration_minutes: Number(blockMinutes) || 45,
    }).select().single();
    setBusy(false);
    if (error) setError(error.message);
    else { setBlocks((items) => [...items, data].sort((a, b) => a.starts_at.localeCompare(b.starts_at))); setMessage("Writing session scheduled."); }
  }

  async function toggleBlock(item: WritingBlock) {
    const { error } = await getSupabase().from("writing_blocks").update({ completed: !item.completed }).eq("id", item.id);
    if (error) setError(error.message);
    else setBlocks((items) => items.map((row) => row.id === item.id ? { ...row, completed: !row.completed } : row));
  }

  async function addSession(event: React.FormEvent) {
    event.preventDefault();
    if (!activeBookId) return;
    const words = Math.max(0, Number(sessionWords) || 0);
    const minutes = Math.max(0, Number(sessionMinutes) || 0);
    if (!words && !minutes) { setError("Add your word count or writing time first."); return; }
    setBusy(true); setError(""); setMessage("");
    const { data, error } = await getSupabase().from("writing_sessions").insert({
      user_id: userId, book_id: activeBookId, session_date: localDate(), words, minutes, note: sessionNote.trim(),
    }).select().single();
    setBusy(false);
    if (error) setError(error.message);
    else {
      setSessions((items) => [data, ...items]);
      setSessionWords(""); setSessionMinutes(""); setSessionNote(""); setMessage("Writing progress logged.");
    }
  }

  return (
    <div className="author-hub">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{section === "planner" ? "MAKE SPACE FOR THE WORDS" : "SMALL STEPS ADD UP"}</span>
          <h1>{section === "planner" ? "Writing Planner" : "Goals & Progress"}</h1>
          <p className="muted">{section === "planner" ? "Plan your writing time and keep important book milestones in view." : "Track your writing sessions, celebrate progress and keep your goals realistic."}</p>
        </div>
        <label className="hub-book-picker">Project
          <select value={activeBookId} onChange={(event) => onBookChange(event.target.value)}>
            <option value="">Choose a project</option>
            {books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}
          </select>
        </label>
      </div>

      {!activeBook ? <div className="empty-state"><Target size={26}/><h3>Choose a project to get started</h3><p>Your planner and progress are organized by project.</p></div> : section === "planner" ? (
        <>
          <div className="hub-two-column">
            <form className="hub-form" onSubmit={addMilestone}>
              <h2><Target size={18}/> Add a milestone</h2>
              <label>What do you want to finish?<input value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="Finish the first draft" required /></label>
              <label>Target date<input type="date" value={milestoneDate} onChange={(event) => setMilestoneDate(event.target.value)} required /></label>
              <button className="primary-button" disabled={busy}><Plus size={16}/> Add milestone</button>
            </form>
            <form className="hub-form" onSubmit={addBlock}>
              <h2><CalendarDays size={18}/> Schedule writing time</h2>
              <label>Session name<input value={blockTitle} onChange={(event) => setBlockTitle(event.target.value)} required /></label>
              <label>Date and time<input type="datetime-local" value={blockDate} onChange={(event) => setBlockDate(event.target.value)} required /></label>
              <label>Duration<select value={blockMinutes} onChange={(event) => setBlockMinutes(event.target.value)}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">90 minutes</option><option value="120">2 hours</option></select></label>
              <button className="primary-button" disabled={busy}><Plus size={16}/> Schedule session</button>
            </form>
          </div>
          <div className="hub-two-column hub-lists">
            <section className="hub-panel"><div className="hub-panel-heading"><h2>Project milestones</h2><span>{milestones.filter((item) => item.done).length}/{milestones.length} complete</span></div>
              {milestones.length ? milestones.map((item) => <article className={item.done ? "hub-row is-done" : "hub-row"} key={item.id}><button className="hub-check" onClick={() => toggleMilestone(item)} aria-label={item.done ? "Mark incomplete" : "Mark complete"}><CheckCircle2 size={18}/></button><div><b>{item.title}</b><small>Due {new Date(`${item.due_date}T12:00:00`).toLocaleDateString()}</small></div><button className="hub-delete" onClick={() => deleteMilestone(item.id)} aria-label="Delete milestone"><Trash2 size={15}/></button></article>) : <p className="muted">Your milestones will appear here.</p>}
            </section>
            <section className="hub-panel"><div className="hub-panel-heading"><h2>Writing sessions</h2><span>{blocks.length} scheduled</span></div>
              {blocks.length ? blocks.map((item) => <article className={item.completed ? "hub-row is-done" : "hub-row"} key={item.id}><button className="hub-check" onClick={() => toggleBlock(item)} aria-label={item.completed ? "Mark incomplete" : "Mark complete"}><CheckCircle2 size={18}/></button><div><b>{item.title}</b><small>{new Date(item.starts_at).toLocaleString()} · {item.duration_minutes} min</small></div></article>) : <p className="muted">Your scheduled writing time will appear here.</p>}
            </section>
          </div>
        </>
      ) : (
        <>
          <div className="progress-grid">
            <article className="progress-card"><span>Today's words</span><strong>{todayWords.toLocaleString()}</strong><small>of {dailyGoal.toLocaleString()} word daily goal</small><div className="progress-track"><span style={{ width: `${progress}%` }}/></div><b>{progress}%</b></article>
            <article className="progress-card"><span>This week's words</span><strong>{weekWords.toLocaleString()}</strong><small>Words recorded since Monday</small></article>
            <article className="progress-card"><span>Writing time</span><strong>{weekMinutes.toLocaleString()} min</strong><small>This week's logged writing time</small></article>
          </div>
          <div className="hub-two-column hub-lists goals-layout">
            <form className="hub-form" onSubmit={addSession}>
              <h2><Clock3 size={18}/> Log a writing session</h2>
              <label>Words written<input type="number" min="0" value={sessionWords} onChange={(event) => setSessionWords(event.target.value)} placeholder="e.g. 450" /></label>
              <label>Minutes spent writing<input type="number" min="0" value={sessionMinutes} onChange={(event) => setSessionMinutes(event.target.value)} placeholder="e.g. 30" /></label>
              <label>Note (optional)<textarea value={sessionNote} onChange={(event) => setSessionNote(event.target.value)} placeholder="What moved forward today?" /></label>
              <button className="primary-button" disabled={busy}><Plus size={16}/> Save progress</button>
            </form>
            <section className="hub-panel"><div className="hub-panel-heading"><h2>Recent writing sessions</h2><span>{sessions.length} recorded</span></div>
              {recentSessions.length ? recentSessions.map((item) => <article className="session-row" key={item.id}><div><b>{new Date(`${item.session_date}T12:00:00`).toLocaleDateString()}</b><small>{item.note || "Writing progress"}</small></div><strong>{item.words.toLocaleString()} words</strong><span>{item.minutes} min</span></article>) : <p className="muted">Your writing history will build here, one session at a time.</p>}
            </section>
          </div>
        </>
      )}
      {error && <p className="error hub-feedback">{error}</p>}
      {message && <p className="hub-success">{message}</p>}
    </div>
  );
}
