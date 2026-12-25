"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen, Feather, LayoutDashboard, Library, Lightbulb, PenLine, Search,
  Settings, Sparkles, Target, CalendarDays, FileText, Music2, Users, Plus,
  ChevronRight, Clock3, LogOut, Menu, X, Save, BookMarked, WandSparkles,
  FolderOpen, CircleHelp, CheckCircle2, ImagePlus, Mic, MicOff
} from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import KnowledgeHubs from "@/components/knowledge-hubs";
import PlannerGoals from "@/components/planner-goals";
import PublishingHub from "@/components/publishing-hub";
import MediaVisualsHub from "@/components/media-visuals-hub";

type SpeechRecognitionLike = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
};
type Book = {
  id: string; title: string; genre: string; premise: string;
  target_word_count: number; daily_word_goal: number; author_name: string;
  book_type: string; created_at: string;
};
type Chapter = {
  id: string; book_id: string; title: string; position: number;
  content: string; status: "idea" | "draft" | "revising" | "done";
};
type Entry = { id: string; book_id: string; kind: string; title: string; content: string; tags: string[] };

const templates = [
  { id: "novel", name: "Novel", detail: "Build a world, shape a plot, bring characters to life.", purpose: "For fiction writers creating an original story.", helps: "Plan plotlines, develop characters, organize scenes and shape a complete manuscript.", when: "Choose this for novels, novellas and other long-form fiction.", icon: BookOpen, type: "fiction" },
  { id: "memoir", name: "Memoir", detail: "Turn lived experience into a story worth keeping.", purpose: "For personal stories built around real experiences and meaningful themes.", helps: "Arrange memories, scenes, reflections, timelines and supporting notes.", when: "Choose this when telling a true story from your life or a specific period of it.", icon: Feather, type: "memoir" },
  { id: "nonfiction", name: "Nonfiction", detail: "Organize expertise, ideas and research into a clear book.", purpose: "For fact-based books that teach, explain or explore a subject.", helps: "Structure chapters, research, arguments, examples and source notes.", when: "Choose this for guides, educational books, biographies and topic-focused writing.", icon: Library, type: "nonfiction" },
  { id: "poetry", name: "Poetry Collection", detail: "Gather poems, themes and collections in one place.", purpose: "For poets assembling individual poems into a unified collection.", helps: "Group poems by theme, sequence pieces and keep drafts and revisions together.", when: "Choose this for a poetry book, chapbook or themed collection.", icon: Sparkles, type: "poetry" },
  { id: "lyrics", name: "Songwriting & Lyrics", detail: "Capture verses, hooks, bridges and song concepts.", purpose: "For songwriters and musicians developing original songs.", helps: "Organize verses, choruses, bridges, hooks, song notes and project ideas.", when: "Choose this when your main work is songs or lyrics rather than chapters of prose.", icon: Music2, type: "lyrics" },
  { id: "children", name: "Children's Book", detail: "Create age-aware stories and illustration notes.", purpose: "For stories and learning books made for young readers.", helps: "Plan age range, simple language, page-by-page scenes and illustration notes.", when: "Choose this for picture books, early readers and children's stories.", icon: BookMarked, type: "childrens" },
  { id: "workbook", name: "Workbook", detail: "Build guided lessons, prompts and exercises.", purpose: "For interactive books readers write in or work through.", helps: "Arrange lessons, activities, reflection prompts, worksheets and progress steps.", when: "Choose this when the reader should actively complete exercises, not only read.", icon: FileText, type: "workbook" },
  { id: "self-help", name: "Self-help", detail: "Shape practical guidance into an actionable book.", purpose: "For books that help readers understand a challenge or build a skill.", helps: "Organize guidance, examples, reflection questions and practical action steps.", when: "Choose this for personal growth, habits, relationships and life-skills topics.", icon: Target, type: "self_help" },
  { id: "cookbook", name: "Cookbook", detail: "Build a complete cooking book by chapter, course or theme.", purpose: "For a full cookbook with an organized collection of recipes.", helps: "Arrange recipes into chapters, courses, sections and themed menus.", when: "Choose this when you are creating a complete cooking book.", icon: BookOpen, type: "cookbook", category: "Cookbook" },
  { id: "recipe-collection", name: "Recipe Collection", detail: "Collect family favorites, themed dishes and go-to recipes.", purpose: "For a focused collection of recipes you want to preserve or share.", helps: "Record ingredients, directions, serving notes, family stories and recipe categories.", when: "Choose this for family recipes, holiday collections or favorite everyday meals.", icon: BookMarked, type: "cookbook", category: "Recipe Collection" },
  { id: "baking-desserts", name: "Baking & Desserts", detail: "Organize cakes, pastries, sweets and baking instructions.", purpose: "For recipe books centered on baking and desserts.", helps: "Keep ingredient measurements, baking steps, timing, variations and decorating notes together.", when: "Choose this when most of your recipes are cakes, cookies, pastries, breads or desserts.", icon: Sparkles, type: "cookbook", category: "Baking & Desserts" },
  { id: "food-memoir", name: "Food Memoir", detail: "Connect personal stories, family memories and the food around them.", purpose: "For true stories where food, culture, family or memory is part of the narrative.", helps: "Blend personal essays, meaningful recipes, family history and reflections.", when: "Choose this when the story behind the food matters as much as the recipes.", icon: Feather, type: "cookbook", category: "Food Memoir" },
];

const dailyMotivations = [
  "Your story does not need to be perfect today. It just needs you to begin.",
  "Every page you write is proof that your idea is becoming real.",
  "Your voice matters. Give it room on the page today.",
  "Small writing sessions still move big dreams forward.",
  "You do not have to know the whole story. Find the next sentence.",
  "Create at your own pace. Progress is still progress.",
  "Your first draft is allowed to be messy. That is how stories grow.",
  "Make something only you could make. Your perspective is your strength.",
  "A quiet ten minutes with your work can change the shape of your day.",
  "Keep the idea alive. One note, one verse, one paragraph at a time.",
  "You are allowed to experiment before you know what works.",
  "Do not measure today's creativity against someone else's finished work.",
  "The words will come. Give yourself a little space to find them.",
  "Every strong project began with someone deciding to try.",
  "You can revise a rough page. You cannot revise a page you never started.",
  "Your ideas deserve patience, attention and a place to grow.",
  "Take the pressure off. Curiosity is a good way into the work.",
  "One honest line can be the beginning of something meaningful.",
  "Keep collecting the details. Inspiration often hides in ordinary moments.",
  "You do not need permission to tell the story that matters to you.",
  "A pause is part of the process. Return when you are ready.",
  "Trust your point of view. There is room for your voice.",
  "Today's little step is part of tomorrow's finished work.",
  "Write the scene, shape the poem, hum the melody. Start where you are.",
  "Your creative path does not have to look like anyone else's.",
  "Let the work teach you what it wants to become.",
  "You are building something each time you show up.",
  "Give your imagination a chance before you talk yourself out of an idea.",
  "You can make progress without having everything figured out.",
  "Protect a little time for the thing you want to create.",
  "Keep going gently. Consistency can be quiet and still be powerful.",
  "Begin with the part you cannot stop thinking about.",
  "A single strong image can unlock an entire scene.",
  "Your draft is a workspace, not a final verdict.",
  "Let your chorus be simple if simple is what the song needs.",
  "Write the truth of the moment before polishing the language.",
  "Your notebook is allowed to hold unfinished thoughts.",
  "One clear paragraph can be a meaningful day's work.",
  "Give your characters room to surprise you.",
  "Let the rhythm lead you to the next line.",
  "Make a note of the idea before the day carries it away.",
  "You do not need a perfect plan to take a useful step.",
  "Every revision is a chance to make your meaning clearer.",
  "Keep the details that make your work unmistakably yours.",
  "Some days are for drafting. Some days are for listening and noticing.",
  "Your next good idea may arrive while you are working on this one.",
  "Do not discard an idea just because it needs shaping.",
  "Give your best thoughts somewhere to land.",
  "A finished small piece is worth celebrating as progress.",
  "Your creative voice grows stronger when you use it.",
  "Try a different opening. The story may be waiting there.",
  "Let the first version exist before you ask it to shine.",
  "Write one line for the reader who needs to hear it.",
  "Your melody does not have to follow someone else's map.",
  "Keep the sentence that feels honest, even if it needs work.",
  "Build the habit around a time you can realistically protect.",
  "Let a question guide today's writing session.",
  "Collect images, phrases and sounds. They can become material later.",
  "Your pace is a practical choice, not a measure of your talent.",
  "Take one small task off the big project today.",
  "Give yourself permission to change direction when the work calls for it.",
  "Write toward what interests you. Energy often follows curiosity.",
  "A clear outline can support creativity without controlling it.",
  "Leave a note for yourself about where to begin next time.",
  "Your poem can start with a feeling, a sound or a detail.",
  "Keep the hook that makes you want to hear the song again.",
  "One scene at a time is a perfectly good way to build a book.",
  "Make room for play in the process of making something meaningful.",
  "Do not wait for confidence to arrive before you practice.",
  "Your ideas are worth organizing, exploring and developing.",
  "Read your work aloud and listen for the line that rings true.",
  "Today, focus on the next step rather than the whole mountain.",
  "Let your research support the story, not bury it.",
  "An unexpected detail can make a familiar idea feel fresh.",
  "Keep the promise you made to your creative time, even briefly.",
  "Every song starts somewhere: a phrase, a beat, a feeling.",
  "Give your reader a reason to turn the page, one moment at a time.",
  "Draft freely now. Make careful choices when you revise.",
  "Your perspective can bring new light to a well-known subject.",
  "Try writing without judging every sentence as it arrives.",
  "Small, repeatable steps can carry a project farther than bursts of pressure.",
  "Make a list of what is working before you decide what needs changing.",
  "Your work can be meaningful before it is finished.",
  "Let the title wait if the heart of the piece is still unfolding.",
  "Choose one paragraph, stanza or verse and give it your attention.",
  "Rest your focus when needed. Returning is part of creating.",
  "Do not confuse a difficult page with a failed project.",
  "Your creative practice belongs to you. Shape it to fit your life.",
  "Make the next draft clearer, not simply longer.",
  "Keep a record of your ideas so you can find them when you need them.",
  "Trust the small spark enough to explore it.",
  "Let your characters speak in voices that feel distinct and real.",
  "Give the bridge a purpose. Let it take the song somewhere new.",
  "Your words can connect with someone you may never meet.",
  "Choose progress you can repeat tomorrow.",
  "One thoughtful edit can strengthen an entire page.",
  "Stay open to the version of the project you have not discovered yet.",
  "Create first. Compare less.",
  "Your finished work will be built from the ordinary days you kept showing up."
];

const navGroups = [
  { label: "WORKSPACE", items: [
    { id: "home", label: "Overview", icon: LayoutDashboard },
    { id: "books", label: "My Bookshelf", icon: Library },
    { id: "editor", label: "Writing Desk", icon: PenLine },
    { id: "templates", label: "Templates", icon: FileText },
  ]},
  { label: "AUTHOR HUBS", items: [
    { id: "knowledge", label: "Knowledge Bank", icon: Lightbulb },
    { id: "characters", label: "Characters & Worlds", icon: Users },
    { id: "research", label: "Research Vault", icon: Search },
    { id: "planner", label: "Writing Planner", icon: CalendarDays },
    { id: "goals", label: "Goals & Progress", icon: Target },
    { id: "media", label: "Media & Visual Studio", icon: ImagePlus },
  ]},
  { label: "PUBLISH", items: [
    { id: "publishing", label: "Publishing Hub", icon: BookMarked },
    { id: "library", label: "Published Library", icon: FolderOpen },
  ]},
];

export default function Home() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [section, setSection] = useState("home");
  const [books, setBooks] = useState<Book[]>([]);
  const [activeBookId, setActiveBookId] = useState("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [activeChapterId, setActiveChapterId] = useState("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterContent, setChapterContent] = useState("");
  const [saveState, setSaveState] = useState("All changes saved");
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const workspaceRequestRef = useRef(0);
  const [showNewBook, setShowNewBook] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState("fiction");
  const [newTemplateId, setNewTemplateId] = useState("novel");
  const [newGenre, setNewGenre] = useState("");
  const [newPremise, setNewPremise] = useState("");
  const [entryKind, setEntryKind] = useState("note");
  const [entryTitle, setEntryTitle] = useState("");
  const [entryContent, setEntryContent] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const activeBook = books.find((b) => b.id === activeBookId) ?? null;
  const wordCount = useMemo(() => chapterContent.trim() ? chapterContent.trim().split(/\s+/).length : 0, [chapterContent]);
  const totalWords = chapters.reduce((sum, c) => sum + (c.content.trim() ? c.content.trim().split(/\s+/).length : 0), 0);
  const todayKey = new Date().toLocaleDateString("en-CA");
  const dailyMessageIndex = Array.from(todayKey).reduce((sum, char) => sum + char.charCodeAt(0), 0) % dailyMotivations.length;
  const dailyMotivation = dailyMotivations[dailyMessageIndex];

  useEffect(() => {
    let mounted = true;
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      setUser(data.user);
      setLoading(false);
    }).catch(() => { if (mounted) setLoading(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (user) loadBooks();
  }, [user]);

  useEffect(() => {
    if (activeBookId) loadBookWorkspace(activeBookId);
    else { setChapters([]); setEntries([]); }
  }, [activeBookId]);

  async function loadBooks() {
    try {
      const { data, error } = await getSupabase().from("books").select("*").order("updated_at", { ascending: false });
      if (error) throw error;
      setBooks(data ?? []);
      if (data?.length && !activeBookId) setActiveBookId(data[0].id);
    } catch (e: any) { setError(e.message); }
  }

  async function loadBookWorkspace(bookId: string) {
    const requestId = ++workspaceRequestRef.current;
    const supabase = getSupabase();
    const [chapterResult, entryResult] = await Promise.all([
      supabase.from("chapters").select("*").eq("book_id", bookId).order("position"),
      supabase.from("knowledge_entries").select("*").eq("book_id", bookId).order("updated_at", { ascending: false }),
    ]);
    if (requestId !== workspaceRequestRef.current) return;
    if (chapterResult.error) setError(chapterResult.error.message);
    else {
      const rows = chapterResult.data ?? [];
      setChapters(rows);
      const selected = rows[0];
      if (selected) {
        setActiveChapterId(selected.id); setChapterTitle(selected.title); setChapterContent(selected.content ?? "");
      } else {
        setActiveChapterId(""); setChapterTitle(""); setChapterContent("");
      }
    }
    if (entryResult.error) setError(entryResult.error.message);
    else setEntries(entryResult.data ?? []);
  }

  async function authenticate(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const supabase = getSupabase();
    const result = authMode === "signup"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (result.error) setError(result.error.message);
    else if (authMode === "signup" && !result.data.session) setError("Check your email to confirm your account, then sign in.");
    else setUser(result.data.user);
  }

  async function createBook(e: React.FormEvent) {
    e.preventDefault(); if (!newTitle.trim() || !user) return;
    setBusy(true); setError("");
    const { data, error } = await getSupabase().from("books").insert({
      user_id: user.id, title: newTitle.trim(), book_type: newType, genre: newGenre,
      premise: newPremise, author_name: user.email ?? "", target_word_count: 80000, daily_word_goal: 1000,
    }).select().single();
    setBusy(false);
    if (error) { setError(error.message); return; }
    setBooks((old) => [data, ...old]); setActiveBookId(data.id); setSection("editor");
    setNewTitle(""); setNewGenre(""); setNewPremise(""); setShowNewBook(false);
  }

  async function createChapter() {
    if (!activeBookId) return;
    const title = `Chapter ${chapters.length + 1}`;
    const { data, error } = await getSupabase().from("chapters").insert({
      user_id: user.id, book_id: activeBookId, title, position: chapters.length + 1, content: "", status: "draft",
    }).select().single();
    if (error) { setError(error.message); return; }
    setChapters((old) => [...old, data]); setActiveChapterId(data.id); setChapterTitle(data.title); setChapterContent(""); setSection("editor");
  }

  function toggleDictation() {
    if (isListening) { recognitionRef.current?.stop(); return; }
    const speechWindow = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike; };
    const SpeechRecognitionConstructor = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognitionConstructor) { setSpeechNotice("Voice typing is not supported in this browser. Try a current version of Chrome or Edge."); return; }
    setSpeechNotice("Listening. Speak clearly and your words will appear in the manuscript.");
    const recognition = new SpeechRecognitionConstructor();
    recognition.lang = "en-US"; recognition.continuous = true; recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const spoken = Array.from(event.results as ArrayLike<any>).slice(event.resultIndex).map((result: any) => result[0]?.transcript ?? "").join(" ");
      if (spoken.trim()) { setChapterContent((current) => current + (current && !current.endsWith(" ") ? " " : "") + spoken.trim()); setSaveState("Unsaved changes"); }
    };
    recognition.onerror = (event: any) => { setSpeechNotice(event.error === "not-allowed" ? "Microphone access is blocked. Allow microphone access in your browser settings." : "Voice typing stopped. You can start it again whenever you are ready."); setIsListening(false); };
    recognition.onend = () => { setIsListening(false); setSpeechNotice("Voice typing is off. Remember to save your chapter."); };
    recognitionRef.current = recognition;
    try { recognition.start(); setIsListening(true); } catch { setSpeechNotice("The microphone could not start. Check browser permissions and try again."); setIsListening(false); }
  }

  useEffect(() => () => { recognitionRef.current?.stop(); }, []);

  function insertKnowledgeEntry(entry: Entry) {
    if (!activeChapterId) return;
    const reference = "\n\n--- " + entry.kind.toUpperCase() + ": " + entry.title + " ---\n" + entry.content + "\n";
    setChapterContent((current) => current + reference);
    setSaveState("Unsaved changes");
    setSpeechNotice("Added “" + entry.title + "” to the manuscript. Save the chapter to keep it.");
  }
  async function saveChapter() {
    if (!activeChapterId) return;
    setSaveState("Saving…");
    const { error } = await getSupabase().from("chapters").update({
      title: chapterTitle, content: chapterContent, updated_at: new Date().toISOString(),
    }).eq("id", activeChapterId);
    if (error) { setError(error.message); setSaveState("Save failed"); }
    else {
      setSaveState("Saved just now");
      setChapters((old) => old.map((c) => c.id === activeChapterId ? { ...c, title: chapterTitle, content: chapterContent } : c));
    }
  }

  async function sendResearchToWritingDesk(text: string) {
    if (!activeBookId || !text.trim()) return;
    const currentChapter = chapters.find((chapter) => chapter.id === activeChapterId);
    const nextContent = currentChapter
      ? [chapterContent.trim(), text.trim()].filter(Boolean).join("\n\n")
      : text.trim();

    if (!currentChapter) {
      const title = "Research & Writing Notes";
      const { data, error } = await getSupabase().from("chapters").insert({
        user_id: user.id, book_id: activeBookId, title,
        position: chapters.length + 1, content: nextContent, status: "draft",
      }).select().single();
      if (error) { setError(error.message); return; }
      setChapters((old) => [...old, data]);
      setActiveChapterId(data.id);
      setChapterTitle(data.title);
      setChapterContent(data.content);
    } else {
      const { error } = await getSupabase().from("chapters").update({
        content: nextContent, updated_at: new Date().toISOString(),
      }).eq("id", currentChapter.id).eq("user_id", user.id);
      if (error) { setError(error.message); return; }
      setChapterContent(nextContent);
      setChapters((old) => old.map((chapter) => chapter.id === currentChapter.id ? { ...chapter, content: nextContent } : chapter));
    }
    setSaveState("Saved just now");
    setSection("editor");
  }

  async function addKnowledge(e: React.FormEvent) {
    e.preventDefault(); if (!activeBookId || !entryTitle.trim()) return;
    const { data, error } = await getSupabase().from("knowledge_entries").insert({
      user_id: user.id, book_id: activeBookId, kind: entryKind, title: entryTitle, content: entryContent, tags: [],
    }).select().single();
    if (error) { setError(error.message); return; }
    setEntries((old) => [data, ...old]); setEntryTitle(""); setEntryContent("");
  }

  async function signOut() {
    if (!window.confirm("Sign out of BookBae Studio? Your saved writing will remain in your account.")) return;
    setError("");
    const { error } = await getSupabase().auth.signOut();
    if (error) { setError("We couldn't sign you out. Please try again."); return; }
    setUser(null);
    setBooks([]);
    setChapters([]);
    setEntries([]);
    setActiveBookId("");
    setActiveChapterId("");
    setSection("home");
  }

  if (loading) return <main className="loading-screen"><div className="brand-mark"><Feather size={25}/></div><p>Opening your writing room…</p></main>;

  if (!user) return (
    <main className="auth-screen">
      <section className="auth-art">
        <div className="brand"><span className="brand-mark"><Feather size={24}/></span><span>BookBae <b>Studio</b></span></div>
        <div className="auth-message"><span className="eyebrow">YOUR STORY STARTS HERE</span><h1>Every great story deserves a place to <i>grow.</i></h1><p>Your books, lyrics, ideas and next big chapters, all in one creative home.</p></div>
        <div className="auth-foot">A little space for the words only you can write.</div>
      </section>
      <section className="auth-panel"><form className="auth-form" onSubmit={authenticate}>
        <span className="eyebrow">{authMode === "signin" ? "WELCOME BACK" : "MAKE ROOM FOR YOUR IDEAS"}</span>
        <h2>{authMode === "signin" ? "Sign in to your studio" : "Create your author account"}</h2>
        <p className="muted">Your creative workspace is waiting.</p>
        <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com"/></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters"/></label>
        {error && <p className="error">{error}</p>}
        <button className="primary-button full" disabled={busy}>{busy ? "Please wait…" : authMode === "signin" ? "Sign in" : "Create account"} <ChevronRight size={17}/></button>
        <p className="switch-auth">{authMode === "signin" ? "New to BookBae?" : "Already have an account?"} <button type="button" onClick={() => {setAuthMode(authMode === "signin" ? "signup" : "signin");setError("");}}>{authMode === "signin" ? "Create an account" : "Sign in"}</button></p>
      </form></section>
    </main>
  );

  const sectionHelp: Record<string, string> = {
    home: "Your overview shows your projects, writing activity and daily goal. Start a new project or jump back into recent work.",
    books: "Your Bookshelf keeps all your books, poetry, workbooks and songwriting projects together. Open a project to continue writing.",
    editor: "The Writing Desk is where you create chapters, draft text, use voice typing and save your manuscript.",
    templates: "Templates give your project a useful starting structure. Choose the format that best matches what you are creating.",
    knowledge: "The Knowledge Bank stores notes, outlines, ideas and reference material for each project.",
    characters: "Characters & Worlds helps you keep character profiles, settings and story details organized.",
    research: "The Research Vault keeps facts, sources and supporting material close to your writing project.",
    planner: "The Writing Planner helps you organize writing sessions, milestones and deadlines.",
    goals: "Goals & Progress helps you track writing targets and see how your project is moving forward.",
    media: "Media & Visual Studio stores reference files and helps you create and organize visual assets.",
    publishing: "The Publishing Hub helps prepare a finished project and track its publication steps.",
    library: "Published Library keeps a record of projects you have marked as published.",
    settings: "Account and workspace settings."
  };

  function heading() {
    const names: Record<string,string> = { home:"Your creative overview", books:"My Bookshelf", editor:"The Writing Desk", templates:"Choose your starting point", knowledge:"Knowledge Bank", characters:"Characters & Worlds", research:"Research Vault", planner:"Writing Planner", goals:"Goals & Progress", media:"Media & Visual Studio", publishing:"Publishing Hub", library:"Published Library" };
    return names[section] ?? "Your studio";
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand sidebar-brand"><span className="brand-mark"><Feather size={21}/></span><span>BookBae <b>Studio</b></span><button className="mobile-close" onClick={() => setMobileNav(false)}><X size={18}/></button></div>
        <button className="new-project" title="Start a new book, poetry, workbook or songwriting project." onClick={() => setShowNewBook(true)}><Plus size={17}/> New project</button>
        <nav>{navGroups.map((group) => <div className="nav-group" key={group.label}><p>{group.label}</p>{group.items.map((item) => <button key={item.id} title={sectionHelp[item.id]} aria-label={`${item.label}. ${sectionHelp[item.id]}`} className={section === item.id ? "nav-item active" : "nav-item"} onClick={() => {setSection(item.id);setMobileNav(false);}}><item.icon size={17}/><span className="nav-item-copy"><span>{item.label}</span><small>{sectionHelp[item.id]}</small></span></button>)}</div>)}</nav>
        <div className="sidebar-bottom"><div className="profile-mini"><div className="avatar">{(user.email ?? "A").slice(0,1).toUpperCase()}</div><div><b>{user.email?.split("@")[0]}</b><span>Free author plan</span></div></div><button className="nav-item settings-link" title={sectionHelp.settings} aria-label={`Settings. ${sectionHelp.settings}`} onClick={() => setSection("settings")}><Settings size={17}/><span className="nav-item-copy"><span>Settings</span><small>{sectionHelp.settings}</small></span></button><button type="button" className="secondary-button" onClick={signOut} style={{width:"100%",justifyContent:"center",marginTop:"10px"}}><LogOut size={16}/> Sign Out</button></div>
      </aside>

      <section className="main-area">
        <header className="topbar"><button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu/></button><div className="breadcrumb">My Studio <ChevronRight size={14}/> <b>{heading()}</b></div><div className="top-actions"><label className="workspace-book-picker" style={{display:"flex",alignItems:"center",gap:"7px",fontSize:"12px",fontWeight:600}}><span>Current book</span><select aria-label="Choose current book" value={activeBookId} onChange={(e) => setActiveBookId(e.target.value)} style={{maxWidth:"190px",minWidth:"110px",padding:"8px 10px",borderRadius:"9px",border:"1px solid var(--line, #ddd)",background:"var(--surface, #fff)",color:"inherit"}}><option value="">Choose a book</option>{books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}</select></label><span className="saved-indicator"><span/> Workspace synced</span><button className="icon-button" title="Open the BookBae help guide" aria-label="Open the BookBae help guide" onClick={() => setShowHelp(true)}><CircleHelp size={18}/></button><div className="avatar small">{(user.email ?? "A").slice(0,1).toUpperCase()}</div></div></header>
        <div className="content-wrap">
          {error && <div className="notice-error">{error}<button onClick={() => setError("")}><X size={15}/></button></div>}
          {section === "home" && <><div className="welcome-row"><div><span className="eyebrow">MONDAY MOTIVATION, EVERY DAY</span><h1>Make room for the <i>story.</i></h1><p className="muted">A clear desk, a fresh page, and your next idea.</p></div><button className="primary-button" onClick={() => setShowNewBook(true)}><Plus size={17}/> Start a new project</button></div>
            <section className="daily-motivation" aria-label="Daily motivational reminder">
              <div className="daily-motivation-icon"><Sparkles size={20}/></div>
              <div><span className="eyebrow">YOUR DAILY MOTIVATION</span><p>{dailyMotivation}</p><small>A new reminder every day. Keep creating at your own pace.</small></div>
            </section>
            <div className="stats-grid"><div className="stat-card"><span>Active projects</span><strong>{books.length}</strong><small>Across your bookshelf</small></div><div className="stat-card"><span>Words in your chapters</span><strong>{totalWords.toLocaleString()}</strong><small>Your writing is adding up</small></div><div className="stat-card"><span>Chapters created</span><strong>{chapters.length}</strong><small>{activeBook?.title ?? "Select a project"}</small></div><div className="stat-card accent-stat"><span>Daily writing goal</span><strong>{activeBook?.daily_word_goal?.toLocaleString() ?? "1,000"}</strong><small>Words to keep the momentum</small></div></div>
            <div className="section-heading"><div><h2>Pick up where you left off</h2><p className="muted">Your current writing projects</p></div><button className="text-button" onClick={() => setSection("books")}>View bookshelf <ChevronRight size={15}/></button></div>
            {books.length ? <div className="book-grid">{books.slice(0,3).map((book) => <button className="book-card" key={book.id} onClick={() => {setActiveBookId(book.id);setSection("editor");}}><div className="book-cover"><BookOpen size={30}/></div><div className="book-info"><span>{book.book_type?.replace("_"," ") ?? "BOOK PROJECT"}</span><b>{book.title}</b><small>{book.genre || "Genre not set"}</small></div><ChevronRight size={17}/></button>)}</div> : <div className="empty-state"><div className="empty-icon"><BookOpen size={25}/></div><h3>Your bookshelf is ready</h3><p>Create your first project and give that idea a home.</p><button className="primary-button" onClick={() => setShowNewBook(true)}><Plus size={16}/> Create your first book</button></div>}
            <div className="section-heading template-heading"><div><h2>Start with a little structure</h2><p className="muted">Choose a format that fits what you're creating.</p></div><button className="text-button" onClick={() => setSection("templates")}>All templates <ChevronRight size={15}/></button></div>
            <div className="template-strip">{templates.slice(0,4).map((t) => <button className="template-mini" key={t.name} title={`${t.purpose} ${t.helps}`} onClick={() => {setNewTemplateId(t.id);setNewType(t.type);setNewGenre(t.category ?? "");setShowNewBook(true);}}><t.icon size={20}/><b>{t.name}</b><span>{t.detail}</span></button>)}</div>
          </>}

          {section === "books" && <><div className="page-heading"><div><span className="eyebrow">YOUR CREATIVE LIBRARY</span><h1>My Bookshelf</h1><p className="muted">Every project, in one place.</p></div><button className="primary-button" onClick={() => setShowNewBook(true)}><Plus size={17}/> New project</button></div>{books.length ? <div className="book-grid bookshelf">{books.map((book) => <button className="book-card" key={book.id} onClick={() => {setActiveBookId(book.id);setSection("editor");}}><div className="book-cover"><BookOpen size={30}/></div><div className="book-info"><span>{book.book_type?.replace("_"," ")}</span><b>{book.title}</b><small>{book.genre || "Genre not set"}</small></div><ChevronRight size={17}/></button>)}</div> : <div className="empty-state"><h3>No projects yet</h3><p>Your next book, poem or song can start here.</p><button className="primary-button" onClick={() => setShowNewBook(true)}>Create a project</button></div>}</>}

          {section === "templates" && <><div className="page-heading"><div><span className="eyebrow">A GOOD PLACE TO BEGIN</span><h1>Writing templates</h1><p className="muted">A framework for the kind of work you're creating.</p></div></div><div className="template-grid">{templates.map((t) => <button className="template-card" key={t.id} title={`${t.purpose} ${t.helps} ${t.when}`} onClick={() => {setNewTemplateId(t.id);setNewType(t.type);setNewGenre(t.category ?? "");setShowNewBook(true);}}><div className="template-icon"><t.icon size={23}/></div><h3>{t.name}</h3><p>{t.detail}</p><small>{t.purpose}</small><span>Use template <ChevronRight size={15}/></span></button>)}</div></>}

          {section === "editor" && <><div className="page-heading editor-heading"><div><span className="eyebrow">THE WRITING DESK</span><h1>{activeBook?.title ?? "Choose a project"}</h1><p className="muted">Your words are the main event. Everything else can wait.</p></div><div className="editor-actions"><select value={activeBookId} onChange={(e) => setActiveBookId(e.target.value)}><option value="">Select a book</option>{books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select><button className="secondary-button" onClick={createChapter} disabled={!activeBookId}><Plus size={16}/> New chapter</button></div></div>
            {activeBook && <div className="editor-layout"><aside className="chapter-list"><div className="chapter-list-head"><b>MANUSCRIPT</b><span>{chapters.length} chapters</span></div>{chapters.map((c) => <button key={c.id} className={activeChapterId === c.id ? "chapter-link selected" : "chapter-link"} onClick={() => {setActiveChapterId(c.id);setChapterTitle(c.title);setChapterContent(c.content ?? "");}}><span>{String(c.position).padStart(2,"0")}</span>{c.title}</button>)}{!chapters.length && <p className="muted tiny">Your chapter list will appear here.</p>}</aside><div className="writing-canvas"><div className="writing-toolbar"><span><Save size={14}/> {saveState}</span><div className="writing-toolbar-actions"><span>{wordCount.toLocaleString()} words</span><button type="button" className={"dictation-button " + (isListening ? "listening" : "")} onClick={toggleDictation} disabled={!activeChapterId} title={isListening ? "Stop voice typing" : "Start voice typing"}>{isListening ? <MicOff size={15}/> : <Mic size={15}/>} {isListening ? "Stop dictation" : "Voice to text"}</button></div></div>{activeChapterId ? <><section className="manuscript-references"><div className="manuscript-references-head"><div><b>PROJECT REFERENCES</b><small>Notes and character details saved for this book</small></div><span>{entries.length} saved</span></div>{entries.length ? <div className="manuscript-reference-list">{entries.slice(0,8).map((entry) => <div className="manuscript-reference" key={entry.id}><div><b>{entry.title}</b><small>{entry.kind.replace("_"," ")}</small><p>{entry.content || "No details yet."}</p></div><button type="button" className="secondary-button" onClick={() => insertKnowledgeEntry(entry)}>Insert into chapter</button></div>)}</div> : <p className="muted tiny">Save characters, outlines, research or notes in the Knowledge Bank. They will appear here as references.</p>}</section><input className="chapter-title" value={chapterTitle} onChange={(e) => {setChapterTitle(e.target.value);setSaveState("Unsaved changes");}} placeholder="Chapter title"/>{speechNotice && <p className={"speech-notice " + (isListening ? "active" : "")} role="status">{speechNotice}</p>}<textarea className="manuscript" value={chapterContent} onChange={(e) => {setChapterContent(e.target.value);setSaveState("Unsaved changes");}} placeholder="Start writing here…&#10;&#10;Let the first draft be a place to explore. You can shape it later."/><div className="writing-footer"><span>Autosave is available when you press Save.</span><button className="primary-button" onClick={saveChapter}><Save size={16}/> Save chapter</button></div></> : <div className="empty-editor"><PenLine size={27}/><h3>Open a chapter or create a new one</h3><p>Your manuscript will live here.</p><button className="primary-button" onClick={createChapter}><Plus size={16}/> Add first chapter</button></div>}</div></div>}
            {!activeBook && <div className="empty-state"><h3>Choose a book to begin</h3><button className="primary-button" onClick={() => setShowNewBook(true)}>Create a project</button></div>}</>}

          {["knowledge","characters","research"].includes(section) && <KnowledgeHubs section={section as "knowledge" | "characters" | "research"} userId={user.id} books={books} activeBookId={activeBookId} onBookChange={setActiveBookId} onSendToWritingDesk={sendResearchToWritingDesk} />}

          {["planner","goals"].includes(section) && <PlannerGoals section={section as "planner" | "goals"} userId={user.id} books={books} activeBookId={activeBookId} onBookChange={setActiveBookId} />}
          {section === "media" && <MediaVisualsHub userId={user.id} books={books} activeBookId={activeBookId} onBookChange={setActiveBookId} />}
          {["publishing","library"].includes(section) && <PublishingHub section={section as "publishing" | "library"} userId={user.id} books={books} activeBookId={activeBookId} onBookChange={setActiveBookId} />}
          {section === "settings" && <div className="coming-soon"><div className="coming-icon"><WandSparkles size={27}/></div><span className="eyebrow">PART OF YOUR AUTHOR COMMAND CENTER</span><h1>{heading()}</h1><p>This hub is mapped into the BookBae workspace. We're building it in connected pieces so your projects, notes and publishing progress stay together.</p><div className="coming-checks"><span><CheckCircle2 size={16}/> Connected to your studio navigation</span><span><CheckCircle2 size={16}/> Your existing writing stays in Supabase</span></div><button className="secondary-button" onClick={() => setSection("home")}>Back to overview</button></div>}
        </div>
      </section>

      {showHelp && <div className="modal-backdrop" onMouseDown={(e) => {if(e.target === e.currentTarget) setShowHelp(false);}}><section className="modal-card help-guide" role="dialog" aria-modal="true" aria-labelledby="help-guide-title"><button type="button" className="modal-close" aria-label="Close help guide" onClick={() => setShowHelp(false)}><X size={18}/></button><span className="eyebrow">YOUR BOOKBAE QUICK GUIDE</span><h2 id="help-guide-title">What would you like to do?</h2><p className="muted">Choose a workspace to see what it is for. On a computer, you can also hover over the navigation and template cards for quick hints.</p><div className="help-guide-list">{navGroups.flatMap((group) => group.items).map((item) => <button type="button" key={item.id} className="help-guide-item" onClick={() => {setSection(item.id);setShowHelp(false);}}><span><b>{item.label}</b><small>{sectionHelp[item.id]}</small></span><ChevronRight size={16}/></button>)}</div><p className="muted help-guide-foot">Your writing stays in your workspace when you save it. If something is unclear, open this guide again from the question-mark icon.</p></section></div>}

      {showNewBook && <div className="modal-backdrop" onMouseDown={(e) => {if(e.target === e.currentTarget) setShowNewBook(false);}}><form className="modal-card" onSubmit={createBook}><button type="button" className="modal-close" onClick={() => setShowNewBook(false)}><X size={18}/></button><span className="eyebrow">NEW CREATIVE PROJECT</span><h2>Give your idea a home.</h2><p className="muted">Start with the basics. You can fill in the details as your project grows.</p><label>Project title<input autoFocus value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required placeholder="Untitled masterpiece"/></label><label>Project type<select value={newTemplateId} onChange={(e) => {const selected = templates.find((t) => t.id === e.target.value) ?? templates[0];setNewTemplateId(selected.id);setNewType(selected.type);setNewGenre(selected.category ?? "");}}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><div className="template-guidance"><b>{templates.find((t) => t.id === newTemplateId)?.purpose}</b><p>{templates.find((t) => t.id === newTemplateId)?.helps}</p><small><strong>Best for:</strong> {templates.find((t) => t.id === newTemplateId)?.when}</small></div><label>Genre or category<input value={newGenre} onChange={(e) => setNewGenre(e.target.value)} placeholder="e.g. Contemporary fiction"/></label><label>What's it about?<textarea value={newPremise} onChange={(e) => setNewPremise(e.target.value)} placeholder="A few words about your idea…"/></label><button className="primary-button full" disabled={busy}>{busy ? "Creating…" : "Create project"} <ChevronRight size={16}/></button></form></div>}
    </main>
  );
}
 //Trigger production rebuild
