"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useEffect } from "react";
import Link from "next/link";
import { Icon, PanelHeading } from "@/components/ui";
import { activateTemplate, createTemplate, getTemplates, restoreDefaultTemplate, saveTemplate as updateApiTemplate, type ApiTemplateLibrary, type ApiTemplateRecord } from "@/lib/reelforge-api";

const templateStorageKey = "reelforge.automation-templates.v1";
const reelStyleStorageKey = "reelforge.default-reel-style.v1";

type AutomationTemplate = {
  id: string;
  name: string;
  niche: string;
  subtopics: string;
  language: string;
  audience: string;
  tone: string;
  dailyTarget: number;
  duration: number;
  format: string;
  duplicateWindowDays: number;
  visualStyle: string;
  brandMode: string;
  brandText: string;
  brandPosition: string;
  watermark: boolean;
  introEnabled: boolean;
  outroEnabled: boolean;
  transitionStyle: string;
  voice: string;
  speechSpeed: number;
  voiceVolume: number;
  musicMood: string;
  musicVolume: number;
  fadeIn: boolean;
  fadeOut: boolean;
  captionsEnabled: boolean;
  captionStyle: string;
  captionFont: string;
  captionSize: number;
  captionColor: string;
  highlightColor: string;
  captionPosition: string;
  captionLines: number;
  resolution: string;
  automationEnabled: boolean;
  automationMode: string;
  startTime: string;
  completionDeadline: string;
  timezone: string;
  retries: number;
  autoExport: boolean;
  inAppNotifications: boolean;
  emailNotifications: boolean;
  publishingApproval: boolean;
};

type TemplateLibrary = { activeId: string; templates: AutomationTemplate[] };

const defaultTemplate: AutomationTemplate = {
  id: "default",
  name: "My default template",
  niche: "Dark Psychology × Human Physiology",
  subtopics: "",
  language: "English",
  audience: "Curious adults interested in psychology and wellness",
  tone: "Curious & clear",
  dailyTarget: 2,
  duration: 65,
  format: "9:16",
  duplicateWindowDays: 30,
  visualStyle: "Cinematic",
  brandMode: "none",
  brandText: "",
  brandPosition: "Bottom right",
  watermark: false,
  introEnabled: true,
  outroEnabled: true,
  transitionStyle: "Crossfade",
  voice: "Marcus",
  speechSpeed: 1,
  voiceVolume: 82,
  musicMood: "Cinematic",
  musicVolume: 18,
  fadeIn: false,
  fadeOut: false,
  captionsEnabled: true,
  captionStyle: "cinematic",
  captionFont: "inter",
  captionSize: 28,
  captionColor: "#ffffff",
  highlightColor: "#ffe554",
  captionPosition: "Lower third",
  captionLines: 2,
  resolution: "1080p",
  automationEnabled: false,
  automationMode: "generate",
  startTime: "08:00",
  completionDeadline: "16:00",
  timezone: "UTC",
  retries: 2,
  autoExport: true,
  inAppNotifications: true,
  emailNotifications: false,
  publishingApproval: true,
};

const defaultLibrary: TemplateLibrary = { activeId: defaultTemplate.id, templates: [defaultTemplate] };
const defaultLibrarySnapshot = JSON.stringify(defaultLibrary);

function subscribeToTemplates(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("reelforge-templates-updated", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("reelforge-templates-updated", onChange);
  };
}

function getTemplatesSnapshot() {
  try {
    return localStorage.getItem(templateStorageKey) ?? defaultLibrarySnapshot;
  } catch {
    return defaultLibrarySnapshot;
  }
}

function getServerTemplatesSnapshot() {
  return defaultLibrarySnapshot;
}

function parseLibrary(snapshot: string): TemplateLibrary {
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (!parsed || typeof parsed !== "object" || !("templates" in parsed) || !Array.isArray(parsed.templates)) {
      return defaultLibrary;
    }
    const library = parsed as TemplateLibrary;
    const templates = library.templates.filter((template): template is AutomationTemplate =>
      Boolean(template) && typeof template === "object" && typeof template.id === "string" && typeof template.name === "string",
    );
    if (!templates.length) return defaultLibrary;
    return { activeId: templates.some((template) => template.id === library.activeId) ? library.activeId : templates[0].id, templates };
  } catch {
    return defaultLibrary;
  }
}

function fromApiTemplate(record: ApiTemplateRecord): AutomationTemplate {
  return { ...record.config, id: record.id, name: record.name } as AutomationTemplate;
}

function fromApiLibrary(response: ApiTemplateLibrary): TemplateLibrary {
  const templates = response.items.map(fromApiTemplate);
  return {
    activeId: templates.some((template) => template.id === response.active_id)
      ? response.active_id
      : templates[0]?.id ?? defaultTemplate.id,
    templates: templates.length ? templates : [defaultTemplate],
  };
}

function toTemplate(formData: FormData, previous: AutomationTemplate): AutomationTemplate | string {
  const name = String(formData.get("name") ?? "").trim();
  const audience = String(formData.get("audience") ?? "").trim();
  if (name.length < 2) return "Template name must be at least 2 characters.";
  if (audience.length < 3) return "Describe the intended audience before saving.";
  const speechSpeed = Number(formData.get("speechSpeed") ?? previous.speechSpeed);
  if (!Number.isFinite(speechSpeed) || speechSpeed < 0.75 || speechSpeed > 1.25) return "Speech speed must be between 0.75× and 1.25×.";
  const voiceVolume = Number(formData.get("voiceVolume") ?? previous.voiceVolume);
  const musicVolume = Number(formData.get("musicVolume") ?? previous.musicVolume);
  const captionSize = Number(formData.get("captionSize") ?? previous.captionSize);
  const duplicateWindowDays = Number(formData.get("duplicateWindowDays") ?? previous.duplicateWindowDays);
  if (![voiceVolume, musicVolume].every((volume) => Number.isFinite(volume) && volume >= 0 && volume <= 100)) return "Voice and music volumes must be between 0% and 100%.";
  if (!Number.isFinite(captionSize) || captionSize < 14 || captionSize > 42) return "Caption size must be between 14px and 42px.";
  if (!Number.isInteger(duplicateWindowDays) || duplicateWindowDays < 7 || duplicateWindowDays > 90) return "Topic duplicate prevention must be between 7 and 90 days.";
  const timezone = String(formData.get("timezone") ?? previous.timezone).trim();
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone }).format(new Date());
  } catch {
    return "Enter a valid time zone, such as UTC or America/New_York.";
  }

  return {
    ...previous,
    name,
    niche: String(formData.get("niche") ?? previous.niche),
    subtopics: String(formData.get("subtopics") ?? ""),
    language: "English",
    audience,
    tone: String(formData.get("tone") ?? previous.tone),
    dailyTarget: 2,
    duration: 65,
    format: "9:16",
    duplicateWindowDays,
    visualStyle: String(formData.get("visualStyle") ?? previous.visualStyle),
    brandMode: String(formData.get("brandMode") ?? previous.brandMode),
    brandText: String(formData.get("brandText") ?? ""),
    brandPosition: String(formData.get("brandPosition") ?? previous.brandPosition),
    watermark: formData.get("watermark") === "on",
    introEnabled: formData.get("introEnabled") === "on",
    outroEnabled: formData.get("outroEnabled") === "on",
    transitionStyle: String(formData.get("transitionStyle") ?? previous.transitionStyle),
    voice: String(formData.get("voice") ?? previous.voice),
    speechSpeed,
    voiceVolume,
    musicMood: String(formData.get("musicMood") ?? previous.musicMood),
    musicVolume,
    fadeIn: formData.get("fadeIn") === "on",
    fadeOut: formData.get("fadeOut") === "on",
    captionsEnabled: formData.get("captionsEnabled") === "on",
    captionStyle: String(formData.get("captionStyle") ?? previous.captionStyle),
    captionFont: String(formData.get("captionFont") ?? previous.captionFont),
    captionSize,
    captionColor: String(formData.get("captionColor") ?? previous.captionColor),
    highlightColor: String(formData.get("highlightColor") ?? previous.highlightColor),
    captionPosition: String(formData.get("captionPosition") ?? previous.captionPosition),
    captionLines: Number(formData.get("captionLines") ?? previous.captionLines),
    resolution: String(formData.get("resolution") ?? previous.resolution),
    automationEnabled: formData.get("automationEnabled") === "on",
    automationMode: String(formData.get("automationMode") ?? previous.automationMode),
    startTime: String(formData.get("startTime") ?? previous.startTime),
    completionDeadline: String(formData.get("completionDeadline") ?? previous.completionDeadline),
    timezone,
    retries: Number(formData.get("retries") ?? previous.retries),
    autoExport: formData.get("autoExport") === "on",
    inAppNotifications: formData.get("inAppNotifications") === "on",
    emailNotifications: formData.get("emailNotifications") === "on",
    publishingApproval: formData.get("publishingApproval") === "on",
  };
}

function persistTemplateLibrary(library: TemplateLibrary, template: AutomationTemplate) {
  localStorage.setItem(templateStorageKey, JSON.stringify(library));
  const previousStyle = localStorage.getItem(reelStyleStorageKey);
  let style: Record<string, unknown> = {};
  if (previousStyle) {
    try {
      const parsed: unknown = JSON.parse(previousStyle);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) style = parsed as Record<string, unknown>;
    } catch {
      style = {};
    }
  }
  localStorage.setItem(reelStyleStorageKey, JSON.stringify({
    ...style,
    duration: 65,
    format: "9:16",
    brandMode: template.brandMode,
    brandText: template.brandText,
    brandPosition: template.brandPosition,
    watermark: template.watermark,
    voice: template.voice,
    pace: template.speechSpeed,
    voiceVolume: template.voiceVolume,
    musicVolume: template.musicVolume,
    fadeIn: template.fadeIn,
    fadeOut: template.fadeOut,
    musicMood: template.musicMood,
    captionsEnabled: template.captionsEnabled,
    captionStyle: template.captionStyle,
    captionFont: template.captionFont,
    captionSize: template.captionSize,
    captionColor: template.captionColor,
    highlightColor: template.highlightColor,
    captionPosition: template.captionPosition,
    captionLines: template.captionLines,
    visualStyle: template.visualStyle,
    resolution: template.resolution,
    autoGenerateVoice: true,
    autoGenerateCaptions: true,
    autoMatchMusic: true,
  }));
  window.dispatchEvent(new Event("reelforge-templates-updated"));
  window.dispatchEvent(new Event("reelforge-style-updated"));
}

export function AutomationSetup() {
  const formRef = useRef<HTMLFormElement>(null);
  const snapshot = useSyncExternalStore(subscribeToTemplates, getTemplatesSnapshot, getServerTemplatesSnapshot);
  const library = parseLibrary(snapshot);
  const active = library.templates.find((template) => template.id === library.activeId) ?? defaultTemplate;
  const [notice, setNotice] = useState("");
  const [tested, setTested] = useState(false);
  const [backendStatus, setBackendStatus] = useState<"checking" | "connected" | "offline">("checking");

  useEffect(() => {
    let active = true;
    getTemplates().then((response) => {
      if (!active) return;
      const serverLibrary = fromApiLibrary(response);
      try {
        localStorage.setItem(templateStorageKey, JSON.stringify(serverLibrary));
        window.dispatchEvent(new Event("reelforge-templates-updated"));
        setBackendStatus("connected");
      } catch {
        setBackendStatus("connected");
        setNotice("Backend templates loaded, but the optional browser cache could not be updated.");
      }
    }).catch((error: unknown) => {
      if (!active) return;
      setBackendStatus("offline");
      setNotice(error instanceof Error ? error.message : "Could not load templates from the backend.");
    });
    return () => { active = false; };
  }, []);

  async function commitLibrary(nextLibrary: TemplateLibrary, template: AutomationTemplate) {
    try {
      persistTemplateLibrary(nextLibrary, template);
      setBackendStatus("connected");
      return true;
    } catch {
      setNotice("The backend saved the template, but this browser could not update its optional cache.");
      return false;
    }
  }

  function readFormTemplate() {
    if (!formRef.current) return null;
    const template = toTemplate(new FormData(formRef.current), active);
    if (typeof template === "string") {
      setNotice(template);
      return null;
    }
    return template;
  }

  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const template = readFormTemplate();
    if (!template) return;
    try {
      const record = await updateApiTemplate(template.id, template);
      await activateTemplate(record.id);
      const saved = fromApiTemplate(record);
      await commitLibrary({
        activeId: saved.id,
        templates: library.templates.map((item) => item.id === saved.id ? saved : item),
      }, saved);
      setNotice("Default template saved to the local database and applied to Reel Studio preferences.");
    } catch (error) {
      setBackendStatus("offline");
      setNotice(error instanceof Error ? `Could not save this template to the backend: ${error.message}` : "Could not save this template to the backend.");
    }
  }

  async function duplicateTemplate() {
    const template = readFormTemplate();
    if (!template) return;
    try {
      const record = await createTemplate({ ...template, id: "", name: `${template.name} copy` });
      await activateTemplate(record.id);
      const duplicate = fromApiTemplate(record);
      await commitLibrary({ activeId: duplicate.id, templates: [...library.templates, duplicate] }, duplicate);
      setNotice(`Created “${duplicate.name}” and made it the active template.`);
    } catch (error) {
      setBackendStatus("offline");
      setNotice(error instanceof Error ? `Could not duplicate this template: ${error.message}` : "Could not duplicate this template.");
    }
  }

  async function selectTemplate(id: string) {
    const selected = library.templates.find((template) => template.id === id);
    if (!selected) return;
    try {
      await activateTemplate(selected.id);
      await commitLibrary({ ...library, activeId: selected.id }, selected);
      setBackendStatus("connected");
      setNotice(`Loaded “${selected.name}” as the active default template.`);
    } catch (error) {
      setBackendStatus("offline");
      setNotice(error instanceof Error ? `Could not activate this template: ${error.message}` : "Could not activate this template.");
    }
  }

  async function restoreDefaults() {
    try {
      const record = await restoreDefaultTemplate();
      const restored = fromApiTemplate(record);
      await commitLibrary({
        activeId: restored.id,
        templates: library.templates.map((template) => template.id === restored.id ? restored : template),
      }, restored);
      setBackendStatus("connected");
      setNotice("Default template restored in the local database.");
    } catch (error) {
      setBackendStatus("offline");
      setNotice(error instanceof Error ? `Could not restore defaults: ${error.message}` : "Could not restore defaults.");
    }
  }

  async function testTemplate() {
    const template = readFormTemplate();
    if (!template) return;
    try {
      const record = await updateApiTemplate(template.id, template);
      await activateTemplate(record.id);
      const saved = fromApiTemplate(record);
      await commitLibrary({
        activeId: saved.id,
        templates: library.templates.map((item) => item.id === saved.id ? saved : item),
      }, saved);
      setBackendStatus("connected");
      setTested(true);
      setNotice("Template validated and saved in the database. This checks configuration only; no AI, scheduling, or video render ran.");
    } catch (error) {
      setBackendStatus("offline");
      setNotice(error instanceof Error ? `Could not validate this template with the backend: ${error.message}` : "Could not validate this template with the backend.");
    }
  }

  return <section className="card automation-setup" aria-labelledby="automation-setup-title">
    <PanelHeading
      title="Default automation template"
      subtitle="Set your reel style once. Settings are saved in this browser and reused by the local Reel Studio."
      action={<span className={`status-pill ${backendStatus === "connected" ? "online" : ""}`}>
        {backendStatus === "checking" ? "Checking backend" : backendStatus === "connected" ? "Database connected · worker unavailable" : "Backend offline"}
      </span>}
    />
    <div className="automation-setup-status">
      <Icon name="info" />
      <p>Templates are saved in the local database when the backend is connected. Daily runs, AI services, notifications, rendering, and publishing remain inactive until their workers and providers are configured.</p>
    </div>
    {library.templates.length > 1 && <label className="automation-template-picker">Saved templates
      <select value={library.activeId} onChange={(event) => selectTemplate(event.target.value)}>
        {library.templates.map((template) => <option value={template.id} key={template.id}>{template.name}</option>)}
      </select>
    </label>}
    <form className="automation-setup-form" ref={formRef} onSubmit={saveTemplate} key={snapshot} onChange={() => setTested(false)}>
      <div className="automation-settings-group">
        <h3>Content brief</h3>
        <div className="settings-form">
          <label className="field">Template name<input name="name" required minLength={2} maxLength={60} defaultValue={active.name} /></label>
          <label className="field">Primary niche<select name="niche" defaultValue={active.niche}><option>Dark Psychology × Human Physiology</option><option>Dark Psychology</option><option>Human Physiology</option><option>Custom niche</option></select></label>
          <label className="field">Optional subtopics<input name="subtopics" maxLength={240} defaultValue={active.subtopics} placeholder="e.g. attention, sleep, stress" /></label>
          <label className="field">Language<select name="language" defaultValue="English" disabled><option>English</option></select></label>
          <label className="field">Target audience<input name="audience" required minLength={3} maxLength={120} defaultValue={active.audience} /></label>
          <label className="field">Content tone<select name="tone" defaultValue={active.tone}><option>Curious & clear</option><option>Warm & personal</option><option>Bold & direct</option><option>Calm & thoughtful</option></select></label>
          <label className="field">Daily target<select value={active.dailyTarget} disabled><option value={2}>2 reels per day</option></select></label>
          <label className="field">Target duration<input value={`${active.duration} seconds · ${active.format}`} disabled readOnly /></label>
          <label className="field">Prevent similar topics<input name="duplicateWindowDays" type="number" min="7" max="90" defaultValue={active.duplicateWindowDays} /> <span>days</span></label>
        </div>
      </div>

      <div className="automation-settings-group">
        <h3>Saved video and caption style</h3>
        <div className="settings-form">
          <label className="field">Visual style<select name="visualStyle" defaultValue={active.visualStyle}><option>Cinematic</option><option>Minimal</option><option>Documentary</option><option>Editorial</option><option>Warm</option><option>Vibrant</option></select></label>
          <label className="field">Output resolution<select name="resolution" defaultValue={active.resolution}><option>720p</option><option>1080p</option><option>4K</option></select></label>
          <label className="field">Caption style<select name="captionStyle" defaultValue={active.captionStyle}><option value="cinematic">Cinematic</option><option value="simple">Simple</option><option value="bold-pop">Bold pop</option><option value="highlight">Word highlight</option><option value="editorial">Editorial</option></select></label>
          <label className="field">Font family<select name="captionFont" defaultValue={active.captionFont}><option value="inter">Inter</option><option value="arial">Arial</option><option value="segoe">Segoe UI</option><option value="roboto">Roboto</option><option value="montserrat">Montserrat</option><option value="poppins">Poppins</option><option value="verdana">Verdana</option><option value="impact">Impact</option><option value="georgia">Georgia</option></select></label>
          <label className="field">Caption size · {active.captionSize}px<input name="captionSize" type="range" min="14" max="42" defaultValue={active.captionSize} /></label>
          <label className="field">Caption position<select name="captionPosition" defaultValue={active.captionPosition}><option>Upper third</option><option>Center</option><option>Lower third</option></select></label>
          <label className="field">Maximum caption lines<select name="captionLines" defaultValue={active.captionLines}><option value={1}>1 line</option><option value={2}>2 lines</option><option value={3}>3 lines</option></select></label>
          <label className="field">Caption text colour<input name="captionColor" type="color" defaultValue={active.captionColor} /></label>
          <label className="field">Highlight colour<input name="highlightColor" type="color" defaultValue={active.highlightColor} /></label>
          <label className="field">Branding<select name="brandMode" defaultValue={active.brandMode}><option value="none">No brand text</option><option value="text">Brand text</option></select></label>
          <label className="field">Brand position<select name="brandPosition" defaultValue={active.brandPosition}><option>Top left</option><option>Top right</option><option>Bottom left</option><option>Bottom right</option></select></label>
          <label className="field">Brand text<input name="brandText" maxLength={40} defaultValue={active.brandText} placeholder="Your creator or brand name" /></label>
          <label className="field">Scene transitions<select name="transitionStyle" defaultValue={active.transitionStyle}><option>Cut</option><option>Crossfade</option><option>Dissolve</option></select></label>
          <label className="automation-inline-check"><input name="captionsEnabled" type="checkbox" defaultChecked={active.captionsEnabled} /> Add captions</label>
          <label className="automation-inline-check"><input name="watermark" type="checkbox" defaultChecked={active.watermark} /> Add ReelForge watermark</label>
          <label className="automation-inline-check"><input name="introEnabled" type="checkbox" defaultChecked={active.introEnabled} /> Include intro</label>
          <label className="automation-inline-check"><input name="outroEnabled" type="checkbox" defaultChecked={active.outroEnabled} /> Include outro</label>
        </div>
      </div>

      <div className="automation-settings-group">
        <h3>Voice and audio</h3>
        <div className="settings-form">
          <label className="field">Default voice<select name="voice" defaultValue={active.voice}><option>Marcus</option><option>Amara</option></select></label>
          <label className="field">Speech speed<input name="speechSpeed" type="number" min="0.75" max="1.25" step="0.05" defaultValue={active.speechSpeed} /></label>
          <label className="field">Voice volume · {active.voiceVolume}%<input name="voiceVolume" type="range" min="0" max="100" defaultValue={active.voiceVolume} /></label>
          <label className="field">Music mood<select name="musicMood" defaultValue={active.musicMood}><option>Cinematic</option><option>Uplifting</option><option>Calm</option><option>Dramatic</option><option>Lo-fi</option></select></label>
          <label className="field">Music volume · {active.musicVolume}%<input name="musicVolume" type="range" min="0" max="100" defaultValue={active.musicVolume} /></label>
          <label className="automation-inline-check"><input name="fadeIn" type="checkbox" defaultChecked={active.fadeIn} /> Music fade in</label>
          <label className="automation-inline-check"><input name="fadeOut" type="checkbox" defaultChecked={active.fadeOut} /> Music fade out</label>
        </div>
      </div>

      <div className="automation-settings-group">
        <h3>Automation and delivery preferences</h3>
        <div className="settings-form">
          <label className="automation-inline-check"><input name="automationEnabled" type="checkbox" defaultChecked={active.automationEnabled} /> Enable daily automation when backend is available</label>
          <label className="field">Generation mode<select name="automationMode" defaultValue={active.automationMode}><option value="generate">Auto-Generate · review and download</option><option value="schedule">Auto-Generate & Schedule · when authorized</option></select></label>
          <label className="field">Daily start time<input name="startTime" type="time" defaultValue={active.startTime} /></label>
          <label className="field">Completion deadline<input name="completionDeadline" type="time" defaultValue={active.completionDeadline} /></label>
          <label className="field">Time zone<input name="timezone" maxLength={80} defaultValue={active.timezone} /></label>
          <label className="field">Automatic retry limit<select name="retries" defaultValue={active.retries}><option value={0}>No retries</option><option value={1}>1 retry</option><option value={2}>2 retries</option><option value={3}>3 retries</option></select></label>
          <label className="automation-inline-check"><input name="autoExport" type="checkbox" defaultChecked={active.autoExport} /> Prepare automatic export when ready</label>
          <label className="automation-inline-check"><input name="inAppNotifications" type="checkbox" defaultChecked={active.inAppNotifications} /> In-app completion notifications</label>
          <label className="automation-inline-check"><input name="emailNotifications" type="checkbox" defaultChecked={active.emailNotifications} /> Email notifications when configured</label>
          <label className="automation-inline-check"><input name="publishingApproval" type="checkbox" defaultChecked={active.publishingApproval} /> Require approval before publishing</label>
        </div>
      </div>

      <div className="automation-setup-actions">
        <div className="page-actions">
          <button type="submit" className="button button-red"><Icon name="check" /> Save as Default Template</button>
          <button type="button" className="button button-dark" onClick={duplicateTemplate}>Duplicate Template</button>
          <button type="button" className="button button-dark" onClick={testTemplate}>Test My Template</button>
          {tested && <Link href="/create" className="button button-dark automation-preview-link">Open Reel Studio preview <Icon name="arrow" /></Link>}
        </div>
        <button type="button" className="button button-ghost" onClick={restoreDefaults}>Restore Defaults</button>
      </div>
    </form>
    {notice && <p className="inline-notice settings-notice automation-setup-notice" role="status" aria-live="polite">{notice}</p>}
  </section>;
}
