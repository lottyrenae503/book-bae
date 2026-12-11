"use client";

import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Clock3, FileText, Gift, Library, Save, Sparkles, Download, FileDown, LoaderCircle } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { makeManuscriptFile, type ManuscriptChapter } from "@/lib/manuscript-export";

type Book = { id: string; title: string; book_type?: string; author_name?: string; premise?: string };
type Preview = { book_id: string; user_id: string; title: string; author_name: string; tagline: string; blurb: string; excerpt: string; published: boolean };
type PublishedWork = { id: string; book_id: string | null; title: string; work_type: string; publication_status: string; pricing_type: string | null; published_at: string | null; pdf_storage_path: string | null; docx_storage_path: string | null; epub_storage_path: string | null };
type Credit = { id: string; reason: string; status: string; issued_at: string };
type RewardCycle = { id: string; started_at: string; expires_at: string; paid_publications_count: number; status: string; reward_earned_at: string | null };
type ExportRow = { id: string; book_id: string; title: string; file_format: "pdf" | "docx" | "epub"; storage_path: string; file_size_bytes: number; created_at: string };

export default function PublishingHub({ section, userId, books, activeBookId, onBookChange }: {
  section: "publishing" | "library"; userId: string; books: Book[]; activeBookId: string; onBookChange: (id: string) => void;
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
  const [exports, setExports] = useState<ExportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "docx" | "epub" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const activeBook = books.find((book) => book.id === activeBookId) ?? null;

  async function loadExportHistory() {
    const { data, error: exportError } = await getSupabase().from("manuscript_exports")
      .select("id,book_id,title,file_format,storage_path,file_size_bytes,created_at")
      .eq("user_id", userId).order("created_at", { ascending: false }).limit(30);
    if (exportError) setError(exportError.message);
    else setExports((data ?? []) as ExportRow[]);
  }

  useEffect(() => {
    let live = true;
    async function load() {
      setLoading(true); setError("");
      const supabase = getSupabase();
      const [worksResult, creditsResult, cyclesResult, exportsResult] = await Promise.all([
        supabase.from("published_works").select("id,book_id,title,work_type,publication_status,pricing_type,published_at,pdf_storage_path,docx_storage_path,epub_storage_path").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("publishing_credits").select("id,reason,status,issued_at").eq("user_id", userId).order("issued_at", { ascending: false }),
        supabase.from("publishing_reward_cycles").select("id,started_at,expires_at,paid_publications_count,status,reward_earned_at").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("manuscript_exports").select("id,book_id,title,file_format,storage_path,file_size_bytes,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(30),
      ]);
      if (!live) return;
      if (worksResult.error) setError(worksResult.error.message); else setWorks((worksResult.data ?? []) as PublishedWork[]);
      if (creditsResult.error) setError(creditsResult.error.message); else setCredits((creditsResult.data ?? []) as Credit[]);
      if (cyclesResult.error) setError(cyclesResult.error.message); else setCycles((cyclesResult.data ?? []) as RewardCycle[]);
      if (exportsResult.error) setError(exportsResult.error.message); else setExports((exportsResult.data ?? []) as ExportRow[]);
      if (activeBookId) {
        const { data, error: previewError } = await supabase.from("book_previews").select("book_id,user_id,title,author_name,tagline,blurb,excerpt,published").eq("book_id", activeBookId).maybeSingle();
        if (!live) return;
        if (previewError) setError(previewError.message);
        const row = data as Preview | null;
        setPreview(row); setTitle(row?.title ?? activeBook?.title ?? "");
        setAuthorName(row?.author_name ?? activeBook?.author_name ?? "");
        setTagline(row?.tagline ?? ""); setBlurb(row?.blurb ?? activeBook?.premise ?? ""); setExcerpt(row?.excerpt ?? "");
      } else { setPreview(null); setTitle(""); setAuthorName(""); setTagline(""); setBlurb(""); setExcerpt(""); }
      setLoading(false);
    }
    load();
    return () => { live = false; };
  }, [userId, activeBookId, section]);

  async function savePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBookId || !title.trim()) return;
    setSaving(true); setMessage(""); setError("");
    const payload = { book_id: activeBookId, user_id: userId, title: title.trim(), author_name: authorName.trim(), tagline: tagline.trim(), blurb: blurb.trim(), excerpt: excerpt.trim(), published: preview?.published ?? false, updated_at: new Date().toISOString() };
    const { data, error: saveError } = await getSupabase().from("book_previews").upsert(payload, { onConflict: "book_id" }).select("book_id,user_id,title,author_name,tagline,blurb,excerpt,published").single();
    setSaving(false);
    if (saveError) { setError(saveError.message); return; }
    setPreview(data as Preview); setMessage("Reader preview saved as a private draft.");
  }

  async function exportManuscript(format: "pdf" | "docx" | "epub") {
    if (!activeBookId || !activeBook) return;
    setExporting(format); setError(""); setMessage("");
    try {
      const supabase = getSupabase();
      const { data: rows, error: chapterError } = await supabase.from("chapters").select("id,title,content,position").eq("book_id", activeBookId).order("position", { ascending: true });
      if (chapterError) throw chapterError;
      const chapters = (rows ?? []) as ManuscriptChapter[];
      if (!chapters.length || !chapters.some((chapter) => chapter.content?.trim())) throw new Error("This project does not have any written chapters to export yet.");
      const file = await makeManuscriptFile(format, { title: title.trim() || activeBook.title, author: authorName.trim() || activeBook.author_name || "Author", chapters });
      const path = userId + "/" + activeBookId + "/" + crypto.randomUUID() + "/" + file.fileName;
      const { error: uploadError } = await supabase.storage.from("manuscript-exports").upload(path, file.blob, { contentType: file.mime, upsert: false });
      if (uploadError) throw uploadError;
      const { error: recordError } = await supabase.from("manuscript_exports").insert({
        user_id: userId, book_id: activeBookId, title: title.trim() || activeBook.title,
        file_format: format, storage_path: path, file_size_bytes: file.blob.size,
      });
      if (recordError) { await supabase.storage.from("manuscript-exports").remove([path]); throw recordError; }
      const { data: signed, error: signedError } = await supabase.storage.from("manuscript-exports").createSignedUrl(path, 600);
      if (signedError) throw signedError;
      const anchor = document.createElement("a"); anchor.href = signed.signedUrl; anchor.download = file.fileName; anchor.rel = "noopener";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setMessage(format.toUpperCase() + " exported and saved to your private export history. Your draft and publishing credits were not changed.");
      await loadExportHistory();
    } catch (e) { setError(e instanceof Error ? e.message : "The manuscript could not be exported. Please try again."); }
    finally { setExporting(null); }
  }

  async function downloadExport(row: ExportRow) {
    const { data, error: signedError } = await getSupabase().storage.from("manuscript-exports").createSignedUrl(row.storage_path, 600);
    if (signedError) { setError(signedError.message); return; }
    const anchor = document.createElement("a"); anchor.href = data.signedUrl; anchor.download = row.title + "." + row.file_format; anchor.rel = "noopener";
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
  }

  const firstFree = credits.find((credit) => credit.reason === "signup");
  const rewardCredit = credits.find((credit) => credit.reason === "three_paid_publications");
  const activeCycle = cycles.find((cycle) => cycle.status === "active") ?? cycles[0] ?? null;
  const publishedCount = works.filter((work) => work.publication_status === "published").length;
  const formatIcon = (format: string) => format === "pdf" ? <FileText size={15}/> : <FileDown size={15}/>;

  if (loading) return <div className="empty-state"><div className="empty-icon"><Clock3 size={23}/></div><h3>Opening your publishing desk…</h3></div>;

  if (section === "library") return <div>
    <div className="page-heading"><div><span className="eyebrow">YOUR FINISHED WORK</span><h1>Published Library</h1><p className="muted">A record of the writing you've officially published.</p></div><div className="publish-stat"><strong>{publishedCount}</strong><span>published works</span></div></div>
    {error && <div className="notice-error">{error}</div>}
    {works.length ? <div className="published-grid">{works.map((work) => <article className="published-card" key={work.id}><div className="published-cover"><BookOpen size={27}/></div><div className="published-info"><span className="eyebrow">{work.work_type.replace("_", " ")} · {work.publication_status.replace("_", " ")}</span><h2>{work.title}</h2><p>{work.published_at ? new Date(work.published_at).toLocaleDateString() : "Publication date not recorded"}</p><div className="file-chips">{work.pdf_storage_path && <span><FileText size={12}/> PDF ready</span>}{work.docx_storage_path && <span><FileText size={12}/> DOCX ready</span>}{work.epub_storage_path && <span><FileText size={12}/> EPUB ready</span>}</div></div></article>)}</div> : <div className="empty-state"><div className="empty-icon"><Library size={24}/></div><h3>Your published shelf is waiting</h3><p>When a work is officially published, it will appear here with its publication record and available formats.</p></div>}
    <ExportHistory exports={exports} onDownload={downloadExport} formatIcon={formatIcon}/>
  </div>;

  return <div>
    <div className="page-heading publish-heading"><div><span className="eyebrow">FROM MANUSCRIPT TO MILESTONE</span><h1>Publishing Hub</h1><p className="muted">Prepare a reader preview and export a clean manuscript.</p></div><label className="hub-book-picker">CURRENT PROJECT<select value={activeBookId} onChange={(e) => onBookChange(e.target.value)}><option value="">Choose a project</option>{books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}</select></label></div>
    {error && <div className="notice-error">{error}</div>}{message && <p className="hub-success" role="status">{message}</p>}
    <div className="reward-banner"><div className="reward-icon"><Gift size={23}/></div><div><span className="eyebrow">BOOKBAE PUBLISHING REWARDS</span><h2>Your first publication is free.</h2><p>After your first free publication, publish works 2, 3 and 4 within a three-month cycle to earn publication 5 free. The reward applies to eligible written works, not only books.</p></div></div>
    <div className="reward-cards">
      <div className="stat-card"><span>First publication</span><strong>{firstFree?.status === "redeemed" ? "Used" : firstFree?.status === "available" ? "Available" : "To be confirmed"}</strong><small>Signup credit status</small></div>
      <div className="stat-card"><span>Current reward cycle</span><strong>{activeCycle ? `${activeCycle.paid_publications_count} / 3` : "Not started"}</strong><small>{activeCycle ? `Ends ${new Date(activeCycle.expires_at).toLocaleDateString()}` : "Begins with eligible paid publications"}</small></div>
      <div className="stat-card accent-stat"><span>Fifth publication reward</span><strong>{rewardCredit?.status === "available" ? "Earned" : rewardCredit?.status === "redeemed" ? "Redeemed" : "In progress"}</strong><small>Reward credit status</small></div>
    </div>
    <section className="export-studio"><div className="export-studio-heading"><div className="template-icon"><FileDown size={22}/></div><div><span className="eyebrow">MANUSCRIPT EXPORT</span><h2>Take your manuscript with you.</h2><p>Export your saved chapters into professional files. Exports stay private and do not count as publications.</p></div></div>
      {!activeBook ? <div className="planner-empty">Choose a project above to prepare its manuscript.</div> : <div className="export-format-grid">
        <ExportFormat title="PDF" description="Print-ready pages for reading and sharing." icon={<FileText size={21}/>} busy={exporting === "pdf"} disabled={!!exporting} onClick={() => exportManuscript("pdf")}/>
        <ExportFormat title="Word DOCX" description="Editable manuscript for Microsoft Word." icon={<FileDown size={21}/>} busy={exporting === "docx"} disabled={!!exporting} onClick={() => exportManuscript("docx")}/>
        <ExportFormat title="EPUB" description="Reflowable ebook for compatible readers." icon={<BookOpen size={21}/>} busy={exporting === "epub"} disabled={!!exporting} onClick={() => exportManuscript("epub")}/>
      </div>}
      <div className="export-privacy-note"><CheckCircle2 size={15}/> Exports use the latest chapters saved in your Writing Desk. No publishing credit is used and nothing is made public.</div>
    </section>
    <div className="publish-columns">
      <form className="hub-form publish-form" onSubmit={savePreview}><div className="publish-form-title"><div className="template-icon"><Sparkles size={21}/></div><div><h2>Reader preview</h2><p className="muted">Shape the first impression of your work.</p></div></div>
        {!activeBook ? <div className="planner-empty">Choose a project above to prepare its reader preview.</div> : <>
          <label>Display title<input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Your work's title"/></label>
          <label>Author name<input value={authorName} onChange={(e) => setAuthorName(e.target.value)} placeholder="Name shown to readers"/></label>
          <label>Tagline<input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="A short line that draws readers in"/></label>
          <label>Book description<textarea value={blurb} onChange={(e) => setBlurb(e.target.value)} placeholder="What should readers know about this work?"/></label>
          <label>Sample excerpt<textarea value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Add a short sample for readers to preview"/></label>
          <button className="primary-button full" disabled={saving}><Save size={15}/>{saving ? "Saving…" : preview ? "Update private preview" : "Save private preview"}</button>
          <p className="publish-private-note">This saves a private draft only. It does not publish publicly, charge anyone, or mark the work as paid.</p>
        </>}
      </form>
      <div className="publish-side"><div className="entry-list"><span className="eyebrow">PUBLICATION CHECKLIST</span><h2>Before you publish</h2>
        <div className="checklist-line"><CheckCircle2 size={16}/> Review and proofread the complete manuscript</div><div className="checklist-line"><CheckCircle2 size={16}/> Confirm title, author name and description</div><div className="checklist-line"><CheckCircle2 size={16}/> Prepare your cover and final interior layout</div><div className="checklist-line"><CheckCircle2 size={16}/> Review export formats and reader experience</div><div className="checklist-line"><CheckCircle2 size={16}/> Check the publication terms and reward eligibility</div>
      </div><div className="entry-list"><span className="eyebrow">YOUR PUBLISHING RECORD</span><h2>{works.length} publication {works.length === 1 ? "record" : "records"}</h2><p className="muted">Your official publication history and reward credits are shown here from your account records.</p>
        <div className="checklist-line"><CheckCircle2 size={16}/> {publishedCount} officially published</div><div className="checklist-line"><Clock3 size={16}/> {works.filter((work) => work.publication_status !== "published").length} in progress</div>{rewardCredit?.status === "available" && <div className="earned-reward"><Gift size={15}/> Fifth publication reward available</div>}
      </div></div>
    </div>
    <ExportHistory exports={exports.slice(0,6)} onDownload={downloadExport} formatIcon={formatIcon}/>
  </div>;
}

function ExportFormat({title,description,icon,busy,disabled,onClick}:{title:string;description:string;icon:React.ReactNode;busy:boolean;disabled:boolean;onClick:()=>void}) {
  return <article className="export-format-card"><div className="export-format-icon">{icon}</div><b>{title}</b><p>{description}</p><button className="secondary-button" disabled={disabled} onClick={onClick}>{busy ? <LoaderCircle className="spin" size={14}/> : <Download size={14}/>} {busy ? "Preparing…" : "Export " + title}</button></article>;
}
function ExportHistory({exports,onDownload,formatIcon}:{exports:ExportRow[];onDownload:(row:ExportRow)=>void;formatIcon:(format:string)=>React.ReactNode}) {
  return <div className="export-history-panel"><div className="section-heading"><div><h2>Manuscript export history</h2><p className="muted">Private copies saved from your Writing Desk.</p></div></div>{exports.length ? <div className="export-history-list">{exports.map((row) => <div className="export-history-row" key={row.id}><div className="export-history-icon">{formatIcon(row.file_format)}</div><div className="export-history-info"><b>{row.title}</b><span>{row.file_format.toUpperCase()} · {(row.file_size_bytes / 1024).toFixed(0)} KB · {new Date(row.created_at).toLocaleString()}</span></div><button className="secondary-button" onClick={() => onDownload(row)}><Download size={14}/> Download</button></div>)}</div> : <p className="muted">Your exported files will appear here.</p>}</div>;
}
