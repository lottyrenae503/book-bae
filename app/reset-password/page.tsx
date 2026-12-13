"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setReady(!!data.session);
        if (!data.session) setError("This reset link may have expired or already been used. Request a new one.");
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setReady(!!session);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password.length < 8) { setError("Use at least 8 characters for your new password."); return; }
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    const { error } = await getSupabase().auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message);
    else {
      setMessage("Your password has been updated. You can now sign in to BookBae Studio.");
      setPassword("");
      setConfirm("");
    }
  }

  return (
    <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,background:"#f7f4fb",fontFamily:"Arial,sans-serif"}}>
      <form onSubmit={submit} style={{width:"100%",maxWidth:440,background:"#fff",padding:32,borderRadius:20,boxShadow:"0 12px 40px rgba(40,20,60,.10)"}}>
        <p style={{color:"#7650a8",fontWeight:700,letterSpacing:2,fontSize:12}}>BOOKBAE STUDIO</p>
        <h1 style={{fontSize:28,margin:"10px 0"}}>Choose a new password</h1>
        {!ready && !message && <p role="alert" style={{color:"#b42318",lineHeight:1.5}}>{error || "Checking your secure reset link…"}</p>}
        {ready && <><p style={{color:"#666",lineHeight:1.6}}>Create a new password for your account.</p>
          <label style={{display:"block",fontWeight:600,marginTop:20}}>New password
            <input type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} style={{display:"block",width:"100%",boxSizing:"border-box",padding:13,border:"1px solid #d8d0e2",borderRadius:10,marginTop:8,fontSize:16}} />
          </label>
          <label style={{display:"block",fontWeight:600,marginTop:16}}>Confirm new password
            <input type="password" required minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} style={{display:"block",width:"100%",boxSizing:"border-box",padding:13,border:"1px solid #d8d0e2",borderRadius:10,marginTop:8,fontSize:16}} />
          </label>
          <button disabled={busy} style={{width:"100%",padding:14,marginTop:22,border:0,borderRadius:10,background:"#65418d",color:"#fff",fontWeight:700,fontSize:16,cursor:"pointer"}}>{busy ? "Updating…" : "Update password"}</button>
        </>}
        {error && ready && <p role="alert" style={{color:"#b42318",lineHeight:1.5}}>{error}</p>}
        {message && <p role="status" style={{color:"#276749",lineHeight:1.5}}>{message}</p>}
        <p style={{marginTop:22}}><Link href="/" style={{color:"#65418d",fontWeight:600}}>Back to sign in</Link></p>
      </form>
    </main>
  );
}
