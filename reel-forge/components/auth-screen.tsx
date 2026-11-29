"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Logo } from "@/components/brand";
import { SocialProviderIcon } from "@/components/social-provider-icon";
import { Icon } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSafeRedirectPath } from "@/lib/supabase/redirect";

const emailSchema = z.string().trim().email("Enter a valid email address.");

const signInSchema = z.object({
  fullName: z.string(),
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name."),
  email: emailSchema,
  password: z.string().min(8, "Use at least 8 characters."),
});

const resetSchema = z.object({
  fullName: z.string(),
  email: emailSchema,
  password: z.string(),
});

type AuthFields = z.infer<typeof signUpSchema>;
type AuthMode = "sign-in" | "sign-up" | "reset";

const emptyFields: AuthFields = { fullName: "", email: "", password: "" };

export function AuthScreen({ initialSignUp }: { initialSignUp: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialSignUp ? "sign-up" : "sign-in");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const schema = mode === "sign-up" ? signUpSchema : mode === "reset" ? resetSchema : signInSchema;
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AuthFields>({ resolver: zodResolver(schema), defaultValues: emptyFields });

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    reset(emptyFields);
    setShowPassword(false);
    setMessage("");
  }

  const submit: SubmitHandler<AuthFields> = async (values) => {
    setMessage("");

    try {
      const supabase = createSupabaseBrowserClient();
      if (mode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword({
          email: values.email,
          password: values.password,
        });
        if (error) {
          setMessage(error.message);
          return;
        }

        const nextPath = getSafeRedirectPath(
          new URLSearchParams(window.location.search).get("next"),
        );
        router.replace(nextPath);
        router.refresh();
        return;
      }

      if (mode === "sign-up") {
        const callbackUrl = new URL("/auth/callback", window.location.origin);
        callbackUrl.searchParams.set("next", "/dashboard");
        const { data, error } = await supabase.auth.signUp({
          email: values.email,
          password: values.password,
          options: {
            data: { full_name: values.fullName.trim() },
            emailRedirectTo: callbackUrl.toString(),
          },
        });
        if (error) {
          setMessage(error.message);
          return;
        }

        if (data.session) {
          router.replace("/dashboard");
          router.refresh();
        } else {
          setMessage("Account created. Check your email to confirm it before signing in.");
        }
        return;
      }

      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", "/reset-password");
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: callbackUrl.toString(),
      });
      setMessage(error ? error.message : "If that email has an account, password reset instructions are on the way.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authentication could not be completed.");
    }
  };

  function showUnavailableMessage(provider: string) {
    setMessage(`${provider} sign-in is not configured in Supabase yet.`);
  }

  return (
    <main className="auth-page">
      <div className="auth-topbar">
        <Logo />
        <div className="auth-top-note">YOUR AI-POWERED REEL AUTOMATION SYSTEM</div>
      </div>
      <div className="auth-layout">
        <section className="auth-story">
          <div className="story-glow" />
          <div className="story-orbit orbit-one" />
          <div className="story-orbit orbit-two" />
          <div className="story-copy">
            <span className="eyebrow"><span className="live-dot" /> THE CREATOR STUDIO, REIMAGINED</span>
            <h1>From idea<br />to <span>viral.</span></h1>
            <p>Your next great reel is closer than you think. Dream it up, make it yours, and let ReelForge handle the rest.</p>
            <div className="story-points">
              <span><Icon name="spark" /> Ideas in seconds</span>
              <span><Icon name="film" /> Create without limits</span>
              <span><Icon name="chart" /> Grow with intention</span>
            </div>
          </div>
          <div className="story-foot"><span>MADE FOR THE NEXT GENERATION OF CREATORS</span><span>01 — 07</span></div>
        </section>
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card-head">
            <div className="auth-mark"><Logo markOnly /></div>
            <div className="auth-tabs" role="tablist" aria-label="Account action">
              <button type="button" className={mode !== "sign-up" ? "active" : ""} onClick={() => changeMode("sign-in")} role="tab" aria-selected={mode !== "sign-up"}>Sign in</button>
              <button type="button" className={mode === "sign-up" ? "active" : ""} onClick={() => changeMode("sign-up")} role="tab" aria-selected={mode === "sign-up"}>Sign up</button>
            </div>
          </div>
          <h2 id="auth-title">{mode === "sign-up" ? "Your next chapter starts here." : mode === "reset" ? "Reset your password." : "Welcome back."}</h2>
          <p className="auth-subtitle">
            {mode === "sign-up" ? "Create your account and start making." : mode === "reset" ? "Enter the email address linked to your account." : "Sign in to pick up where you left off."}
          </p>
          <form id="auth-form" onSubmit={handleSubmit(submit)} noValidate className="auth-form">
            {mode === "sign-up" && <label htmlFor="auth-name">Full name<input id="auth-name" autoComplete="name" placeholder="Jamie Davis" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "auth-name-error" : undefined} {...register("fullName")} />{errors.fullName && <span className="field-error" id="auth-name-error">{errors.fullName.message}</span>}</label>}
            <label htmlFor="auth-email">Email address<span className="input-wrap"><Icon name="mail" /><input id="auth-email" autoComplete="email" type="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "auth-email-error" : undefined} {...register("email")} /></span>{errors.email && <span className="field-error" id="auth-email-error">{errors.email.message}</span>}</label>
            {mode !== "reset" && <label htmlFor="auth-password">Password<span className="input-wrap"><Icon name="lock" /><input id="auth-password" autoComplete={mode === "sign-up" ? "new-password" : "current-password"} type={showPassword ? "text" : "password"} placeholder={mode === "sign-up" ? "At least 8 characters" : "Enter your password"} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "auth-password-error" : undefined} {...register("password")} /><button type="button" className="input-trailing" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}><Icon name="eye" /></button></span>{errors.password && <span className="field-error" id="auth-password-error">{errors.password.message}</span>}</label>}
            {mode === "sign-in" && <div className="auth-options"><span className="check-label">Secure Supabase session</span><button type="button" className="text-button" onClick={() => changeMode("reset")}>Forgot password?</button></div>}
            <button type="submit" className="button button-red auth-submit" disabled={isSubmitting}>{isSubmitting ? "Please wait..." : mode === "sign-up" ? "Create account" : mode === "reset" ? "Send reset instructions" : "Sign in"} <Icon name="arrow" /></button>
          </form>
          {message && <p className="inline-notice auth-status" role="status" aria-live="polite">{message}</p>}
          {mode !== "reset" && <>
            <div className="auth-divider"><span />or continue with<span /></div>
            <div className="social-row">
              <button type="button" onClick={() => showUnavailableMessage("Google")}><SocialProviderIcon provider="Google" /> Google</button>
              <button type="button" onClick={() => showUnavailableMessage("TikTok")}><SocialProviderIcon provider="TikTok" /> TikTok</button>
              <button type="button" onClick={() => showUnavailableMessage("Discord")}><SocialProviderIcon provider="Discord" /> Discord</button>
            </div>
          </>}
          <p className="auth-switch">
            {mode === "reset" ? "Remember your password?" : mode === "sign-up" ? "Already have an account?" : "New to ReelForge?"}{" "}
            <button type="button" className="text-button" onClick={() => changeMode(mode === "sign-up" || mode === "reset" ? "sign-in" : "sign-up")}>
              {mode === "sign-up" || mode === "reset" ? "Sign in" : "Create an account"}
            </button>
          </p>
          <div className="demo-link"><Link href="/">Explore the ReelForge overview <Icon name="arrow" /></Link></div>
        </section>
      </div>
      <footer className="auth-footer"><span>© 2026 REELFORGE STUDIO</span><span>YOUR IDEAS, IN MOTION.</span><Link href="/">Back to intro ↗</Link></footer>
    </main>
  );
}
