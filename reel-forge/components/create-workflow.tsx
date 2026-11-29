"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon, PanelHeading } from "@/components/ui";
import {
  createProductionJob,
  getProductionJob,
  getProductionJobDownloadUrl,
  getReelSample,
} from "@/lib/reelforge-api";
import type { ApiProductionJob } from "@/lib/reelforge-api";

type CreateWorkflowProps = { initialTopic?: string; initialPlatform?: string; initialScriptId?: string };
type LocalFootage = { file: File; url: string };
type CaptionStyle = "cinematic" | "simple" | "bold-pop" | "highlight" | "editorial";
type BrandMode = "none" | "text" | "logo";
type ReelSettings = {
  duration: number;
  format: string;
  voice: string;
  pace: number;
  voiceVolume: number;
  musicVolume: number;
  fadeIn: boolean;
  fadeOut: boolean;
  musicMood: string;
  captionsEnabled: boolean;
  captionStyle: CaptionStyle;
  captionFont: string;
  captionSize: number;
  captionColor: string;
  highlightColor: string;
  captionBackground: string;
  captionOutline: boolean;
  captionBold: boolean;
  captionPosition: string;
  captionLines: number;
  visualStyle: string;
  watermark: boolean;
  resolution: string;
  brandMode: BrandMode;
  brandText: string;
  brandLogo: string;
  brandPosition: string;
  autoSelectVisuals: boolean;
  autoGenerateVoice: boolean;
  autoGenerateCaptions: boolean;
  autoMatchMusic: boolean;
};

const platforms = ["TikTok", "Instagram Reels", "YouTube Shorts"];
const maxFileSize = 500 * 1024 * 1024;
const maxFiles = 8;
const styleStorageKey = "reelforge.default-reel-style.v1";
const scriptTransferPrefix = "reelforge.topic-script.";
const captionStyles: { id: CaptionStyle; label: string; description: string }[] = [
  { id: "cinematic", label: "Cinematic", description: "Film-style caps with soft shadow" },
  { id: "simple", label: "Simple", description: "Clean and easy to read" },
  { id: "bold-pop", label: "Bold pop", description: "Heavy type with strong contrast" },
  { id: "highlight", label: "Word highlight", description: "Accent emphasis for key phrases" },
  { id: "editorial", label: "Editorial", description: "Refined magazine-style captions" },
];
const captionFonts = [
  { id: "inter", label: "Inter · clean", family: "Inter, Arial, sans-serif" },
  { id: "arial", label: "Arial · simple", family: "Arial, Helvetica, sans-serif" },
  { id: "segoe", label: "Segoe UI · modern", family: "'Segoe UI', sans-serif" },
  { id: "roboto", label: "Roboto · neutral", family: "Roboto, Arial, sans-serif" },
  { id: "montserrat", label: "Montserrat · geometric", family: "Montserrat, sans-serif" },
  { id: "poppins", label: "Poppins · rounded", family: "Poppins, sans-serif" },
  { id: "verdana", label: "Verdana · readable", family: "Verdana, sans-serif" },
  { id: "trebuchet", label: "Trebuchet MS · friendly", family: "'Trebuchet MS', sans-serif" },
  { id: "impact", label: "Impact · heavy", family: "Impact, 'Arial Black', sans-serif" },
  { id: "georgia", label: "Georgia · classic serif", family: "Georgia, serif" },
  { id: "times", label: "Times New Roman · classic", family: "'Times New Roman', serif" },
  { id: "palatino", label: "Palatino · book serif", family: "'Palatino Linotype', Palatino, serif" },
  { id: "garamond", label: "Garamond · elegant", family: "Garamond, serif" },
  { id: "courier", label: "Courier New · typewriter", family: "'Courier New', monospace" },
  { id: "handwritten", label: "Comic Sans MS · handwritten", family: "'Comic Sans MS', cursive" },
  { id: "signature", label: "Brush Script · signature", family: "'Brush Script MT', 'Segoe Script', cursive" },
];
const defaultSettings: ReelSettings = {
  duration: 65,
  format: "9:16",
  voice: "Marcus",
  pace: 1,
  voiceVolume: 82,
  musicVolume: 18,
  fadeIn: false,
  fadeOut: false,
  musicMood: "Auto-match to topic",
  captionsEnabled: true,
  captionStyle: "cinematic",
  captionFont: "inter",
  captionSize: 28,
  captionColor: "#ffffff",
  highlightColor: "#ffe554",
  captionBackground: "#11141acc",
  captionOutline: true,
  captionBold: true,
  captionPosition: "Lower third",
  captionLines: 2,
  visualStyle: "Cinematic",
  watermark: false,
  resolution: "1080p",
  brandMode: "none",
  brandText: "",
  brandLogo: "",
  brandPosition: "Bottom right",
  autoSelectVisuals: true,
  autoGenerateVoice: true,
  autoGenerateCaptions: true,
  autoMatchMusic: true,
};
const defaultSettingsSnapshot = JSON.stringify(defaultSettings);

const styleListeners = new Set<() => void>();

function subscribeToSavedStyle(onChange: () => void) {
  styleListeners.add(onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("reelforge-style-updated", onChange);
  return () => {
    styleListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
    window.removeEventListener("reelforge-style-updated", onChange);
  };
}

function getSavedStyleSnapshot() {
  try {
    return window.localStorage.getItem(styleStorageKey) ?? defaultSettingsSnapshot;
  } catch {
    return defaultSettingsSnapshot;
  }
}

function getServerStyleSnapshot() {
  return defaultSettingsSnapshot;
}

function subscribeToTransferredScript() {
  return () => {};
}

function getTransferredScriptSnapshot(scriptId: string | undefined) {
  if (!scriptId) return "";
  try {
    return window.sessionStorage.getItem(`${scriptTransferPrefix}${scriptId}`) ?? "";
  } catch {
    return "";
  }
}

function getServerTransferredScriptSnapshot() {
  return "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSavedStyle(snapshot: string): ReelSettings {
  try {
    const value: unknown = JSON.parse(snapshot);
    if (!isRecord(value)) return defaultSettings;
    const validCaptionStyles = captionStyles.map((style) => style.id);
    const validFonts = captionFonts.map((font) => font.id);
    const validBrands: BrandMode[] = ["none", "text", "logo"];
    const validFormats = ["9:16", "1:1", "16:9"];
    const validPositions = ["Upper third", "Center", "Lower third"];
    const validBrandPositions = ["Top left", "Top right", "Bottom left", "Bottom right"];
    const validVisualStyles = ["Cinematic", "Minimal", "Documentary", "Editorial", "Warm", "Vibrant"];
    const validMusicMoods = ["Auto-match to topic", "Cinematic", "Uplifting", "Calm", "Dramatic", "Lo-fi"];
    const stringValue = (key: string, fallback: string, allowed?: string[]) =>
      typeof value[key] === "string" && (!allowed || allowed.includes(value[key] as string))
        ? value[key] as string
        : fallback;
    const booleanValue = (key: string, fallback: boolean) => typeof value[key] === "boolean" ? value[key] as boolean : fallback;
    const numberValue = (key: string, fallback: number, min: number, max: number) =>
      typeof value[key] === "number" && Number.isFinite(value[key]) ? Math.min(max, Math.max(min, value[key] as number)) : fallback;
    const colorValue = (key: string, fallback: string) =>
      typeof value[key] === "string" && /^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value[key] as string) ? value[key] as string : fallback;
    const savedLogo = typeof value.brandLogo === "string" && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/i.test(value.brandLogo) && value.brandLogo.length <= 3_000_000
      ? value.brandLogo
      : "";

    return {
      ...defaultSettings,
      duration: 65,
      format: stringValue("format", defaultSettings.format, validFormats),
      voice: stringValue("voice", defaultSettings.voice, ["Marcus", "Amara"]),
      pace: numberValue("pace", 1, 0.75, 1.25),
      voiceVolume: numberValue("voiceVolume", 82, 0, 100),
      musicVolume: numberValue("musicVolume", 18, 0, 100),
      fadeIn: booleanValue("fadeIn", false),
      fadeOut: booleanValue("fadeOut", false),
      musicMood: stringValue("musicMood", defaultSettings.musicMood, validMusicMoods),
      captionsEnabled: booleanValue("captionsEnabled", true),
      captionStyle: stringValue("captionStyle", "cinematic", validCaptionStyles) as CaptionStyle,
      captionFont: stringValue("captionFont", "inter", validFonts),
      captionSize: numberValue("captionSize", 28, 14, 42),
      captionColor: colorValue("captionColor", "#ffffff"),
      highlightColor: colorValue("highlightColor", "#ffe554"),
      captionBackground: stringValue("captionBackground", "#11141acc", ["#11141acc", "#000000", "transparent"]),
      captionOutline: booleanValue("captionOutline", true),
      captionBold: booleanValue("captionBold", true),
      captionPosition: stringValue("captionPosition", "Lower third", validPositions),
      captionLines: numberValue("captionLines", 2, 1, 3),
      visualStyle: stringValue("visualStyle", "Cinematic", validVisualStyles),
      watermark: booleanValue("watermark", false),
      resolution: stringValue("resolution", "1080p", ["720p", "1080p", "4K"]),
      brandMode: stringValue("brandMode", "none", validBrands) as BrandMode,
      brandText: typeof value.brandText === "string" ? value.brandText.slice(0, 40) : "",
      brandLogo: savedLogo,
      brandPosition: stringValue("brandPosition", "Bottom right", validBrandPositions),
      autoSelectVisuals: booleanValue("autoSelectVisuals", true),
      autoGenerateVoice: booleanValue("autoGenerateVoice", true),
      autoGenerateCaptions: booleanValue("autoGenerateCaptions", true),
      autoMatchMusic: booleanValue("autoMatchMusic", true),
    };
  } catch {
    return defaultSettings;
  }
}

function savedStyleIsMalformed(snapshot: string) {
  try {
    return !isRecord(JSON.parse(snapshot));
  } catch {
    return true;
  }
}

export function CreateWorkflow({ initialTopic = "", initialPlatform = "", initialScriptId }: CreateWorkflowProps) {
  const footageInput = useRef<HTMLInputElement>(null);
  const musicInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const footageUrls = useRef<string[]>([]);
  const settingsSnapshot = useSyncExternalStore(subscribeToSavedStyle, getSavedStyleSnapshot, getServerStyleSnapshot);
  const settings = parseSavedStyle(settingsSnapshot);
  const invalidSavedStyle = settingsSnapshot !== defaultSettingsSnapshot && savedStyleIsMalformed(settingsSnapshot);
  const transferredScript = useSyncExternalStore(
    subscribeToTransferredScript,
    () => getTransferredScriptSnapshot(initialScriptId),
    getServerTransferredScriptSnapshot,
  );
  const [files, setFiles] = useState<LocalFootage[]>([]);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicUrl, setMusicUrl] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [scriptOverride, setScriptOverride] = useState<string | null>(null);
  const script = scriptOverride ?? transferredScript;
  const [platform, setPlatform] = useState(platforms.includes(initialPlatform) ? initialPlatform : platforms[0]);
  const [notice, setNotice] = useState("");
  const [job, setJob] = useState<ApiProductionJob | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const activeJobId = job?.id;
  const activeJobStatus = job?.status;

  useEffect(() => {
    return () => {
      if (musicUrl) URL.revokeObjectURL(musicUrl);
    };
  }, [musicUrl]);
  useEffect(() => () => {
    footageUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => {
    if (!activeJobId || (activeJobStatus !== "queued" && activeJobStatus !== "running")) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const updated = await getProductionJob(activeJobId);
        if (!active) return;
        setJob(updated);
        if (updated.status === "queued" || updated.status === "running") {
          timer = setTimeout(poll, 1800);
        }
      } catch (error) {
        if (!active) return;
        setNotice(error instanceof Error ? error.message : "Could not read the reel job status.");
        timer = setTimeout(poll, 5000);
      }
    };
    timer = setTimeout(poll, 1200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeJobId, activeJobStatus]);

  function persistSettings(updatedSettings: ReelSettings, successMessage = "") {
    try {
      window.localStorage.setItem(styleStorageKey, JSON.stringify(updatedSettings));
      styleListeners.forEach((listener) => listener());
      setNotice(successMessage);
    } catch (error) {
      const reason = error instanceof Error ? ` ${error.message}` : "";
      setNotice(`Could not save your daily style in this browser.${reason}`);
    }
  }

  function updateSetting<Key extends keyof ReelSettings>(key: Key, value: ReelSettings[Key]) {
    persistSettings({ ...settings, [key]: value });
  }

  function saveDailyStyle() {
    persistSettings(settings, "Daily style saved on this device. New reels will reuse it until you change it.");
  }

  function addFootage(fileList: FileList | null) {
    if (!fileList?.length) return;
    const incoming = Array.from(fileList);
    const invalid = incoming.filter((file) => !file.type.startsWith("video/") && !file.type.startsWith("image/"));
    const tooLarge = incoming.filter((file) => file.size > maxFileSize);
    const valid = incoming.filter((file) =>
      (file.type.startsWith("video/") || file.type.startsWith("image/")) && file.size <= maxFileSize,
    );
    const remaining = Math.max(0, maxFiles - files.length);
    const accepted = valid.slice(0, remaining);
    const localFootage = accepted.map((file) => ({ file, url: URL.createObjectURL(file) }));
    footageUrls.current.push(...localFootage.map((asset) => asset.url));
    setFiles((current) => [...current, ...localFootage]);

    if (invalid.length || tooLarge.length || valid.length > remaining) {
      const reasons = [
        invalid.length ? `${invalid.length} unsupported file${invalid.length === 1 ? "" : "s"}` : "",
        tooLarge.length ? `${tooLarge.length} file${tooLarge.length === 1 ? "" : "s"} over 500 MB` : "",
        valid.length > remaining ? `only ${remaining} additional file${remaining === 1 ? "" : "s"} can be added` : "",
      ].filter(Boolean);
      setNotice(`${reasons.join("; ")}.`);
    } else {
      setNotice(`${accepted.length} file${accepted.length === 1 ? "" : "s"} added to this local preview.`);
    }

    if (footageInput.current) footageInput.current.value = "";
  }

  function addMusic(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setNotice("Choose an audio file for background music.");
      return;
    }
    if (musicUrl) URL.revokeObjectURL(musicUrl);
    setMusicFile(file);
    setMusicUrl(URL.createObjectURL(file));
    setNotice("User-provided audio is ready for local preview; it has not been uploaded.");
    if (musicInput.current) musicInput.current.value = "";
  }

  function removeFootage(index: number) {
    const removed = files[index];
    if (removed) {
      URL.revokeObjectURL(removed.url);
      footageUrls.current = footageUrls.current.filter((url) => url !== removed.url);
    }
    setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
  }

  function addBrandLogo(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setNotice("Choose a PNG, JPEG, or WebP logo image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setNotice("Brand logos must be 2 MB or smaller so they can be stored safely in this browser.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setNotice("The selected logo could not be read. Choose another image.");
        return;
      }
      const currentSettings = parseSavedStyle(getSavedStyleSnapshot());
      persistSettings({ ...currentSettings, brandLogo: reader.result, brandMode: "logo" });
    };
    reader.onerror = () => {
      const reason = reader.error?.message;
      setNotice(`Could not read the selected logo.${reason ? ` ${reason}` : ""}`);
    };
    reader.readAsDataURL(file);
  }

  async function loadSampleScript() {
    setIsLoadingSample(true);
    try {
      const sample = await getReelSample();
      setTopic(sample.topic);
      setScriptOverride(sample.script);
      setNotice(`Loaded a ${sample.word_count}-word editorial sample. ${sample.script_source}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load the sample script.");
    } finally {
      setIsLoadingSample(false);
    }
  }

  async function start() {
    if (!topic.trim() || !script.trim()) {
      setNotice("Add a topic and a complete script. Topic research and AI script generation are not connected yet.");
      return;
    }
    if (files.length > 0) {
      setNotice("Local preview media is not uploaded to production yet. Remove it to use the generated visual cards.");
      return;
    }
    if (musicFile) {
      setNotice("Selected audio is only a local preview. The production worker currently generates its own ambient bed.");
      return;
    }
    if (settings.format !== "9:16") {
      setNotice("The production worker currently exports vertical 9:16 reels only. Change the aspect ratio before rendering.");
      return;
    }
    if (!settings.captionsEnabled || !settings.autoGenerateVoice || !settings.autoGenerateCaptions) {
      setNotice("This quality-checked pipeline requires voiceover and synchronized captions to remain enabled.");
      return;
    }
    if (settings.brandMode === "logo") {
      setNotice("Logo uploads are only local previews so far. Choose no brand or text branding for this render.");
      return;
    }
    if (!settings.autoSelectVisuals) {
      setNotice("This render requires original topic-labeled motion cards. External stock-footage matching is not connected.");
      return;
    }

    const wordCount = script.trim().split(/\s+/).filter(Boolean).length;
    if (wordCount < 100 || wordCount > 240) {
      setNotice(`The local voice pipeline accepts 100–240 word scripts; this script has ${wordCount} words.`);
      return;
    }
    const estimatedSeconds = Math.ceil(wordCount / (2.5 * settings.pace));
    if (estimatedSeconds > 65) {
      setNotice(`This script is about ${estimatedSeconds} seconds at the selected voice speed. Shorten it to fit the fixed 65-second reel length.`);
      return;
    }

    setIsSubmitting(true);
    setJob(null);
    try {
      const created = await createProductionJob({
        topic: topic.trim(),
        script: script.trim(),
        style: {
          format: settings.format,
          visualStyle: settings.visualStyle,
          voice: settings.voice,
          speechSpeed: settings.pace,
          voiceVolume: settings.voiceVolume,
          musicVolume: settings.musicVolume,
          musicMood: settings.musicMood,
          captionsEnabled: settings.captionsEnabled,
          captionStyle: settings.captionStyle,
          captionFont: settings.captionFont,
          captionSize: settings.captionSize,
          captionColor: settings.captionColor,
          highlightColor: settings.highlightColor,
          captionBackground: settings.captionBackground,
          captionBold: settings.captionBold,
          captionOutline: settings.captionOutline,
          captionPosition: settings.captionPosition,
          captionLines: settings.captionLines,
          resolution: settings.resolution,
          fadeIn: settings.fadeIn,
          fadeOut: settings.fadeOut,
          autoSelectVisuals: settings.autoSelectVisuals,
          autoGenerateVoice: settings.autoGenerateVoice,
          autoGenerateCaptions: settings.autoGenerateCaptions,
          autoMatchMusic: settings.autoMatchMusic,
          brandMode: settings.brandMode,
          brandText: settings.brandText,
          brandPosition: settings.brandPosition,
          watermark: settings.watermark,
        },
      });
      setJob(created);
      setNotice("Reel job saved. The local worker will render it and report each stage here.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not queue the reel.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const activeFont = captionFonts.find((font) => font.id === settings.captionFont) ?? captionFonts[0];
  const captionText = script.trim() || "A clearer story starts with one idea.";
  const captionStyle = captionStyles.find((style) => style.id === settings.captionStyle) ?? captionStyles[0];
  const scriptWordCount = script.trim().split(/\s+/).filter(Boolean).length;
  const estimatedDuration = scriptWordCount > 0 ? Math.ceil(scriptWordCount / (2.5 * settings.pace)) : 0;
  const previewWords = captionText.split(/\s+/);
  const previewBase = previewWords.slice(0, -2).join(" ");
  const previewHighlight = previewWords.slice(-2).join(" ");

  return <>
    <div className="creation-layout">
      <section className="card creation-main">
        <div className="stepper"><span className="step done"><i className="step-num">1</i> Topic & script</span><i className="step-line" /><span className="step active"><i className="step-num">2</i> Visuals & voice</span><i className="step-line" /><span className="step"><i className="step-num">3</i> Captions & brand</span><i className="step-line" /><span className="step"><i className="step-num">4</i> Render</span></div>
        <h2>Automate your next reel.</h2>
        <p>Enter a script or load the sample, then queue one local render. Research, AI writing, and automatic daily runs are not connected.</p>
        <div className="automation-note"><Icon name="spark" /><span><strong>Daily style {settingsSnapshot === defaultSettingsSnapshot ? "ready" : "loaded"}</strong><small>Style settings save on this device and will be reused until you change them.</small></span><button type="button" className="button button-dark" onClick={saveDailyStyle}>Save daily style</button></div>
        {invalidSavedStyle && <p className="inline-notice" role="status">The saved style data could not be read; default settings are active. Save daily style to replace it.</p>}

        <button type="button" className="drop-zone" onClick={() => footageInput.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addFootage(event.dataTransfer.files); }}>
          <span><span className="upload-symbol"><Icon name="upload" /></span><strong>Add background footage, or <span className="red-text">browse files</span></strong><p>MP4, MOV, PNG or JPG · Up to 500 MB each · 8 files maximum</p></span>
        </button>
        <input ref={footageInput} type="file" accept="video/*,image/*" multiple hidden onChange={(event) => addFootage(event.target.files)} />
        {files.length > 0 && <div className="file-chips">{files.map((asset, index) => <span className="file-chip" key={`${asset.file.name}-${index}`}><Icon name={asset.file.type.startsWith("video/") ? "film" : "eye"} />{asset.file.name}<button type="button" aria-label={`Remove ${asset.file.name}`} onClick={() => removeFootage(index)}>×</button></span>)}</div>}
        <div className={`local-visual-preview ${files.length === 0 ? "empty" : ""}`}>
          {files.length === 0
            ? <div className="local-empty-preview"><Icon name="film" /><span>Background preview appears here</span></div>
            : files[0].file.type.startsWith("video/")
              ? <video src={files[0].url} controls muted playsInline aria-label={`Local background video preview: ${files[0].file.name}`} />
              : <div className="local-image-preview" role="img" aria-label={`Local background image preview: ${files[0].file.name}`} style={{ backgroundImage: `url("${files[0].url}")` }} />}
          {settings.captionsEnabled && <div className={`local-caption-overlay caption-${settings.captionPosition.toLowerCase().replace(" ", "-")} preset-${settings.captionStyle}`} style={{ color: settings.captionColor, fontFamily: activeFont.family, fontSize: `${Math.min(settings.captionSize, 30)}px`, fontWeight: settings.captionBold ? 800 : 500, backgroundColor: settings.captionBackground === "transparent" ? "transparent" : settings.captionBackground, display: "-webkit-box", WebkitLineClamp: settings.captionLines, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{captionText.slice(0, 100)}</div>}
          {settings.brandMode === "text" && settings.brandText && <span className={`local-brand-overlay brand-${settings.brandPosition.toLowerCase().replace(" ", "-")}`}>{settings.brandText}</span>}
          {settings.brandMode === "logo" && settings.brandLogo && <span className={`local-brand-logo brand-${settings.brandPosition.toLowerCase().replace(" ", "-")}`} role="img" aria-label="Your brand logo preview" style={{ backgroundImage: `url("${settings.brandLogo}")` }} />}
        </div>
        <p className="local-preview-caption">{files.length > 0 ? "Preview uses your first selected file. Files stay on this device and are not uploaded." : "Production uses original animated visual cards; the local upload control is preview-only."}</p>

        <div className="creation-fields">
          <label className="field">Video topic<input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Choose a topic or add your own" /></label>
          <label className="field">Platform<select value={platform} onChange={(event) => setPlatform(event.target.value)}>{platforms.map((item) => <option key={item}>{item}</option>)}</select></label>
        </div>
        <div className="creation-fields">
          <label className="field">Aspect ratio<select value={settings.format} onChange={(event) => updateSetting("format", event.target.value)}><option value="9:16">9:16 · Reels & Shorts</option><option value="1:1">1:1 · Square</option><option value="16:9">16:9 · Landscape</option></select></label>
          <div className="duration-target"><span>Target reel length</span><strong>65 seconds</strong><small>Fixed length · scripts estimated over 65 seconds are stopped before render.</small></div>
        </div>
        <label className="field creation-script">Script<textarea value={script} onChange={(event) => setScriptOverride(event.target.value)} placeholder="Paste an English script, or load the sample below." /></label>
        <button type="button" className="button button-ghost" disabled={isLoadingSample} onClick={() => void loadSampleScript()}>
          {isLoadingSample ? "Loading sample…" : "Load sample script"}
        </button>
        <div className={`duration-estimate ${estimatedDuration > settings.duration ? "over-limit" : ""}`} role="status">
          {scriptWordCount ? `Estimated voiceover: about ${estimatedDuration}s at ${settings.pace.toFixed(2)}× speed · 65s fixed reel length` : "Add a script to estimate narration length. Reel length is fixed at 65 seconds."}
        </div>

        <section className="creation-section">
          <PanelHeading title="Caption settings" subtitle="The local worker burns word-timed captions into the rendered video." />
          <label className="creation-check"><input type="checkbox" checked={settings.captionsEnabled} onChange={(event) => updateSetting("captionsEnabled", event.target.checked)} /> Enable captions</label>
          <div className="caption-style-grid" role="group" aria-label="Caption style">
            {captionStyles.map((style) => <button type="button" key={style.id} className={`caption-style-option ${settings.captionStyle === style.id ? "active" : ""}`} aria-pressed={settings.captionStyle === style.id} onClick={() => updateSetting("captionStyle", style.id)}><strong>{style.label}</strong><small>{style.description}</small></button>)}
          </div>
          <div className="creation-fields">
            <label className="field">Font family · 16 options<select value={settings.captionFont} onChange={(event) => updateSetting("captionFont", event.target.value)}>{captionFonts.map((font) => <option key={font.id} value={font.id}>{font.label}</option>)}</select></label>
            <label className="field">Caption position<select value={settings.captionPosition} onChange={(event) => updateSetting("captionPosition", event.target.value)}><option>Upper third</option><option>Center</option><option>Lower third</option></select></label>
          </div>
          <label className="field">Font size · {settings.captionSize}px<input type="range" min="14" max="42" value={settings.captionSize} onChange={(event) => updateSetting("captionSize", Number(event.target.value))} className="range-input" /></label>
          <div className="creation-fields color-fields">
            <label className="field">Text colour<input type="color" value={settings.captionColor} onChange={(event) => updateSetting("captionColor", event.target.value)} /></label>
            <label className="field">Highlight colour<input type="color" value={settings.highlightColor} onChange={(event) => updateSetting("highlightColor", event.target.value)} /></label>
            <label className="field">Caption background<select value={settings.captionBackground} onChange={(event) => updateSetting("captionBackground", event.target.value)}><option value="#11141acc">Dark translucent</option><option value="#000000">Black</option><option value="transparent">Transparent</option></select></label>
            <label className="field">Maximum lines<select value={settings.captionLines} onChange={(event) => updateSetting("captionLines", Number(event.target.value))}><option value={1}>1 line</option><option value={2}>2 lines</option><option value={3}>3 lines</option></select></label>
          </div>
          <div className="creation-toggle-row">
            <label className="creation-check"><input type="checkbox" checked={settings.captionBold} onChange={(event) => updateSetting("captionBold", event.target.checked)} /> Bold text</label>
            <label className="creation-check"><input type="checkbox" checked={settings.captionOutline} onChange={(event) => updateSetting("captionOutline", event.target.checked)} /> Text outline</label>
          </div>
          <div className="caption-preview-wrap">
            <span className="tiny-label">PREVIEW · {captionStyle.label.toUpperCase()} · {activeFont.label.toUpperCase()} · MAX {settings.captionLines} LINES</span>
            <div className={`caption-live-preview ${settings.captionBold ? "bold" : ""} ${settings.captionOutline ? "outlined" : ""} preset-${settings.captionStyle}`} style={{ color: settings.captionColor, backgroundColor: settings.captionBackground, fontFamily: activeFont.family, fontSize: `${Math.min(settings.captionSize, 28)}px`, textTransform: settings.captionStyle === "cinematic" ? "uppercase" : "none", letterSpacing: settings.captionStyle === "cinematic" ? ".08em" : "normal", fontStyle: settings.captionStyle === "editorial" ? "italic" : "normal", display: "-webkit-box", WebkitLineClamp: settings.captionLines, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              {settings.captionStyle === "highlight" || settings.captionStyle === "bold-pop" ? <>{previewBase} <span style={{ color: settings.highlightColor }}>{previewHighlight}</span></> : captionText}
            </div>
          </div>
        </section>

        <section className="creation-section">
          <PanelHeading title="Your branding" subtitle="Choose text branding, your logo, or no brand overlay." />
          <label className="field">Branding option<select value={settings.brandMode} onChange={(event) => updateSetting("brandMode", event.target.value as BrandMode)}><option value="none">No brand</option><option value="text">Brand text</option><option value="logo">Logo image</option></select></label>
          {settings.brandMode === "text" && <label className="field brand-text-field">Brand text<input maxLength={40} value={settings.brandText} onChange={(event) => updateSetting("brandText", event.target.value)} placeholder="Your name or brand" /></label>}
          {settings.brandMode === "logo" && <div className="brand-logo-controls">
            <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => { addBrandLogo(event.target.files?.[0]); event.target.value = ""; }} />
            <button type="button" className="button button-dark" onClick={() => logoInput.current?.click()}><Icon name="upload" /> {settings.brandLogo ? "Replace logo" : "Choose logo"}</button>
            <span>PNG, JPEG or WebP · up to 2 MB · saved in this browser</span>
            {settings.brandLogo && <button type="button" className="button button-ghost" onClick={() => updateSetting("brandLogo", "")}>Remove logo</button>}
          </div>}
          <label className="field brand-position-field">Brand position<select value={settings.brandPosition} onChange={(event) => updateSetting("brandPosition", event.target.value)}><option>Top left</option><option>Top right</option><option>Bottom left</option><option>Bottom right</option></select></label>
          <label className="creation-check"><input type="checkbox" checked={settings.watermark} onChange={(event) => updateSetting("watermark", event.target.checked)} /> Add ReelForge watermark</label>
        </section>
      </section>

      <aside className="card creation-aside">
        <PanelHeading title="Automatic workflow" subtitle="Local voice, captions, and video rendering work now; cloud automation does not." />
        <div className="automation-options">
          <label className="creation-check"><input type="checkbox" checked={settings.autoSelectVisuals} onChange={(event) => updateSetting("autoSelectVisuals", event.target.checked)} /> Create original topic-labeled motion cards</label>
          <label className="creation-check"><input type="checkbox" checked={settings.autoGenerateVoice} onChange={(event) => updateSetting("autoGenerateVoice", event.target.checked)} /> Generate voiceover from script</label>
          <label className="creation-check"><input type="checkbox" checked={settings.autoGenerateCaptions} onChange={(event) => updateSetting("autoGenerateCaptions", event.target.checked)} /> Sync captions to voiceover</label>
          <label className="creation-check"><input type="checkbox" checked={settings.autoMatchMusic} onChange={(event) => updateSetting("autoMatchMusic", event.target.checked)} /> Add original ambient audio bed</label>
        </div>
        <p className="inline-disclaimer">Stock-footage selection and licensed, topic-matched music are not connected.</p>

        <div className="creation-section compact">
          <PanelHeading title="Voiceover" subtitle="Uses the installed Windows English voice; no cloud API key is required." />
          <div className="voice-option">
            <input id="voice-marcus" type="radio" name="voice" value="Marcus" checked={settings.voice === "Marcus"} onChange={() => updateSetting("voice", "Marcus")} />
            <label htmlFor="voice-marcus"><span className="voice-avatar">M</span><span className="voice-info"><strong>Marcus · calm</strong><small>Maps to Microsoft David Desktop</small></span></label>
          </div>
          <div className="voice-option">
            <input id="voice-amara" type="radio" name="voice" value="Amara" checked={settings.voice === "Amara"} onChange={() => updateSetting("voice", "Amara")} />
            <label htmlFor="voice-amara"><span className="voice-avatar female">A</span><span className="voice-info"><strong>Amara · clear</strong><small>Maps to Microsoft Zira Desktop</small></span></label>
          </div>
          <label className="field creation-control">Speech speed · {settings.pace.toFixed(2)}×<input type="range" min="0.75" max="1.25" step="0.05" value={settings.pace} onChange={(event) => updateSetting("pace", Number(event.target.value))} className="range-input" /></label>
          <label className="field creation-control">Voice volume · {settings.voiceVolume}%<input type="range" min="0" max="100" value={settings.voiceVolume} onChange={(event) => updateSetting("voiceVolume", Number(event.target.value))} className="range-input" /></label>
        </div>

        <div className="music-section">
          <PanelHeading title="Background music" subtitle="The worker generates an original ambient bed; licensed-track matching is not connected." />
          <label className="field">Music mood<select value={settings.musicMood} onChange={(event) => updateSetting("musicMood", event.target.value)}><option>Auto-match to topic</option><option>Cinematic</option><option>Uplifting</option><option>Calm</option><option>Dramatic</option><option>Lo-fi</option></select></label>
          <input ref={musicInput} type="file" accept="audio/*" hidden onChange={(event) => addMusic(event.target.files)} />
          <button type="button" className="button button-dark" onClick={() => musicInput.current?.click()}><Icon name="upload" /> Add track for local preview</button>
          {musicFile && musicUrl && <div className="music-preview"><span className="music-filename">{musicFile.name}</span><audio controls src={musicUrl} aria-label={`Preview ${musicFile.name}`} /><button type="button" className="button button-ghost" onClick={() => { URL.revokeObjectURL(musicUrl); setMusicUrl(""); setMusicFile(null); }}>Remove audio</button></div>}
          {!musicFile && <p className="inline-disclaimer">Only the original ambient bed is included in the exported reel.</p>}
          <label className="field creation-control">Music volume · {settings.musicVolume}%<input type="range" min="0" max="100" value={settings.musicVolume} onChange={(event) => updateSetting("musicVolume", Number(event.target.value))} className="range-input" /></label>
          <div className="creation-toggle-row">
            <label className="creation-check"><input type="checkbox" checked={settings.fadeIn} onChange={(event) => updateSetting("fadeIn", event.target.checked)} /> Fade in</label>
            <label className="creation-check"><input type="checkbox" checked={settings.fadeOut} onChange={(event) => updateSetting("fadeOut", event.target.checked)} /> Fade out</label>
          </div>
        </div>

        <div className="creation-section compact">
          <PanelHeading title="Video output" subtitle="FFmpeg renders and quality-checks the vertical export." />
          <label className="field creation-control">Visual style<select value={settings.visualStyle} onChange={(event) => updateSetting("visualStyle", event.target.value)}><option>Cinematic</option><option>Minimal</option><option>Documentary</option><option>Editorial</option><option>Warm</option><option>Vibrant</option></select></label>
          <label className="field creation-control">Resolution<select value={settings.resolution} onChange={(event) => updateSetting("resolution", event.target.value)}><option>720p</option><option>1080p</option><option>4K</option></select></label>
        </div>

        <button type="button" className="button button-red" disabled={isSubmitting || isLoadingSample} onClick={() => void start()}>
          <Icon name="spark" /> {isSubmitting ? "Queueing reel…" : "Render one reel"} <Icon name="arrow" />
        </button>
        {job && <section className="render-job-status" aria-live="polite">
          <div className="render-job-heading"><strong>{job.status === "succeeded" ? "Reel ready" : job.status === "failed" ? "Render failed" : "Reel production"}</strong><span>{job.progress}%</span></div>
          <progress value={job.progress} max={100} aria-label={`Reel production ${job.progress}% complete`} />
          <p>{job.detail}</p>
          {job.status === "succeeded" && job.artifact_name && <>
            <video className="render-video-preview" controls playsInline preload="metadata" src={getProductionJobDownloadUrl(job.id)} aria-label="Completed ReelForge video preview" />
            <a className="button button-red" href={getProductionJobDownloadUrl(job.id)} download={`reelforge-${job.id}.mp4`}>Download finished reel</a>
          </>}
          {job.status === "failed" && job.blockers.length > 0 && <p className="inline-notice">{job.blockers.join(" ")}</p>}
          {job.status === "succeeded" && <ul className="render-quality-list">{Object.entries(job.quality_checks).map(([name, passed]) => <li key={name}><span aria-hidden="true">{passed ? "✓" : "×"}</span> {name.replaceAll("_", " ")}</li>)}</ul>}
        </section>}
        <p className="inline-disclaimer">The sample is editorially written, not AI-generated. Daily topic research and licensed stock-video retrieval are not connected.</p>
        {notice && <p className="inline-notice" role="status" aria-live="polite">{notice}</p>}
      </aside>
    </div>
  </>;
}
