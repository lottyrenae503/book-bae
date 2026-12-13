"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setMessage("If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send the reset email. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,background:"#f7f4fb",fontFamily:"Arial,sans-serif"}}>
      <form onSubmit={submit} style={{width:"100%",maxWidth:440,background:"#fff",padding:32,borderRadius:20,boxShadow:"0 12px 40px rgba(40,20,60,.10)"}}>
        <p style={{color:"#7650a8",fontWeight:700,letterSpacing:2,fontSize:12}}>BOOKBAE STUDIO</p>
        <h1 style={{fontSize:28,margin:"10px 0"}}>Reset your password</h1>
        <p style={{color:"#666",lineHeight:1.6}}>Enter the email address for your BookBae account. We’ll send you a secure password reset link.</p>
        <label style={{display:"block",fontWeight:600,marginTop:24}}>Email address
          <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" style={{display:"block",width:"100%",boxSizing:"border-box",padding:13,border:"1px solid #d8d0e2",borderRadius:10,marginTop:8,fontSize:16}} />
        </label>
        {message && <p role="status" style={{color:"#276749",lineHeight:1.5}}>{message}</p>}
        {error && <p role="alert" style={{color:"#b42318",lineHeight:1.5}}>{error}</p>}
        <button disabled={busy} style={{width:"100%",padding:14,marginTop:22,border:0,borderRadius:10,background:"#65418d",color:"#fff",fontWeight:700,fontSize:16,cursor:"pointer"}}>{busy ? "Sending…" : "Send reset link"}</button>
        <p style={{marginTop:22}}><Link href="/" style={{color:"#65418d",fontWeight:600}}>Back to sign in</Link></p>
      </form>
    </main>
  );
}
