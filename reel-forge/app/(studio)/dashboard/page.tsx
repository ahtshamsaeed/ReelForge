import Link from "next/link";
import { connection } from "next/server";
import { Icon, PageHeader, PanelHeading, StatCard } from "@/components/ui";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type DashboardRow = Record<string, unknown>;

function asRows(value: unknown): DashboardRow[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (row): row is DashboardRow =>
      typeof row === "object" && row !== null && !Array.isArray(row),
  );
}

function rowTitle(row: DashboardRow, fallback: string) {
  for (const key of ["title", "topic", "name", "idea", "hook", "caption"]) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return fallback;
}

function rowStatus(row: DashboardRow) {
  const status = row.status;
  return typeof status === "string" && status.trim() ? status.trim() : null;
}

function rowKey(row: DashboardRow, index: number, title: string) {
  const id = row.id;
  return typeof id === "string" || typeof id === "number" ? String(id) : `${index}-${title}`;
}

export default async function DashboardPage() {
  await connection();
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());
  const supabase = await createSupabaseServerClient();
  const [topicsResult, reelsResult] = await Promise.all([
    supabase.from("topics").select("*", { count: "exact" }).limit(5),
    supabase.from("reels").select("*", { count: "exact" }).limit(5),
  ]);
  const topics = asRows(topicsResult.data);
  const reels = asRows(reelsResult.data);
  const hasQueryErrors = Boolean(topicsResult.error || reelsResult.error);

  return <>
    <PageHeader eyebrow={today.toUpperCase()} title="Your creator dashboard" subtitle="Your account-scoped topics and reels, protected by your Supabase RLS policies." number="02 / 07">
      <Link href="/create" className="button button-red"><Icon name="plus" /> Create new reel</Link>
    </PageHeader>
    <section className="welcome-banner">
      <div className="welcome-content">
        <span className="eyebrow">YOUR CREATOR STUDIO</span>
        <h1>Ideas into impact.<br /><span className="red-text">One reel at a time.</span></h1>
        <p>Find a topic, shape your script, and build your next story.</p>
        <Link className="button button-red" href="/topics"><Icon name="spark" /> Find your next idea</Link>
      </div>
      <div className="welcome-meta">
        <strong>SERVICE STATUS</strong>
        <span>{hasQueryErrors ? "Supabase data unavailable" : "Supabase connected"}</span>
        <Link href="/settings" className="status-pill">View integrations</Link>
      </div>
    </section>
    <section className="stat-grid" aria-label="Dashboard metrics">
      <StatCard label="Tasks completed today" value="—" change="Not connected" note="Worker activity remains local" icon="check" />
      <StatCard label="Topics saved" value={topicsResult.error ? "—" : String(topicsResult.count ?? 0)} change="RLS filtered" note="From your Supabase topics table" icon="spark" />
      <StatCard label="Reels saved" value={reelsResult.error ? "—" : String(reelsResult.count ?? 0)} change="RLS filtered" note="From your Supabase reels table" icon="film" />
      <StatCard label="Reels published" value="—" change="Not connected" note="Publishing integration is not active" icon="video" />
    </section>
    <div className="dashboard-grid">
      <section className="card">
        <PanelHeading title="Performance" subtitle="Live metrics will appear when analytics are connected." />
        <div className="dashboard-empty">
          <Icon name="chart" />
          <strong>Analytics data unavailable</strong>
          <p>No performance data has been loaded. Connect an authorized analytics source to see views and engagement.</p>
        </div>
      </section>
      <section className="card">
        <PanelHeading title="Daily creation target" subtitle="Default workflow target" />
        <div className="progress-wrap dashboard-target">
          <div className="progress-ring"><strong>2</strong></div>
          <div className="progress-copy">
            <strong>2 reels per day</strong>
            <p>This is the default target, not a progress report.</p>
            <Link href="/settings" className="button button-dark">Configure targets</Link>
          </div>
        </div>
        <PanelHeading title="Topics in your library" />
        {topicsResult.error
          ? <p className="dashboard-query-error">Could not load topics: {topicsResult.error.message}</p>
          : topics.length > 0
            ? <ul className="dashboard-data-list">{topics.map((row, index) => {
              const title = rowTitle(row, `Topic ${index + 1}`);
              return <li key={rowKey(row, index, title)}><span>{title}</span>{rowStatus(row) && <small>{rowStatus(row)}</small>}</li>;
            })}</ul>
            : <div className="dashboard-empty dashboard-empty-compact"><p>No topics are available to this account yet.</p></div>}
      </section>
    </div>
    <div className="dashboard-lower">
      <section className="card">
        <PanelHeading title="Saved reels" subtitle="Reels visible under your current RLS policies." action={<Link className="button button-ghost" href="/editor">Open editor <Icon name="arrow" /></Link>} />
        {reelsResult.error
          ? <p className="dashboard-query-error">Could not load reels: {reelsResult.error.message}</p>
          : reels.length > 0
            ? <ul className="dashboard-data-list">{reels.map((row, index) => {
              const title = rowTitle(row, `Reel ${index + 1}`);
              return <li key={rowKey(row, index, title)}><span>{title}</span>{rowStatus(row) && <small>{rowStatus(row)}</small>}</li>;
            })}</ul>
            : <div className="dashboard-empty dashboard-empty-compact"><Icon name="film" /><p>No reels are available to this account yet.</p></div>}
      </section>
      <section className="card">
        <PanelHeading title="Upcoming schedule" subtitle="Your next scheduled posts." action={<Link className="button button-ghost" href="/calendar">Open calendar <Icon name="arrow" /></Link>} />
        <div className="dashboard-empty dashboard-empty-compact">
          <Icon name="calendar" />
          <p>Schedule data is not stored in the connected Supabase tables yet.</p>
        </div>
      </section>
    </div>
  </>;
}
