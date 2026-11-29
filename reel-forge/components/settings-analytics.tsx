"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Icon, PanelHeading } from "@/components/ui";

const profileStorageKey = "reelforge.profile";

type LocalProfile = {
  creatorName: string;
  email: string;
  timezone: string;
  defaultPlatform: string;
};

const emptyProfile: LocalProfile = {
  creatorName: "",
  email: "",
  timezone: "UTC",
  defaultPlatform: "TikTok",
};

function subscribeToProfile(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("reelforge-profile-updated", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("reelforge-profile-updated", onStoreChange);
  };
}

function getProfileSnapshot(): string {
  try {
    const saved = localStorage.getItem(profileStorageKey);
    return saved ?? JSON.stringify(emptyProfile);
  } catch {
    return JSON.stringify(emptyProfile);
  }
}

function getServerProfileSnapshot(): string {
  return JSON.stringify(emptyProfile);
}

const sections = [
  { id: "analytics-overview", label: "Analytics" },
  { id: "account-settings", label: "Account settings" },
  { id: "connected-services", label: "Connected services" },
];

export function SettingsTabs() {
  const [active, setActive] = useState(sections[0].id);
  return <nav className="settings-tabs" aria-label="Settings sections">
    {sections.map((section) => <a
      key={section.id}
      href={`#${section.id}`}
      className={active === section.id ? "active" : ""}
      aria-current={active === section.id ? "location" : undefined}
      onClick={() => setActive(section.id)}
    >{section.label}</a>)}
  </nav>;
}

export function SettingsAnalytics() {
  const profileSnapshot = useSyncExternalStore(subscribeToProfile, getProfileSnapshot, getServerProfileSnapshot);
  const profile = { ...emptyProfile, ...JSON.parse(profileSnapshot) } as LocalProfile;
  const [notice, setNotice] = useState("");

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const trimmedName = String(formData.get("creatorName") ?? "").trim();
    const trimmedEmail = String(formData.get("email") ?? "").trim();
    const timezone = String(formData.get("timezone") ?? "UTC");
    const defaultPlatform = String(formData.get("defaultPlatform") ?? "TikTok");
    if (trimmedName.length < 2) {
      setNotice("Enter a creator name with at least 2 characters.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setNotice("Enter a valid email address.");
      return;
    }
    const profile: LocalProfile = {
      creatorName: trimmedName,
      email: trimmedEmail,
      timezone,
      defaultPlatform,
    };
    try {
      localStorage.setItem(profileStorageKey, JSON.stringify(profile));
      window.dispatchEvent(new CustomEvent("reelforge-profile-updated", { detail: profile }));
      setNotice("Profile updated and saved on this device.");
    } catch {
      setNotice("Your browser blocked local profile storage.");
    }
  }

  return <div className="settings-sections">
    <section id="analytics-overview" className="card settings-empty">
      <PanelHeading title="Analytics overview" subtitle="Performance data will appear when a connected publishing account provides it." />
      <div className="settings-empty-content">
        <span className="settings-empty-icon"><Icon name="chart" /></span>
        <div>
          <strong>No analytics source connected</strong>
          <p>Views, engagement, audience growth, and publishing totals are unavailable. ReelForge does not have platform analytics credentials connected, so no sample figures are shown.</p>
        </div>
      </div>
    </section>

    <section id="account-settings" className="card settings-account">
      <PanelHeading title="Account settings" subtitle="Update your creator name and contact email. Preferences are saved locally on this device." />
      <form className="settings-form" onSubmit={saveProfile}>
        <label className="field">Creator name<input name="creatorName" maxLength={60} defaultValue={profile.creatorName} placeholder="Your display name" /></label>
        <label className="field">Contact email<input name="email" type="email" maxLength={254} defaultValue={profile.email} placeholder="you@example.com" /></label>
        <label className="field">Timezone<input name="timezone" defaultValue={profile.timezone} /></label>
        <label className="field">Default platform<select name="defaultPlatform" defaultValue={profile.defaultPlatform}><option>TikTok</option><option>Instagram</option><option>YouTube Shorts</option></select></label>
        <div className="settings-form-footer full"><span>Saved in local browser storage. No account service is contacted.</span><button className="button button-dark" type="submit">Save profile</button></div>
      </form>
      {notice && <p className="inline-notice settings-notice" role="status">{notice}</p>}
    </section>

    <section id="connected-services" className="card settings-connections">
      <PanelHeading title="Connected services" subtitle="Service availability has not been verified. Configure integrations through the FastAPI backend." />
      <div className="connection-list">
        <Connection title="FastAPI backend" detail="Authentication, project storage, publishing, and analytics" />
        <Connection title="Ollama" detail="Local AI topic and script generation" />
        <Connection title="Piper TTS" detail="Local voice narration" />
        <Connection title="FFmpeg" detail="Video rendering and export" />
        <Connection title="SQLite" detail="Local project data storage" />
      </div>
      <p className="connection-note">Connection status is unverified until health checks and backend integration are implemented.</p>
    </section>
  </div>;
}

function Connection({ title, detail }: { title: string; detail: string }) {
  return <div className="connection-row">
    <span className="platform-icon"><Icon name="layers" /></span>
    <span className="connection-copy"><strong>{title}</strong><small>{detail}</small></span>
    <span className="status-pill">Not verified</span>
  </div>;
}
