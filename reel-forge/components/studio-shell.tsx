"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand";
import { Icon } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const navGroups = [
  {
    label: "WORKSPACE",
    items: [
      { href: "/dashboard", title: "Dashboard", icon: "grid" },
      { href: "/topics", title: "Topic Generator", icon: "spark", tag: "AI" },
      { href: "/create", title: "Reel Studio", icon: "film" },
      { href: "/editor", title: "Video Editor", icon: "video" },
    ],
  },
  {
    label: "PUBLISH & GROW",
    items: [
      { href: "/calendar", title: "Content Calendar", icon: "calendar" },
      { href: "/settings", title: "Settings & Analytics", icon: "chart" },
    ],
  },
];

const titles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/topics": "AI Topic Generator",
  "/create": "Reel Creation Studio",
  "/editor": "Video Editor",
  "/calendar": "Content Calendar",
  "/settings": "Settings & Analytics",
};

function subscribeToProfile(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("reelforge-profile-updated", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("reelforge-profile-updated", onStoreChange);
  };
}

function getProfileNameSnapshot() {
  try {
    const saved = localStorage.getItem("reelforge.profile");
    const profile = saved ? JSON.parse(saved) as { creatorName?: string } : null;
    return profile?.creatorName?.trim() || "Ateshama Seed";
  } catch {
    return "Ateshama Seed";
  }
}

function getServerProfileNameSnapshot() {
  return "Ateshama Seed";
}

export function StudioShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [profileName, setProfileName] = useState(getServerProfileNameSnapshot);

  useEffect(() => {
    const syncProfile = () => setProfileName(getProfileNameSnapshot());
    syncProfile();
    return subscribeToProfile(syncProfile);
  }, []);

  const profileInitials = profileName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "RF";

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function signOut() {
    setIsSigningOut(true);
    setNotice("");
    try {
      const { error } = await createSupabaseBrowserClient().auth.signOut();
      if (error) {
        setNotice(error.message);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not sign out.");
    } finally {
      setIsSigningOut(false);
    }
  }

  return <div className="studio-layout">
    <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
      <Link href="/dashboard" onClick={() => setMenuOpen(false)}><Logo /></Link>
      <button className="workspace-box" type="button" onClick={() => setNotice("Studio Sol workspace selected.")}>
        <span className="workspace-avatar">S</span><span className="workspace-label"><strong>Studio Sol</strong><small>Creator workspace</small></span><span className="sidebar-caret">⌄</span>
      </button>
      {navGroups.map((group) => <div key={group.label}>
        <div className={`nav-caption ${group.label !== "WORKSPACE" ? "spaced" : ""}`}>{group.label}</div>
        <nav className="sidebar-nav" aria-label={group.label}>
          {group.items.map((item) => <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className={`nav-link ${pathname === item.href ? "active" : ""}`} aria-current={pathname === item.href ? "page" : undefined}>
            <Icon name={item.icon} /><span>{item.title}</span>{item.tag && <span className="nav-tag">{item.tag}</span>}
          </Link>)}
        </nav>
      </div>)}
      <div className="sidebar-bottom">
        <div className="sidebar-promo"><div className="tiny-label">✦ &nbsp; REELFORGE PRO</div><h3>Make more. Go further.</h3><p>Unlock your full creative workflow with Pro.</p><button className="button button-red" onClick={() => setNotice("Plan options will be available soon.")}>Explore plans <Icon name="arrow" /></button></div>
        <div className="sidebar-profile"><span className="profile-avatar">{profileInitials}</span><span className="profile-copy"><strong>{profileName}</strong><small>Creator account</small><button className="profile-sign-out" type="button" onClick={signOut} disabled={isSigningOut}>{isSigningOut ? "Signing out..." : "Sign out"}</button></span><Link className="profile-more" href="/settings" aria-label="Open profile settings">···</Link></div>
      </div>
    </aside>
    <main className="studio-main">
      <header className="topbar">
        <button className="top-icon mobile-toggle" aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" /></button>
        <div className="breadcrumb"><span>Studio Sol</span><span>/</span><strong>{titles[pathname] ?? "Studio"}</strong></div>
        <div className="topbar-actions">
          <label className="search-box"><Icon name="search" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search anything..." aria-label="Search" /><kbd>⌘ K</kbd></label>
          <button className="top-icon" aria-label="Notifications" onClick={() => setNotice("You're all caught up.")}><Icon name="bell" /><i className="nav-notice" /></button>
          <Link className="profile-avatar" href="/settings" aria-label="Open account settings">{profileInitials}</Link>
        </div>
      </header>
      <div className="studio-content">{children}</div>
    </main>
    {notice && <div className="toast-wrap"><div className="toast" role="status">{notice}</div></div>}
  </div>;
}
