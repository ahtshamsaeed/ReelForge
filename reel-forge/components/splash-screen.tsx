import Link from "next/link";
import { Logo } from "@/components/brand";
import { Icon } from "@/components/ui";

const steps = [
  { number: "01", label: "Find your next idea", icon: "spark" },
  { number: "02", label: "Create your story", icon: "film" },
  { number: "03", label: "Share it with the world", icon: "chart" },
];

export function SplashScreen() {
  return <main className="splash-page">
    <div className="splash-grid-glow" aria-hidden="true" />
    <header className="splash-nav">
      <Link href="/" className="splash-brand" aria-label="ReelForge home"><Logo /></Link>
      <div className="splash-nav-center"><span className="splash-live"><i /> YOUR AI-POWERED CREATOR STUDIO</span></div>
      <div className="splash-nav-actions">
        <Link className="splash-signin" href="/login">Sign in</Link>
        <Link className="button button-red splash-nav-cta" href="/signup">Create your account <Icon name="arrow" /></Link>
      </div>
    </header>

    <section className="splash-hero">
      <div className="splash-copy">
        <div className="splash-symbol-wrap"><Logo markOnly /><span className="symbol-aura" /></div>
        <div className="splash-eyebrow"><span className="live-dot" /> INTRODUCING REELFORGE</div>
        <h1>Your ideas.<br /><span>In motion.</span></h1>
        <p className="splash-description">From the first spark to the final cut, turn your ideas into reels worth watching—with one creator studio built to do it all.</p>
        <div className="splash-actions">
          <Link className="button button-red splash-primary" href="/signup">Start creating <Icon name="arrow" /></Link>
          <Link className="splash-secondary" href="/login">I already have an account <span>↗</span></Link>
        </div>
        <div className="splash-proof"><span className="proof-avatars"><i>A</i><i>M</i><i>J</i></span><span><strong>Made for creators.</strong><small>Built around your next big idea.</small></span><span className="proof-divider" /><span className="proof-tagline">AUTOMATE <b>·</b> CREATE <b>·</b> GROW</span></div>
      </div>

      <div className="splash-visual" aria-label="ReelForge creative studio preview">
        <div className="visual-orbit orbit-outer" /><div className="visual-orbit orbit-inner" />
        <div className="visual-glow" />
        <div className="visual-top-label"><span><i /> REELFORGE STUDIO</span><span>01 — 03</span></div>
        <div className="showcase-card">
          <div className="showcase-card-top"><span className="showcase-mini-brand"><Logo markOnly /> <strong>REELFORGE</strong></span><span className="showcase-status"><i /> READY TO CREATE</span></div>
          <div className="showcase-preview">
            <div className="preview-sun" /><div className="preview-horizon" />
            <span className="preview-kicker">A STORY BY YOU</span>
            <div className="showcase-title">MAKE<br />SOMETHING<br /><em>REAL.</em></div>
            <div className="preview-play"><Icon name="play" /></div>
            <div className="preview-duration">00:28 <span>·</span> 9:16</div>
          </div>
          <div className="showcase-timeline"><span>YOUR STORY</span><i><b /><b /><b /><b /><b /><b /><b /></i><span>00:28</span></div>
          <div className="showcase-footer"><span><Icon name="spark" /> IDEAS, VOICE & VISUALS</span><span><i /> YOUR CREATIVE FLOW</span></div>
        </div>
        <div className="floating-card floating-ai"><span className="floating-icon"><Icon name="spark" /></span><span><strong>Idea found</strong><small>Ready for its close-up</small></span><i className="floating-check">✓</i></div>
        <div className="floating-card floating-voice"><span className="floating-wave">♫</span><span><strong>Voiceover</strong><small>Warm · Natural · Yours</small></span><span className="voice-bars"><i /><i /><i /><i /><i /><i /><i /></span></div>
        <span className="visual-cross cross-one">✳</span><span className="visual-cross cross-two">✦</span>
      </div>
    </section>

    <section className="splash-steps" aria-label="How ReelForge works">
      <div className="steps-intro"><span className="eyebrow">YOUR CREATIVE FLOW</span><strong>One idea. A whole lot of possibility.</strong></div>
      <div className="steps-list">{steps.map((step) => <div className="splash-step" key={step.number}><span className="step-icon"><Icon name={step.icon} /></span><span className="step-copy"><small>{step.number} / 03</small><strong>{step.label}</strong></span><Icon name="arrow" /></div>)}</div>
    </section>

    <footer className="splash-footer"><span>© 2026 REELFORGE STUDIO</span><span>YOUR IDEAS, IN MOTION.</span><Link href="/signup">Let’s make something <Icon name="arrow" /></Link></footer>
  </main>;
}
