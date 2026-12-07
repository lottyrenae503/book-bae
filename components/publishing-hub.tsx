"use client";

import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Clock3, FileText, Gift, Library, Save, Sparkles } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Book = { id: string; title: string; book_type?: string; author_name?: string; premise?: string };
type Preview = { book_id: string; user_id: string; title: string; author_name: string; tagline: string; blurb: string; excerpt: string; published: boolean };
type PublishedWork = { id: string; book_id: string | null; title: string; work_type: string; publication_status: string; pricing_type: string | null; published_at: string | null; pdf_storage_path: string | null; docx_storage_path: string | null; epub_storage_path: string | null };
type Credit = { id: string; reason: string; status: string; issued_at: string };
type RewardCycle = { id: string; started_at: string; expires_at: string; paid_publications_count: number; status: string; reward_earned_at: string | null };

export default function PublishingHub({ section, userId, books, activeBookId, onBookChange }: {
  section: "publishing" | "library";
  userId: string;
  books: Book[];
  activeBookId: string;
  onBookChange: (id: string) => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [title, setTitle] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [tagline, setTagline] = useState("");
  const [blurb, setBlurb] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [works, setWorks] = useState<PublishedWork[]>([]);
  const [credits, setCredits] = useState<Credit[]>([]);
  const [cycles, setCycles] = useState<RewardCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const activeBook = books.find((book) => book.id === activeBookId) ?? null;

  useEffect(() => {
    let live = true;
    async function load() {
      setLoading(true);
      setError("");
      const supabase = getSupabase();
      const [worksResult, creditsResult, cyclesResult] = await Promise.all([
        supabase.from("published_works").select("id,book_id,title,work_type,publication_status,pricing_type,published_at,pdf_storage_path,docx_storage_path,epub_storage_path").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("publishing_credits").select("id,reason,status,issued_at").eq("user_id", userId).order("issued_at", { ascending: false }),
        supabase.from("publishing_reward_cycles").select("id,started_at,expires_at,paid_publications_count,status,reward_earned_at").eq("user_id", userId).order("created_at", { ascending: false }),
      ]);
      if (!live) return;
      if (worksResult.error) setError(worksResult.error.message);
      else setWorks((worksResult.data ?? []) as PublishedWork[]);
      if (creditsResult.error) setError(creditsResult.error.message);
      else setCredits((creditsResult.data ?? []) as Credit[]);
      if (cyclesResult.error) setError(cyclesResult.error.message);
      else setCycles((cyclesResult.data ?? []) as RewardCycle[]);

      if (activeBookId) {
        const { data, error: previewError } = await supabase.from("book_previews").select("book_id,user_id,title,author_name,tagline,blurb,excerpt,published").eq("book_id", activeBookId).maybeSingle();
        if (!live) return;
        if (previewError) setError(previewError.message);
        const row = data as Preview | null;
        setPreview(row);
        setTitle(row?.title ?? activeBook?.title ?? "");
        setAuthorName(row?.author_name ?? activeBook?.author_name ?? "");
        setTagline(row?.tagline ?? "");
        setBlurb(row?.blurb ?? activeBook?.premise ?? "");
        setExcerpt(row?.excerpt ?? "");
      } else {
        setPreview(null); setTitle(""); setAuthorName(""); setTagline(""); setBlurb(""); setExcerpt("");
      }
      setLoading(false);
    }
    load();
    return () => { live = false; };
  }, [userId, activeBookId, section]);

  async function savePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBookId || !title.trim()) return;
    setSaving(true); setMessage(""); setError("");
    const payload = {
      book_id: activeBookId,
      user_id: userId,
      title: title.trim(),
      author_name: authorName.trim(),
      tagline: tagline.trim(),
      blurb: blurb.trim(),
      excerpt: excerpt.trim(),
      published: preview?.published ?? false,
      updated_at: new Date().toISOString(),
    };
    const { data, error: saveError } = await getSupabase().from("book_previews").upsert(payload, { onConflict: "book_id" }).select("book_id,user_id,title,author_name,tagline,blurb,excerpt,published").single();
    setSaving(false);
    if (saveError) { setError(saveError.message); return; }
    setPreview(data as Preview);
    setMessage("Reader preview saved as a private draft.");
  }

  const firstFree = credits.find((credit) => credit.reason === "signup");
  const rewardCredit = credits.find((credit) => credit.reason === "three_paid_publications");
  const activeCycle = cycles.find((cycle) => cycle.status === "active") ?? cycles[0] ?? null;
  const publishedCount = works.filter((work) => work.publication_status === "published").length;

  if (loading) return <div className="empty-state"><div className="empty-icon"><Clock3 size={23}/></div><h3>Opening your publishing desk…</h3></div>;

  if (section === "library") return (
    <div>
      <div className="page-heading"><div><span className="eyebrow">YOUR FINISHED WORK</span><h1>Published Library</h1><p className="muted">A record of the writing you've officially published.</p></div><div className="publish-stat"><strong>{publishedCount}</strong><span>published works</span></div></div>
      {error && <div className="notice-error">{error}</div>}
      {works.length ? <div className="published-grid">{works.map((work) => <article className="published-card" key={work.id}><div className="published-cover"><BookOpen size={27}/></div><div className="published-info"><span className="eyebrow">{work.work_type.replace("_", " ")} · {work.publication_status.replace("_", " ")}</span><h2>{work.title}</h2><p>{work.published_at ? new Date(work.published_at).toLocaleDateString() : "Publication date not recorded"}</p><div className="file-chips">{work.pdf_storage_path && <span><FileText size={12}/> PDF ready</span>}{work.docx_storage_path && <span><FileText size={12}/> DOCX ready</span>}{work.epub_storage_path && <span><FileText size={12}/> EPUB ready</span>}{!work.pdf_storage_path && !work.docx_storage_path && !work.epub_storage_path && <span>Export files not generated yet</span>}</div></div></article>)}</div> : <div className="empty-state"><div className="empty-icon"><Library size={24}/></div><h3>Your published shelf is waiting</h3><p>When a work is officially published, it will appear here with its publication record and available formats.</p></div>}
    </div>
  );

  return (
    <div>
      <div className="page-heading publish-heading"><div><span className="eyebrow">FROM MANUSCRIPT TO MILESTONE</span><h1>Publishing Hub</h1><p className="muted">Prepare a reader preview and keep an eye on your publishing rewards.</p></div><label className="hub-book-picker">CURRENT PROJECT<select value={activeBookId} onChange={(e) => onBookChange(e.target.value)}><option value="">Choose a project</option>{books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}</select></label></div>
      {error && <div className="notice-error">{error}</div>}
      <div className="reward-banner"><div className="reward-icon"><Gift size={23}/></div><div><span className="eyebrow">BOOKBAE PUBLISHING REWARDS</span><h2>Your first publication is free.</h2><p>After your first free publication, publish works 2, 3 and 4 within a three-month cycle to earn publication 5 free. The reward applies to eligible written works, not only books.</p></div></div>
      <div className="reward-cards">
        <div className="stat-card"><span>First publication</span><strong>{firstFree?.status === "redeemed" ? "Used" : firstFree?.status === "available" ? "Available" : "To be confirmed"}</strong><small>Signup credit status</small></div>
        <div className="stat-card"><span>Current reward cycle</span><strong>{activeCycle ? `${activeCycle.paid_publications_count} / 3` : "Not started"}</strong><small>{activeCycle ? `Ends ${new Date(activeCycle.expires_at).toLocaleDateString()}` : "Begins with eligible paid publications"}</small></div>
        <div className="stat-card accent-stat"><span>Fifth publication reward</span><strong>{rewardCredit?.status === "available" ? "Earned" : rewardCredit?.status === "redeemed" ? "Redeemed" : "In progress"}</strong><small>Reward credit status</small></div>
      </div>
      <div className="publish-columns">
        <form className="hub-form publish-form" onSubmit={savePreview}>
          <div className="publish-form-title"><div className="template-icon"><Sparkles size={21}/></div><div><h2>Reader preview</h2><p className="muted">Shape the first impression of your work.</p></div></div>
          {!activeBook ? <div className="planner-empty">Choose a project above to prepare its reader preview.</div> : <>
            <label>Display title<input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Your work's title"/></label>
            <label>Author name<input value={authorName} onChange={(e) => setAuthorName(e.target.value)} placeholder="Name shown to readers"/></label>
            <label>Tagline<input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="A short line that draws readers in"/></label>
            <label>Book description<textarea value={blurb} onChange={(e) => setBlurb(e.target.value)} placeholder="What should readers know about this work?"/></label>
            <label>Sample excerpt<textarea value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Add a short sample for readers to preview"/></label>
            <button className="primary-button full" disabled={saving}><Save size={15}/>{saving ? "Saving…" : preview ? "Update private preview" : "Save private preview"}</button>
            {message && <p className="hub-success"><CheckCircle2 size={14}/> {message}</p>}
            <p className="publish-private-note">This saves a private draft only. It does not publish publicly, charge anyone, or mark the work as paid.</p>
          </>}
        </form>
        <div className="publish-side">
          <div className="entry-list">
            <span className="eyebrow">PUBLICATION CHECKLIST</span>
            <h2>Before you publish</h2>
            <div className="checklist-line"><CheckCircle2 size={16}/> Review and proofread the complete manuscript</div>
            <div className="checklist-line"><CheckCircle2 size={16}/> Confirm title, author name and description</div>
            <div className="checklist-line"><CheckCircle2 size={16}/> Prepare your cover and final interior layout</div>
            <div className="checklist-line"><CheckCircle2 size={16}/> Review export formats and reader experience</div>
            <div className="checklist-line"><CheckCircle2 size={16}/> Check the publication terms and reward eligibility</div>
          </div>
          <div className="entry-list">
            <span className="eyebrow">YOUR PUBLISHING RECORD</span>
            <h2>{works.length} publication {works.length === 1 ? "record" : "records"}</h2>
            <p className="muted">Your official publication history and reward credits are shown here from your account records.</p>
            <div className="checklist-line"><CheckCircle2 size={16}/> {publishedCount} officially published</div>
            <div className="checklist-line"><Clock3 size={16}/> {works.filter((work) => work.publication_status !== "published").length} in progress</div>
            {rewardCredit?.status === "available" && <div className="earned-reward"><Gift size={15}/> Fifth publication reward available</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
