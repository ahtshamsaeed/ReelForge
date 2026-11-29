"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Icon, PanelHeading } from "@/components/ui";

type Niche = "Dark Psychology" | "Human Physiology" | "Custom niche";
type TopicIdea = { id: string; title: string; description: string; niche: Niche };
type ScriptDraft = { hook: string; body: string; cta: string };

const exampleIdeas: TopicIdea[] = [
  { id: "fear-and-choice", title: "Fear, uncertainty, and everyday choices", description: "An educational angle on how people respond when outcomes feel uncertain.", niche: "Dark Psychology" },
  { id: "social-influence", title: "How social influence shapes first impressions", description: "Explore common social cues without presenting them as mind-reading tricks.", niche: "Dark Psychology" },
  { id: "boundaries", title: "The psychology of setting personal boundaries", description: "A balanced discussion of communication, consent, and personal limits.", niche: "Dark Psychology" },
  { id: "stress-response", title: "What happens during the body's stress response", description: "A physiology explainer that should be checked against reliable medical sources.", niche: "Human Physiology" },
  { id: "sleep-and-focus", title: "How sleep can affect attention and focus", description: "A general wellness topic; avoid diagnosis or one-size-fits-all health claims.", niche: "Human Physiology" },
  { id: "breathing", title: "Why breathing changes during intense moments", description: "Explain the basics carefully and distinguish general information from medical advice.", niche: "Human Physiology" },
];

const emptyDraft: ScriptDraft = { hook: "", body: "", cta: "" };
const scriptTransferPrefix = "reelforge.topic-script.";

function createWorkflowHref(topic: string, platform: string, scriptId?: string) {
  const params = new URLSearchParams({ topic, platform });
  if (scriptId) params.set("scriptId", scriptId);
  return `/create?${params.toString()}`;
}

export function TopicWorkbench() {
  const [ideas, setIdeas] = useState(exampleIdeas);
  const [niche, setNiche] = useState<Niche>("Dark Psychology");
  const [customNiche, setCustomNiche] = useState("");
  const [customTopic, setCustomTopic] = useState("");
  const [platform, setPlatform] = useState("TikTok");
  const [style, setStyle] = useState("Educational");
  const [tone, setTone] = useState("Curious & clear");
  const [search, setSearch] = useState("");
  const [nicheFilter, setNicheFilter] = useState("All");
  const [listMode, setListMode] = useState<"all" | "saved">("all");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customWorkflow, setCustomWorkflow] = useState(false);
  const [scriptTopicId, setScriptTopicId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ScriptDraft>>({});
  const [savedDraftIds, setSavedDraftIds] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  const filteredIdeas = useMemo(() => ideas.filter((idea) => {
    const matchesSearch = `${idea.title} ${idea.description}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesNiche = nicheFilter === "All" || idea.niche === nicheFilter;
    const matchesList = listMode === "all" || savedIds.includes(idea.id);
    return matchesSearch && matchesNiche && matchesList;
  }), [ideas, listMode, nicheFilter, savedIds, search]);

  const activeScriptIdea = ideas.find((idea) => idea.id === scriptTopicId);
  const script = scriptTopicId ? drafts[scriptTopicId] ?? emptyDraft : emptyDraft;
  const wordCount = [script.hook, script.body, script.cta]
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const estimatedSeconds = wordCount > 0 ? Math.ceil(wordCount / 2.5) : 0;
  const canContinue = Boolean(activeScriptIdea && script.hook.trim() && script.body.trim() && script.cta.trim());
  const canStartWorkflow = customWorkflow ? selectedIds.length > 0 : selectedIds.length === 2;
  const selectedTopic = ideas.find((idea) => selectedIds.includes(idea.id));

  function requestGeneration() {
    setNotice("Ollama/FastAPI is not connected. No topics were generated.");
  }

  function addCustomTopic() {
    const title = customTopic.trim();
    if (title.length < 3) {
      setNotice("Enter a topic with at least 3 characters.");
      return;
    }
    if (ideas.some((idea) => idea.title.trim().toLowerCase() === title.toLowerCase())) {
      setNotice("That topic is already in your list.");
      return;
    }

    const topicNiche = niche === "Custom niche" ? customNiche.trim() || "Custom niche" : niche;
    const newIdea: TopicIdea = {
      id: `custom-${Date.now()}`,
      title,
      description: "Added manually by you. No AI-generated claims are attached.",
      niche: topicNiche === "Human Physiology" ? "Human Physiology" : topicNiche === "Dark Psychology" ? "Dark Psychology" : "Custom niche",
    };
    setIdeas((current) => [...current, newIdea]);
    setCustomTopic("");
    setNicheFilter("All");
    setListMode("all");
    setNotice("Your custom topic was added to this page session.");
  }

  function toggleSelection(id: string) {
    if (selectedIds.includes(id)) {
      setSelectedIds((current) => current.filter((value) => value !== id));
      setNotice("");
      return;
    }
    if (!customWorkflow && selectedIds.length >= 2) {
      setNotice("The standard daily workflow selects exactly two topics. Enable custom workflow to select more.");
      return;
    }
    setSelectedIds((current) => [...current, id]);
    setNotice("");
  }

  function toggleSaved(id: string) {
    const isSaved = savedIds.includes(id);
    setSavedIds((current) => isSaved ? current.filter((value) => value !== id) : [...current, id]);
    setNotice(isSaved ? "Topic removed from this session's saved list." : "Topic saved for this page session; it is not synced to the backend.");
  }

  function openScript(idea: TopicIdea) {
    setScriptTopicId(idea.id);
    setNotice("");
  }

  function updateScript(field: keyof ScriptDraft, value: string) {
    if (!scriptTopicId) return;
    setDrafts((current) => ({
      ...current,
      [scriptTopicId]: { ...(current[scriptTopicId] ?? emptyDraft), [field]: value },
    }));
    setSavedDraftIds((current) => current.filter((id) => id !== scriptTopicId));
  }

  function saveDraft() {
    if (!scriptTopicId || !Object.values(script).some((value) => value.trim())) {
      setNotice("Write at least one script section before saving a draft.");
      return;
    }
    setSavedDraftIds((current) => current.includes(scriptTopicId) ? current : [...current, scriptTopicId]);
    setNotice("Draft kept in this page session only. Backend draft storage is not connected.");
  }

  function requestScriptGeneration(section?: string) {
    setNotice(`Ollama/FastAPI is not connected. No${section ? ` ${section}` : ""} text was generated.`);
  }

  function transferScript(id: string, draft: ScriptDraft) {
    const text = [draft.hook, draft.body, draft.cta].filter((section) => section.trim()).join("\n\n");
    if (!text) return true;
    try {
      sessionStorage.setItem(`${scriptTransferPrefix}${id}`, text);
      return true;
    } catch (error) {
      const reason = error instanceof Error ? ` ${error.message}` : "";
      setNotice(`Browser storage blocked this script from being passed to Reel Studio.${reason}`);
      return false;
    }
  }

  return <>
    <div className="topic-layout">
      <section className="card topic-form">
        <h2>Find your next topic.</h2>
        <p>Choose a niche and shape the brief. Topic generation stays unavailable until Ollama is connected through FastAPI.</p>
        <div className="topic-fields">
          <label className="field">Niche
            <select value={niche} onChange={(event) => setNiche(event.target.value as Niche)}>
              <option>Dark Psychology</option>
              <option>Human Physiology</option>
              <option>Custom niche</option>
            </select>
          </label>
          <label className="field">Platform
            <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option>TikTok</option><option>Instagram Reels</option><option>YouTube Shorts</option>
            </select>
          </label>
        </div>
        {niche === "Custom niche" && <label className="field topic-extra-field">Custom niche<input value={customNiche} onChange={(event) => setCustomNiche(event.target.value)} placeholder="e.g. mindful living" /></label>}
        <div className="topic-controls">
          <label className="field">Content style
            <select value={style} onChange={(event) => setStyle(event.target.value)}>
              <option>Educational</option><option>Storytelling</option><option>Motivational</option><option>Behind the scenes</option>
            </select>
          </label>
          <label className="field">Tone
            <select value={tone} onChange={(event) => setTone(event.target.value)}>
              <option>Curious & clear</option><option>Warm & personal</option><option>Bold & direct</option><option>Calm & thoughtful</option>
            </select>
          </label>
        </div>
        <div className="daily-topic-target"><Icon name="spark" /><span><strong>Daily target: 10 topics</strong><small>Generation is pending the Ollama/FastAPI connection.</small></span></div>
        <button type="button" className="button button-red topic-generate" onClick={requestGeneration}><Icon name="spark" /> Generate 10 topics <Icon name="arrow" /></button>
        <div className="custom-topic-entry">
          <label className="field" htmlFor="custom-topic">Add your own topic<input id="custom-topic" value={customTopic} onChange={(event) => setCustomTopic(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomTopic(); } }} placeholder="Write a topic idea" /></label>
          <button type="button" className="button button-dark" onClick={addCustomTopic}>Add topic</button>
        </div>
      </section>
      <aside className="card topic-aside">
        <PanelHeading title="Service status" subtitle="Generation is not simulated." />
        <div className="model-status"><span>Ollama</span><strong>Not connected</strong></div>
        <div className="model-status"><span>FastAPI</span><strong>Contract pending</strong></div>
        <div className="model-status"><span>Potential score</span><strong>Not available</strong></div>
        <p className="model-note">Examples are clearly labeled and are not generated or scored. Health-related scripts should be checked against reliable sources.</p>
      </aside>
    </div>

    <div className="idea-heading topic-list-heading">
      <div>
        <h2>Topic workspace <span className="chip">{filteredIdeas.length} shown</span></h2>
        <p>Examples are illustrative only; saved topics last for this page session.</p>
      </div>
      <div className="topic-search-controls">
        <label className="field">Search topics<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title or description" /></label>
        <label className="field">Niche filter
          <select value={nicheFilter} onChange={(event) => setNicheFilter(event.target.value)}>
            <option>All</option><option>Dark Psychology</option><option>Human Physiology</option>
          </select>
        </label>
        <div className="topic-list-tabs" role="group" aria-label="Topic list">
          <button type="button" className={listMode === "all" ? "active" : ""} onClick={() => setListMode("all")}>All topics</button>
          <button type="button" className={listMode === "saved" ? "active" : ""} onClick={() => setListMode("saved")}>Saved ({savedIds.length})</button>
        </div>
      </div>
    </div>

    <div className="topic-workflow-bar">
      <label className="check-label"><input type="checkbox" checked={customWorkflow} onChange={(event) => {
        setCustomWorkflow(event.target.checked);
        if (!event.target.checked && selectedIds.length > 2) setSelectedIds((current) => current.slice(0, 2));
      }} /> Custom workflow</label>
      <span>{customWorkflow ? `${selectedIds.length} selected` : `${selectedIds.length} / 2 selected for the standard daily workflow`}</span>
      {canStartWorkflow && selectedTopic
        ? <Link href={createWorkflowHref(selectedTopic.title, platform, drafts[selectedTopic.id] && Object.values(drafts[selectedTopic.id]).some((section) => section.trim()) ? selectedTopic.id : undefined)} className="button button-red" onClick={(event) => {
          const draft = drafts[selectedTopic.id];
          if (draft && Object.values(draft).some((section) => section.trim()) && !transferScript(selectedTopic.id, draft)) event.preventDefault();
        }}>Continue with selection <Icon name="arrow" /></Link>
        : <button type="button" className="button button-red" disabled>{customWorkflow ? "Select at least one topic" : "Select exactly two topics"}</button>}
    </div>

    {notice && <p className="inline-notice" role="status" aria-live="polite">{notice}</p>}
    {filteredIdeas.length > 0
      ? <div className="idea-list">{filteredIdeas.map((idea) => <article className="idea-row" key={idea.id}>
        <input className="idea-check" type="checkbox" checked={selectedIds.includes(idea.id)} onChange={() => toggleSelection(idea.id)} aria-label={`Select ${idea.title}`} />
        <div className="idea-body">
          <span className="idea-title">{idea.title}</span>
          <p className="idea-hook">{idea.description}</p>
          <div className="idea-meta"><span className="chip">{idea.niche}</span><span className="chip">Example / user-entered</span><span className="chip">Potential score unavailable</span></div>
        </div>
        <div className="idea-actions">
          <button type="button" className="icon-action" aria-label={`${savedIds.includes(idea.id) ? "Unsave" : "Save"} ${idea.title}`} aria-pressed={savedIds.includes(idea.id)} onClick={() => toggleSaved(idea.id)}><Icon name="heart" /></button>
          <button type="button" className="button button-dark" onClick={() => openScript(idea)}>Write script</button>
        </div>
      </article>)}</div>
      : <div className="card topic-empty"><strong>{listMode === "saved" ? "No saved topics in this session." : "No topics match your filters."}</strong><p>Try a different search or add your own topic above.</p></div>}

    {activeScriptIdea && <section className="card script-editor" aria-labelledby="script-editor-title">
      <PanelHeading title={`Script editor · ${activeScriptIdea.title}`} subtitle="Write or edit each section. AI generation remains disabled until Ollama is connected." action={<button type="button" className="icon-action" aria-label="Close script editor" onClick={() => setScriptTopicId(null)}><Icon name="close" /></button>} />
      <div className="script-safety-note">Keep claims responsible and fact-check health or psychology information before publishing.</div>
      <div className="script-section">
        <label className="field" htmlFor="script-hook">Hook<textarea id="script-hook" maxLength={1500} value={script.hook} onChange={(event) => updateScript("hook", event.target.value)} placeholder="Write a clear, compelling opening..." /></label>
        <button type="button" className="button button-dark" onClick={() => requestScriptGeneration("hook")}>Regenerate hook</button>
      </div>
      <div className="script-section">
        <label className="field" htmlFor="script-body">Main body<textarea id="script-body" maxLength={1500} value={script.body} onChange={(event) => updateScript("body", event.target.value)} placeholder="Develop the idea with accurate, well-structured narration..." /></label>
        <button type="button" className="button button-dark" onClick={() => requestScriptGeneration("body")}>Regenerate body</button>
      </div>
      <div className="script-section">
        <label className="field" htmlFor="script-cta">Call to action<textarea id="script-cta" maxLength={1500} value={script.cta} onChange={(event) => updateScript("cta", event.target.value)} placeholder="End with a relevant question or invitation..." /></label>
        <button type="button" className="button button-dark" onClick={() => requestScriptGeneration("CTA")}>Regenerate CTA</button>
      </div>
      <div className="script-footer">
        <span>{wordCount} words · about {estimatedSeconds} sec narration</span>
        {savedDraftIds.includes(activeScriptIdea.id) && <span className="status-pill">Saved in this session</span>}
        <div className="page-actions">
          <button type="button" className="button button-dark" onClick={saveDraft}>Save draft</button>
          {canContinue
            ? <Link href={createWorkflowHref(activeScriptIdea.title, platform, activeScriptIdea.id)} className="button button-red" onClick={(event) => {
              if (!transferScript(activeScriptIdea.id, script)) event.preventDefault();
            }}>Continue to Reel Studio <Icon name="arrow" /></Link>
            : <button type="button" className="button button-red" disabled>Complete all sections to continue</button>}
        </div>
      </div>
      {notice && <p className="inline-notice" role="status" aria-live="polite">{notice}</p>}
    </section>}
  </>;
}
