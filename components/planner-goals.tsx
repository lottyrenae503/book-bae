"use client";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Target, Plus, CheckCircle2, Circle, Clock3, BookOpen, Trash2, Flag, TrendingUp } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Book = { id: string; title: string; daily_word_goal: number };
type Block = { id: string; title: string; starts_at: string; duration_minutes: number; completed: boolean };
type Milestone = { id: string; title: string; due_date: string; done: boolean };
type Session = { id: string; session_date: string; words: number; minutes: number; note: string };

export default function PlannerGoals({ section, userId, books, activeBookId, onBookChange }: {
  section: "planner" | "goals"; userId: string; books: Book[]; activeBookId: string; onBookChange: (id: string) => void;
}) {
  const [blocks,setBlocks] = useState<Block[]>([]);
  const [milestones,setMilestones] = useState<Milestone[]>([]);
  const [sessions,setSessions] = useState<Session[]>([]);
  const [title,setTitle] = useState(""); const [startsAt,setStartsAt] = useState(""); const [duration,setDuration] = useState("45");
  const [milestoneTitle,setMilestoneTitle] = useState(""); const [dueDate,setDueDate] = useState("");
  const [words,setWords] = useState(""); const [minutes,setMinutes] = useState("30"); const [note,setNote] = useState("");
  const [dailyGoal,setDailyGoal] = useState("1000"); const [saving,setSaving] = useState(false); const [message,setMessage] = useState("");
  const book = books.find((item) => item.id === activeBookId) ?? null;
  const today = new Date().toISOString().slice(0,10);

  useEffect(() => {
    if (!activeBookId) { setBlocks([]); setMilestones([]); setSessions([]); return; }
    let live = true; const db = getSupabase();
    Promise.all([
      db.from("writing_blocks").select("*").eq("book_id",activeBookId).order("starts_at"),
      db.from("milestones").select("*").eq("book_id",activeBookId).order("due_date"),
      db.from("writing_sessions").select("*").eq("book_id",activeBookId).order("session_date",{ascending:false}).limit(100)
    ]).then(([b,m,s]) => {
      if (!live) return;
      if (b.error) setMessage(b.error.message); else setBlocks(b.data ?? []);
      if (m.error) setMessage(m.error.message); else setMilestones(m.data ?? []);
      if (s.error) setMessage(s.error.message); else setSessions(s.data ?? []);
    });
    return () => { live = false; };
  },[activeBookId]);
  useEffect(() => { setDailyGoal(String(book?.daily_word_goal ?? 1000)); },[activeBookId,book?.daily_word_goal]);

  const weekWords = useMemo(() => {
    const monday = new Date(); monday.setHours(0,0,0,0); monday.setDate(monday.getDate()-((monday.getDay()+6)%7));
    return sessions.filter(s => new Date(s.session_date+"T00:00:00") >= monday).reduce((n,s) => n+s.words,0);
  },[sessions]);
  const totalWords = sessions.reduce((n,s) => n+s.words,0);
  const totalMinutes = sessions.reduce((n,s) => n+s.minutes,0);
  const todayWords = sessions.filter(s => s.session_date === today).reduce((n,s) => n+s.words,0);

  async function addBlock(e: React.FormEvent) {
    e.preventDefault(); if (!book || !title.trim() || !startsAt) return;
    setSaving(true); setMessage("");
    const {data,error} = await getSupabase().from("writing_blocks").insert({user_id:userId,book_id:book.id,title:title.trim(),starts_at:new Date(startsAt).toISOString(),duration_minutes:Number(duration)||45}).select().single();
    setSaving(false); if (error) setMessage(error.message); else {setBlocks(old=>[...old,data].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)));setTitle("");setStartsAt("");setMessage("Writing block added.");}
  }
  async function addMilestone(e: React.FormEvent) {
    e.preventDefault(); if (!book || !milestoneTitle.trim() || !dueDate) return;
    setSaving(true); setMessage("");
    const {data,error} = await getSupabase().from("milestones").insert({user_id:userId,book_id:book.id,title:milestoneTitle.trim(),due_date:dueDate}).select().single();
    setSaving(false); if (error) setMessage(error.message); else {setMilestones(old=>[...old,data].sort((a,b)=>a.due_date.localeCompare(b.due_date)));setMilestoneTitle("");setDueDate("");setMessage("Milestone added.");}
  }
  async function toggleBlock(item: Block) {
    const completed=!item.completed; const {error}=await getSupabase().from("writing_blocks").update({completed}).eq("id",item.id);
    if(error)setMessage(error.message);else setBlocks(old=>old.map(x=>x.id===item.id?{...x,completed}:x));
  }
  async function toggleMilestone(item: Milestone) {
    const done=!item.done; const {error}=await getSupabase().from("milestones").update({done}).eq("id",item.id);
    if(error)setMessage(error.message);else setMilestones(old=>old.map(x=>x.id===item.id?{...x,done}:x));
  }
  async function deleteRow(table:"writing_blocks"|"milestones",id:string) {
    const {error}=await getSupabase().from(table).delete().eq("id",id);
    if(error)setMessage(error.message);else if(table==="writing_blocks")setBlocks(old=>old.filter(x=>x.id!==id));else setMilestones(old=>old.filter(x=>x.id!==id));
  }
  async function saveGoal(e:React.FormEvent) {
    e.preventDefault(); if(!book)return; const value=Math.max(1,Number(dailyGoal)||1000);
    const {error}=await getSupabase().from("books").update({daily_word_goal:value,updated_at:new Date().toISOString()}).eq("id",book.id);
    if(error)setMessage(error.message);else setMessage("Daily writing goal saved.");
  }
  async function logSession(e:React.FormEvent) {
    e.preventDefault(); if(!book)return; setSaving(true);setMessage("");
    const {data,error}=await getSupabase().from("writing_sessions").insert({user_id:userId,book_id:book.id,session_date:today,words:Math.max(0,Number(words)||0),minutes:Math.max(0,Number(minutes)||0),note:note.trim()}).select().single();
    setSaving(false);if(error)setMessage(error.message);else{setSessions(old=>[data,...old]);setWords("");setNote("");setMessage("Writing session logged.");}
  }

  return <div className="planner-goals">
    <div className="page-heading planner-heading"><div><span className="eyebrow">{section==="planner"?"MAKE SPACE FOR YOUR WORDS":"SMALL STEPS ADD UP"}</span><h1>{section==="planner"?"Writing Planner":"Goals & Progress"}</h1><p className="muted">{section==="planner"?"Plan writing sessions and keep project milestones in view.":"Set a daily target, log writing sessions and track your progress."}</p></div>
      <label className="planner-book-picker"><span>ACTIVE PROJECT</span><select value={activeBookId} onChange={e=>onBookChange(e.target.value)}><option value="">Choose a project</option>{books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label>
    </div>
    {!book ? <div className="empty-state"><BookOpen size={26}/><h3>Choose a project first</h3><p>Your planner and goals are organized by writing project.</p></div> : section==="planner" ? <>
      <div className="planner-summary"><div className="stat-card"><span>Scheduled sessions</span><strong>{blocks.length}</strong><small>{blocks.filter(x=>x.completed).length} completed</small></div><div className="stat-card"><span>Project milestones</span><strong>{milestones.length}</strong><small>{milestones.filter(x=>x.done).length} completed</small></div><div className="stat-card accent-stat"><span>Next milestone</span><strong className="date-stat">{milestones.find(x=>!x.done)?.due_date ? new Date(milestones.find(x=>!x.done)!.due_date+"T00:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"}) : "Not set"}</strong><small>{milestones.find(x=>!x.done)?.title ?? "Add a milestone below"}</small></div></div>
      <div className="planner-columns"><section className="hub-form planner-form"><h2><CalendarDays size={19}/> Schedule a writing block</h2><form onSubmit={addBlock}>
        <label>What will you work on?<input value={title} onChange={e=>setTitle(e.target.value)} required placeholder="e.g. Draft chapter three"/></label><label>Date and time<input type="datetime-local" value={startsAt} onChange={e=>setStartsAt(e.target.value)} required/></label><label>Duration<select value={duration} onChange={e=>setDuration(e.target.value)}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">90 minutes</option><option value="120">2 hours</option></select></label><button className="primary-button" disabled={saving}><Plus size={16}/> Add to planner</button>
      </form><div className="planner-divider"/><h2><Flag size={19}/> Add a project milestone</h2><form onSubmit={addMilestone}><label>Milestone<input value={milestoneTitle} onChange={e=>setMilestoneTitle(e.target.value)} required placeholder="e.g. Finish first draft"/></label><label>Target date<input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} required/></label><button className="secondary-button" disabled={saving}><Plus size={16}/> Add milestone</button></form></section>
      <section className="planner-list-panel"><div className="planner-list-section"><div className="section-heading"><div><h2>Writing blocks</h2><p className="muted">Your upcoming creative time</p></div><Clock3 size={18}/></div>
        {blocks.length?blocks.map(x=><article className={x.completed?"planner-row is-done":"planner-row"} key={x.id}><button className="check-control" onClick={()=>toggleBlock(x)} aria-label="Toggle completion">{x.completed?<CheckCircle2 size={19}/>:<Circle size={19}/>}</button><div className="planner-row-main"><b>{x.title}</b><span>{new Date(x.starts_at).toLocaleString(undefined,{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})} · {x.duration_minutes} min</span></div><button className="row-delete" onClick={()=>deleteRow("writing_blocks",x.id)} aria-label="Delete writing block"><Trash2 size={15}/></button></article>):<p className="planner-empty">No writing blocks yet. Give your next session a spot on the calendar.</p>}</div>
        <div className="planner-list-section"><div className="section-heading"><div><h2>Milestones</h2><p className="muted">The bigger steps along the way</p></div><Flag size={18}/></div>
        {milestones.length?milestones.map(x=><article className={x.done?"planner-row is-done":"planner-row"} key={x.id}><button className="check-control" onClick={()=>toggleMilestone(x)} aria-label="Toggle milestone">{x.done?<CheckCircle2 size={19}/>:<Circle size={19}/>}</button><div className="planner-row-main"><b>{x.title}</b><span>Due {new Date(x.due_date+"T00:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}</span></div><button className="row-delete" onClick={()=>deleteRow("milestones",x.id)} aria-label="Delete milestone"><Trash2 size={15}/></button></article>):<p className="planner-empty">Add milestones to break your project into manageable steps.</p>}</div></section></div>
    </> : <>
      <div className="planner-summary goals-summary"><div className="stat-card"><span>Words logged</span><strong>{totalWords.toLocaleString()}</strong><small>Across recorded sessions</small></div><div className="stat-card"><span>This week</span><strong>{weekWords.toLocaleString()}</strong><small>Words since Monday</small></div><div className="stat-card accent-stat"><span>Writing time</span><strong>{Math.floor(totalMinutes/60)}h {totalMinutes%60}m</strong><small>Total recorded time</small></div></div>
      <div className="planner-columns goals-columns"><form className="hub-form" onSubmit={saveGoal}><h2><Target size={19}/> Daily writing goal</h2><p className="muted">Choose a realistic word target for this project. Change it whenever you need.</p><label>Words per day<input type="number" min="1" max="100000" value={dailyGoal} onChange={e=>setDailyGoal(e.target.value)} required/></label><button className="primary-button">Save daily goal</button><div className="goal-progress"><div><span>Today's logged words</span><b>{todayWords.toLocaleString()} / {Number(dailyGoal||0).toLocaleString()}</b></div><div className="progress-track"><span style={{width:Math.min(100,Number(dailyGoal)>0?todayWords/Number(dailyGoal)*100:0)+"%"}}/></div></div></form>
      <form className="hub-form" onSubmit={logSession}><h2><TrendingUp size={19}/> Log a writing session</h2><p className="muted">Record your work so your progress reflects the effort you put in.</p><label>Words written<input type="number" min="0" value={words} onChange={e=>setWords(e.target.value)} required placeholder="e.g. 650"/></label><label>Minutes spent<input type="number" min="0" value={minutes} onChange={e=>setMinutes(e.target.value)} required/></label><label>Session note<textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="What did you work on?"/></label><button className="primary-button" disabled={saving}><Plus size={16}/> Save session</button></form></div>
      <section className="planner-list-panel session-history"><div className="section-heading"><div><h2>Recent writing sessions</h2><p className="muted">A record of the pages you're building</p></div></div>{sessions.length?sessions.slice(0,12).map(x=><article className="planner-row" key={x.id}><div className="session-date">{new Date(x.session_date+"T00:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"})}</div><div className="planner-row-main"><b>{x.words.toLocaleString()} words · {x.minutes} minutes</b><span>{x.note||"Writing session"}</span></div></article>):<p className="planner-empty">Your first logged session will appear here.</p>}</section>
    </>}
    {message&&<p className="planner-feedback">{message}</p>}
  </div>;
}