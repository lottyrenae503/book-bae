"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, FileText, ImagePlus, Images, Download, Trash2, Palette, Sparkles, Upload, X, Loader2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type BookOption = { id: string; title: string };
type Asset = {
  id: string; book_id: string | null; storage_path: string; file_name: string;
  mime_type: string; file_size: number; asset_type: "image" | "document" | "visual";
  created_at: string;
};

type Props = { userId: string; books: BookOption[]; activeBookId: string; onBookChange: (id: string) => void };

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ACCEPTED = "image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/rtf";

function safeName(name: string) {
  return name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-100) || "upload";
}

export default function MediaVisualsHub({ userId, books, activeBookId, onBookChange }: Props) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const projectId = activeBookId;
  const [tab, setTab] = useState<"library" | "visuals">("library");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [title, setTitle] = useState("A Story Worth Telling");
  const [subtitle, setSubtitle] = useState("A book cover concept");
  const [author, setAuthor] = useState("Author Name");
  const [color, setColor] = useState("#4b267d");
  const [style, setStyle] = useState<"classic" | "modern" | "minimal">("classic");
  const [aiPrompt, setAiPrompt] = useState("");
  const [visualKind, setVisualKind] = useState("Character portrait");
  const [visualStyle, setVisualStyle] = useState("Cinematic storybook illustration");
  const [visualMood, setVisualMood] = useState("Atmospheric and expressive");
  const [continuityNotes, setContinuityNotes] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => { void loadAssets(); }, [userId]);

  async function loadAssets() {
    const { data, error: loadError } = await getSupabase().from("media_assets")
      .select("*").eq("user_id", userId).order("created_at", { ascending: false });
    if (loadError) { setError(loadError.message); return; }
    const rows = (data ?? []) as Asset[];
    setAssets(rows);
    const urls = await Promise.all(rows.map(async (row) => {
      const { data: signed } = await getSupabase().storage.from("writer-media").createSignedUrl(row.storage_path, 3600);
      return [row.id, signed?.signedUrl ?? ""] as const;
    }));
    setPreviewUrls(Object.fromEntries(urls.filter(([, url]) => !!url)));
  }

  async function uploadFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setBusy(true); setError(""); setMessage("");
    for (const file of Array.from(fileList)) {
      if (file.size > MAX_FILE_SIZE) { setError(`${file.name} is larger than the 20 MB limit.`); continue; }
      if (!ACCEPTED.split(",").includes(file.type) && !/\.(txt|md|rtf)$/i.test(file.name)) {
        setError(`${file.name} is not a supported image or document type.`); continue;
      }
      const isImage = file.type.startsWith("image/");
      const path = `${userId}/${crypto.randomUUID()}-${safeName(file.name)}`;
      const { error: uploadError } = await getSupabase().storage.from("writer-media").upload(path, file, {
        contentType: file.type || "application/octet-stream", upsert: false,
      });
      if (uploadError) { setError(uploadError.message); continue; }
      const { data, error: insertError } = await getSupabase().from("media_assets").insert({
        user_id: userId, book_id: projectId || null, storage_path: path,
        file_name: file.name, mime_type: file.type || "application/octet-stream",
        file_size: file.size, asset_type: isImage ? "image" : "document",
      }).select().single();
      if (insertError) {
        await getSupabase().storage.from("writer-media").remove([path]);
        setError(insertError.message); continue;
      }
      setAssets((old) => [data as Asset, ...old]);
      const { data: signed } = await getSupabase().storage.from("writer-media").createSignedUrl(path, 3600);
      if (signed?.signedUrl) setPreviewUrls((old) => ({ ...old, [data.id]: signed.signedUrl }));
    }
    setBusy(false); setMessage("Your files are saved in your private Media Library.");
  }

  async function deleteAsset(asset: Asset) {
    if (!window.confirm(`Delete “${asset.file_name}” from your Media Library?`)) return;
    const { error: storageError } = await getSupabase().storage.from("writer-media").remove([asset.storage_path]);
    if (storageError) { setError(storageError.message); return; }
    const { error: rowError } = await getSupabase().from("media_assets").delete().eq("id", asset.id).eq("user_id", userId);
    if (rowError) { setError(rowError.message); return; }
    setAssets((old) => old.filter((item) => item.id !== asset.id));
    setPreviewUrls((old) => { const next = { ...old }; delete next[asset.id]; return next; });
    setMessage("File deleted.");
  }


  async function generateAiVisual() {
    const promptText = aiPrompt.trim();
    if (promptText.length < 8) { setError("Add a little more detail before generating your visual."); return; }
    setAiBusy(true); setError(""); setMessage("");
    try {
      const { data: sessionData, error: sessionError } = await getSupabase().auth.getSession();
      const token = sessionData.session?.access_token;
      if (sessionError || !token) throw new Error("Please sign in again before generating an image.");
      const response = await fetch("/api/visuals/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          prompt: [visualKind + " for an original book project.", promptText + ".", "Art direction: " + visualStyle + ".", "Mood and lighting: " + visualMood + ".", continuityNotes.trim() ? "Continuity notes to keep this visual consistent with the book: " + continuityNotes.trim() + "." : "", "Create a polished, original illustration with no lettering, watermark, or signature."].filter(Boolean).join(" "),
          bookId: projectId || null,
          title: visualKind,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Image generation failed. Please try again.");
      const asset = result.asset as Asset;
      setAssets((old) => [asset, ...old]);
      const { data: signed, error: signedError } = await getSupabase().storage.from("writer-media").createSignedUrl(asset.storage_path, 3600);
      if (signedError) throw new Error("The visual was saved, but its preview could not be opened. Refresh your Media Library.");
      if (signed?.signedUrl) setPreviewUrls((old) => ({ ...old, [asset.id]: signed.signedUrl }));
      setMessage(result.message || "Your AI-generated visual is saved in your Media Library.");
      setTab("library");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Image generation failed. Please try again.");
    } finally {
      setAiBusy(false);
    }
  }

  const svg = useMemo(() => {
    const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char] ?? char);
    const titleSize = title.length > 28 ? 44 : 56;
    const font = style === "classic" ? "Georgia, serif" : "Arial, sans-serif";
    const pattern = style === "minimal"
      ? `<rect x="72" y="72" width="456" height="756" rx="2" fill="none" stroke="#ffffff" stroke-opacity=".45" stroke-width="2"/>`
      : style === "modern"
        ? `<path d="M0 640 L600 390 L600 900 L0 900Z" fill="#ffffff" fill-opacity=".09"/><circle cx="500" cy="170" r="115" fill="#ffffff" fill-opacity=".08"/>`
        : `<circle cx="300" cy="390" r="180" fill="none" stroke="#ffffff" stroke-opacity=".16" stroke-width="2"/><circle cx="300" cy="390" r="160" fill="none" stroke="#ffffff" stroke-opacity=".1"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#171321"/></linearGradient></defs><rect width="600" height="900" fill="url(#g)"/>${pattern}<text x="300" y="300" fill="#ffffff" text-anchor="middle" font-family="${font}" font-size="${titleSize}" font-weight="bold">${safe(title.slice(0, 32))}</text><path d="M180 355 H420" stroke="#ffffff" stroke-opacity=".7"/><text x="300" y="410" fill="#ffffff" fill-opacity=".86" text-anchor="middle" font-family="${font}" font-size="23">${safe(subtitle.slice(0, 54))}</text><text x="300" y="790" fill="#ffffff" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" letter-spacing="4">${safe(author.slice(0, 36).toUpperCase())}</text></svg>`;
  }, [title, subtitle, author, color, style]);

  async function saveVisual() {
    setBusy(true); setError(""); setMessage("");
    const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const blob = await new Promise<Blob>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 1200; canvas.height = 1800;
        const context = canvas.getContext("2d");
        if (!context) { URL.revokeObjectURL(svgUrl); reject(new Error("Your browser could not prepare this visual.")); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((result) => {
          URL.revokeObjectURL(svgUrl);
          if (result) resolve(result); else reject(new Error("Could not export this cover as an image."));
        }, "image/png");
      };
      image.onerror = () => { URL.revokeObjectURL(svgUrl); reject(new Error("Could not render this cover design.")); };
      image.src = svgUrl;
    }).catch((reason) => { setBusy(false); setError(reason instanceof Error ? reason.message : "Visual export failed."); return null; });
    if (!blob) return;
    const fileName = `${safeName(title)}-cover.png`;
    const path = `${userId}/${crypto.randomUUID()}-${fileName}`;
    const { error: uploadError } = await getSupabase().storage.from("writer-media").upload(path, blob, { contentType: "image/png" });
    if (uploadError) { setBusy(false); setError(uploadError.message); return; }
    const { data, error: insertError } = await getSupabase().from("media_assets").insert({
      user_id: userId, book_id: projectId || null, storage_path: path, file_name: fileName,
      mime_type: "image/png", file_size: blob.size, asset_type: "visual",
    }).select().single();
    if (insertError) {
      await getSupabase().storage.from("writer-media").remove([path]);
      setBusy(false); setError(insertError.message); return;
    }
    setAssets((old) => [data as Asset, ...old]);
    const { data: signed } = await getSupabase().storage.from("writer-media").createSignedUrl(path, 3600);
    if (signed?.signedUrl) setPreviewUrls((old) => ({ ...old, [data.id]: signed.signedUrl }));
    setBusy(false); setMessage("Your cover design is saved to the Media Library.");
    setTab("library");
  }

  function downloadPreview() {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${safeName(title)}-cover.svg`;
    anchor.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="author-hub media-hub">
      <div className="page-heading">
        <div><span className="eyebrow">YOUR CREATIVE ASSETS</span><h1>Media & Visual Studio</h1><p className="muted">Keep your source material, artwork and book visuals together.</p></div>
        <label className="hub-book-picker">Attach to project
          <select value={projectId} onChange={(event) => onBookChange(event.target.value)}>
            <option value="">General library</option>{books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}
          </select>
        </label>
      </div>
      <div className="media-tabs">
        <button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}><Images size={16}/> Media Library</button>
        <button className={tab === "visuals" ? "active" : ""} onClick={() => setTab("visuals")}><Palette size={16}/> Visual Studio</button>
      </div>
      {error && <p className="error hub-feedback">{error}</p>}
      {message && <p className="hub-success">{message}</p>}
      {tab === "library" ? (
        <>
          <div className="media-upload-panel">
            <div className="media-upload-icon"><Upload size={23}/></div>
            <div><h2>Bring your creative material</h2><p>Upload artwork, reference photos, PDFs, Word documents and text files. Files stay private to your account.</p><small>Images and documents up to 20 MB each.</small></div>
            <label className="primary-button upload-button">{busy ? <><Loader2 size={16} className="spin"/> Uploading…</> : <><ImagePlus size={16}/> Upload files</>}<input type="file" accept={ACCEPTED} multiple disabled={busy} onChange={(event) => { void uploadFiles(event.target.files); event.currentTarget.value = ""; }}/></label>
          </div>
          <div className="media-library-heading"><div><h2>Your library</h2><p className="muted">{assets.length} saved {assets.length === 1 ? "item" : "items"}</p></div></div>
          {assets.length ? <div className="media-grid">{assets.map((asset) => <article className="media-card" key={asset.id}>
            <div className="media-thumb">{asset.asset_type !== "document" && previewUrls[asset.id] ? <img src={previewUrls[asset.id]} alt={asset.file_name}/> : asset.asset_type === "document" ? <FileText size={34}/> : <ImagePlus size={34}/>}</div>
            <div className="media-card-info"><b title={asset.file_name}>{asset.file_name}</b><span>{asset.asset_type} · {(asset.file_size / 1024).toFixed(0)} KB</span><small>{books.find((book) => book.id === asset.book_id)?.title ?? "General library"}</small></div>
            <div className="media-card-actions">{previewUrls[asset.id] && <a href={previewUrls[asset.id]} target="_blank" rel="noreferrer" aria-label="Open file"><Download size={15}/></a>}<button onClick={() => void deleteAsset(asset)} aria-label="Delete file"><Trash2 size={15}/></button></div>
          </article>)}</div> : <div className="empty-state compact"><Images size={27}/><h3>Your media library is ready</h3><p>Upload images and writing files, or create a cover concept in Visual Studio.</p></div>}
        </>
      ) : (
        <div className="visual-studio-layout">
          <section className="visual-controls">
            <div className="ai-visual-generator">
              <span className="eyebrow">AI IMAGE GENERATOR</span>
              <h2>Create original artwork</h2>
              <p className="muted">Create character portraits, places, scenes and cover artwork. Each result is saved to this book's private Media Library.</p>
              <label>What are you creating?
                <select value={visualKind} onChange={(event) => setVisualKind(event.target.value)}>
                  <option>Character portrait</option>
                  <option>Character full-body design</option>
                  <option>Setting illustration</option>
                  <option>Location concept</option>
                  <option>Scene illustration</option>
                  <option>Interior book illustration</option>
                  <option>Book cover artwork</option>
                  <option>Promotional graphic</option>
                </select>
                <small className="muted">Choose the artwork type to guide the composition.</small>
              </label>
              <label>Describe your visual
                <textarea value={aiPrompt} onChange={(event) => setAiPrompt(event.target.value)} maxLength={1000} placeholder="Describe the character, place or moment. Include important details such as clothing, setting, objects and what should be visible..." />
                <small className="muted">{aiPrompt.length}/1000 characters. Specific details help guide the result.</small>
              </label>
              <div className="visual-prompt-options">
                <label>Illustration style
                  <select value={visualStyle} onChange={(event) => setVisualStyle(event.target.value)}>
                    <option>Cinematic storybook illustration</option>
                    <option>Painterly digital concept art</option>
                    <option>Detailed editorial illustration</option>
                    <option>Soft watercolor</option>
                    <option>Graphic novel ink and color</option>
                    <option>Photorealistic cinematic still</option>
                    <option>Whimsical children's book art</option>
                    <option>Minimalist modern illustration</option>
                  </select>
                </label>
                <label>Mood and lighting
                  <select value={visualMood} onChange={(event) => setVisualMood(event.target.value)}>
                    <option>Atmospheric and expressive</option>
                    <option>Warm and hopeful</option>
                    <option>Mysterious and dramatic</option>
                    <option>Dreamlike and magical</option>
                    <option>Bright and playful</option>
                    <option>Quiet and contemplative</option>
                    <option>Bold and energetic</option>
                  </select>
                </label>
              </div>
              <label>Keep details consistent (optional)
                <textarea value={continuityNotes} onChange={(event) => setContinuityNotes(event.target.value)} maxLength={350} placeholder="Example: The character has short dark curls, a green coat and a small silver compass. Keep these details the same in future illustrations." />
                <small className="muted">Reuse these notes for future images. This is a prompt guide, not automatic image memory.</small>
              </label>
              <div className="ai-generator-footer">
                <small>Daily generation limit: 10 images per account.</small>
                <button className="primary-button" onClick={() => void generateAiVisual()} disabled={aiBusy || aiPrompt.trim().length < 8}>
                  {aiBusy ? <><Loader2 size={15} className="spin"/> Creating…</> : <><Sparkles size={15}/> Generate image</>}
                </button>
              </div>
              <p className="muted ai-provider-note">Image generation requires Cloudflare Workers AI settings on the server. The provider's free daily allowance is limited.</p>
            </div>
            <span className="eyebrow">COVER CONCEPT DESIGNER</span><h2>Build a visual starting point</h2><p className="muted">Create a simple, editable cover concept with your title, subtitle and author name.</p>
            <label>Cover title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={32}/></label>
            <label>Subtitle<input value={subtitle} onChange={(event) => setSubtitle(event.target.value)} maxLength={54}/></label>
            <label>Author name<input value={author} onChange={(event) => setAuthor(event.target.value)} maxLength={36}/></label>
            <label>Design style<select value={style} onChange={(event) => setStyle(event.target.value as typeof style)}><option value="classic">Classic editorial</option><option value="modern">Modern geometric</option><option value="minimal">Minimal frame</option></select></label>
            <label>Background color<input className="color-input" type="color" value={color} onChange={(event) => setColor(event.target.value)}/></label>
            <div className="visual-actions"><button className="secondary-button" onClick={downloadPreview}><Download size={15}/> Download SVG</button><button className="primary-button" onClick={() => void saveVisual()} disabled={busy}>{busy ? "Saving…" : <><Sparkles size={15}/> Save to library</>}</button></div>
            <small className="muted">This built-in designer creates a simple text-based cover layout. Use the AI generator above for original cover artwork.</small>
          </section>
          <section className="visual-preview-area"><div className="visual-preview-label"><BookOpen size={15}/> LIVE COVER PREVIEW</div><div className="cover-preview" dangerouslySetInnerHTML={{ __html: svg }}/></section>
        </div>
      )}
    </div>
  );
}
