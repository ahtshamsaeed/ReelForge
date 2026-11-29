"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Logo } from "@/components/brand";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");

    try {
      const { error } = await createSupabaseBrowserClient().auth.updateUser({ password });
      if (error) {
        setMessage(error.message);
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Password could not be updated.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-topbar"><Logo /><div className="auth-top-note">YOUR AI-POWERED REEL AUTOMATION SYSTEM</div></div>
      <section className="auth-card reset-password-card">
        <div className="auth-card-head"><div className="auth-mark"><Logo markOnly /></div></div>
        <h2>Choose a new password.</h2>
        <p className="auth-subtitle">Use at least 8 characters for your ReelForge account.</p>
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="new-password">New password
            <input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <button className="button button-red auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Updating..." : "Update password"}
          </button>
        </form>
        {message && <p className="inline-notice auth-status" role="status">{message}</p>}
      </section>
    </main>
  );
}
