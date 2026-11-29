"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Icon, PanelHeading } from "@/components/ui";

type LocalDraft = {
  id: number;
  title: string;
  platform: string;
  date: string;
  time: string;
};

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function localDateLabel(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function subscribeToToday(onChange: () => void) {
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

function getTodaySnapshot() {
  return dateKey(new Date());
}

function getServerTodaySnapshot() {
  return "2025-01-01";
}

export function CalendarBoard() {
  const todayKey = useSyncExternalStore(subscribeToToday, getTodaySnapshot, getServerTodaySnapshot);
  const [anchorDateKey, setAnchorDateKey] = useState<string | null>(null);
  const [view, setView] = useState<"month" | "week">("month");
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<LocalDraft[]>([]);
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("TikTok");
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState("09:00");
  const anchorDate = new Date(`${anchorDateKey ?? todayKey}T12:00:00`);
  const plannedDate = date ?? todayKey;

  const monthStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const monthEnd = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0);
  const weekStart = new Date(anchorDate);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const monthLabel = view === "month"
    ? monthStart.toLocaleString("en-US", { month: "long", year: "numeric" })
    : `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;

  const cellCount = view === "week"
    ? 7
    : Math.ceil((monthStart.getDay() + monthEnd.getDate()) / 7) * 7;
  const firstDay = view === "week"
    ? weekStart
    : new Date(monthStart.getFullYear(), monthStart.getMonth(), 1 - monthStart.getDay());
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const cellDate = new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + index);
    const key = dateKey(cellDate);
    return {
      date: cellDate,
      key,
      muted: view === "month" && cellDate.getMonth() !== monthStart.getMonth(),
      today: key === todayKey,
      drafts: drafts.filter((draft) => draft.date === key),
    };
  });

  function moveCalendar(direction: -1 | 1) {
    const nextDate = view === "week"
      ? new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() + direction * 7)
      : new Date(anchorDate.getFullYear(), anchorDate.getMonth() + direction, Math.min(anchorDate.getDate(), new Date(anchorDate.getFullYear(), anchorDate.getMonth() + direction + 1, 0).getDate()));
    setAnchorDateKey(dateKey(nextDate));
  }

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setNotice("Enter a post title before saving the local draft.");
      return;
    }
    const selectedDate = new Date(`${plannedDate}T12:00:00`);
    setDrafts((existing) => [...existing, { id: Date.now(), title: trimmedTitle, platform, date: plannedDate, time }]);
    setAnchorDateKey(dateKey(selectedDate));
    setView("month");
    setNotice("Saved as a local draft in this page only. It has not been sent to or scheduled on any platform.");
    setTitle("");
    setShowForm(false);
  }

  const upcomingDrafts = [...drafts]
    .filter((draft) => draft.date >= todayKey)
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));

  return <>
    <div className="calendar-toolbar">
      <div className="month-title">
        <span>{monthLabel}</span>
        <div className="month-arrow">
          <button type="button" aria-label="Previous period" onClick={() => moveCalendar(-1)}>‹</button>
          <button type="button" aria-label="Next period" onClick={() => moveCalendar(1)}>›</button>
        </div>
      </div>
      <div className="page-actions">
        <div className="calendar-view-switch" aria-label="Calendar view">
          <button type="button" className={view === "month" ? "active" : ""} aria-pressed={view === "month"} onClick={() => setView("month")}>Month</button>
          <button type="button" className={view === "week" ? "active" : ""} aria-pressed={view === "week"} onClick={() => setView("week")}>Week</button>
        </div>
        <button type="button" className="button button-dark" onClick={() => setAnchorDateKey(null)}>Today</button>
        <button type="button" className="button button-red" onClick={() => { setShowForm((open) => !open); setNotice(""); }}>
          <Icon name="plus" /> {showForm ? "Close form" : "Schedule post"}
        </button>
      </div>
    </div>
    {notice && <p className="inline-notice" role="status">{notice}</p>}
    {showForm && <form className="card schedule-form" onSubmit={saveDraft}>
      <PanelHeading title="Create a local schedule draft" subtitle="This is a planning note only; publishing is not connected." />
      <div className="schedule-form-fields">
        <label className="field">Post title<input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Give this post a title" /></label>
        <label className="field">Platform<select value={platform} onChange={(event) => setPlatform(event.target.value)}><option>TikTok</option><option>Instagram</option><option>YouTube Shorts</option></select></label>
        <label className="field">Planned date<input type="date" min={todayKey} required value={plannedDate} onChange={(event) => setDate(event.target.value)} /></label>
        <label className="field">Planned time<input type="time" required value={time} onChange={(event) => setTime(event.target.value)} /></label>
      </div>
      <div className="schedule-form-footer"><span>Saved locally for this page session only.</span><button type="submit" className="button button-red">Save local draft</button></div>
    </form>}
    <section className="card calendar-card">
      <div className="calendar-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((weekday) => <div className="calendar-weekday" key={weekday}>{weekday}</div>)}
        {cells.map((cell) => <div className={`calendar-cell ${cell.muted ? "muted" : ""} ${cell.today ? "today" : ""}`} key={cell.key}>
          <span className="calendar-date">{cell.date.getDate()}</span>
          {cell.drafts.map((draft) => <div className={`calendar-event ${draft.platform === "Instagram" ? "purple" : draft.platform === "YouTube Shorts" ? "blue" : ""}`} key={draft.id} title={`${draft.title} · Local draft`}>
            {draft.title}
          </div>)}
        </div>)}
      </div>
      <div className="calendar-legend"><span><i /> Local planning draft · not published</span></div>
    </section>
    <section className="card calendar-upcoming">
      <PanelHeading title="Upcoming local drafts" subtitle="Planning notes stay in this page session; no accounts are connected." action={<span className="status-pill">{upcomingDrafts.length} drafts</span>} />
      {upcomingDrafts.length === 0
        ? <p className="calendar-empty">No local drafts yet. Use “Schedule post” to add one to your planning calendar.</p>
        : <div className="schedule-list">{upcomingDrafts.map((draft) => <div className="upcoming-row" key={draft.id}>
          <span className="date-block"><small>{localDateLabel(draft.date).split(",")[0]}</small><strong>{new Date(`${draft.date}T12:00:00`).getDate()}</strong></span>
          <span className="upcoming-copy"><strong>{draft.title}</strong><small>{draft.platform} · {localDateLabel(draft.date)} · {draft.time} · Local draft</small></span>
          <button type="button" className="button button-ghost" aria-label={`Remove ${draft.title}`} onClick={() => setDrafts((items) => items.filter((item) => item.id !== draft.id))}>Remove</button>
        </div>)}</div>}
    </section>
  </>;
}
