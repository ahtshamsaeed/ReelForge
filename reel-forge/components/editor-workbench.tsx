"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon, PanelHeading } from "@/components/ui";

const editorTools = [
  { key: "text", label: "Text", icon: "layers" },
  { key: "captions", label: "Captions", icon: "spark" },
  { key: "audio", label: "Audio", icon: "mic" },
  { key: "color", label: "Color", icon: "eye" },
] as const;

type EditorTool = typeof editorTools[number]["key"];

function formatTime(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

export function EditorWorkbench() {
  const videoInput = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [duration, setDuration] = useState(0);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [tool, setTool] = useState<EditorTool>("captions");
  const [captionText, setCaptionText] = useState("");
  const [captionEnabled, setCaptionEnabled] = useState(true);
  const [captionStart, setCaptionStart] = useState(0);
  const [captionEnd, setCaptionEnd] = useState(5);
  const [captionFont, setCaptionFont] = useState("Inter");
  const [captionSize, setCaptionSize] = useState(28);
  const [captionColor, setCaptionColor] = useState("#ffffff");
  const [captionPosition, setCaptionPosition] = useState("Center");
  const [voiceVolume, setVoiceVolume] = useState(80);
  const [musicVolume, setMusicVolume] = useState(20);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = voiceVolume / 100;
  }, [videoUrl, voiceVolume]);

  const aspectRatio = dimensions
    ? dimensions.width / dimensions.height
    : null;
  const captionTimingValid = captionStart >= 0 && captionEnd > captionStart && (!duration || captionEnd <= duration);
  const captionLines = captionText.split(/\r?\n/).filter(Boolean);
  const captionReadable = captionText.length > 0 && captionText.length <= 120 && captionLines.length <= 3 && captionSize >= 14;
  const showCaption = captionEnabled && captionText.trim().length > 0 && currentTime >= captionStart && currentTime <= captionEnd;

  function chooseVideo(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setNotice("Choose a video file to preview.");
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setNotice("The selected video exceeds the 500 MB preview limit.");
      return;
    }
    setVideoFile(file);
    setVideoUrl(URL.createObjectURL(file));
    setDuration(0);
    setDimensions(null);
    setCurrentTime(0);
    setCaptionStart(0);
    setCaptionEnd(5);
    setNotice("Local video loaded for preview. It has not been uploaded or rendered.");
    if (videoInput.current) videoInput.current.value = "";
  }

  function seekTo(time: number) {
    const boundedTime = Math.min(Math.max(0, time), duration);
    setCurrentTime(boundedTime);
    if (videoRef.current) videoRef.current.currentTime = boundedTime;
  }

  function requestRender() {
    setNotice("FFmpeg is not connected. No render job was created.");
  }

  function saveSettings() {
    setNotice("Editor settings are active for this page session only; no server copy has been saved.");
  }

  return <>
    <div className="editor-toolbar">
      <div><span className="chip">{videoFile ? "LOCAL PREVIEW" : "NO VIDEO LOADED"}</span><span className="editor-file-name">{videoFile?.name ?? "Select a local source video to preview"}</span></div>
      <div className="page-actions">
        <Link href="/create" className="button button-dark">← Back to studio</Link>
        <button type="button" className="button button-dark" onClick={() => videoInput.current?.click()}><Icon name="upload" /> Load local video</button>
        <input ref={videoInput} type="file" accept="video/*" hidden onChange={(event) => chooseVideo(event.target.files)} />
        <button type="button" className="button button-dark" onClick={requestRender}><Icon name="play" /> Re-render</button>
        <button type="button" className="button button-red" disabled title="Export becomes available when FFmpeg returns a completed video file."><Icon name="download" /> Export unavailable</button>
      </div>
    </div>

    <div className="editor-stage">
      <div>
        <section className="preview-card">
          <div className={`preview-canvas ${videoUrl ? "has-video" : ""}`}>
            {videoUrl
              ? <video ref={videoRef} className="editor-video" src={videoUrl} controls playsInline preload="metadata"
                  onLoadedMetadata={(event) => {
                    const media = event.currentTarget;
                    setDuration(Number.isFinite(media.duration) ? media.duration : 0);
                    setDimensions({ width: media.videoWidth, height: media.videoHeight });
                    setCaptionEnd((end) => Math.min(end, media.duration));
                  }}
                  onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                  onError={() => setNotice("The selected video could not be decoded by this browser.")} />
              : <div className="editor-empty-preview"><Icon name="video" /><strong>No source video loaded</strong><p>Choose a video file to inspect its real dimensions, duration, and playback.</p><button type="button" className="button button-dark" onClick={() => videoInput.current?.click()}>Choose video</button></div>}
            {showCaption && <div className={`preview-caption-overlay caption-${captionPosition.toLowerCase().replace(" ", "-")}`} style={{ color: captionColor, fontFamily: captionFont, fontSize: `${Math.min(captionSize, 34)}px` }}>{captionText}</div>}
          </div>
          <div className="preview-actions"><span>{dimensions ? `${dimensions.width} × ${dimensions.height} · ${aspectRatio?.toFixed(2)}:1` : "Source dimensions unavailable"}</span><span>{formatTime(currentTime)} / {formatTime(duration)}</span></div>
        </section>

        <section className="card timeline-panel">
          <div className="timeline-head"><strong>Timeline</strong><span>{formatTime(currentTime)} / {formatTime(duration)}</span></div>
          <div className="timeline-ruler"><span>00:00</span><span>{formatTime(duration * .25)}</span><span>{formatTime(duration * .5)}</span><span>{formatTime(duration * .75)}</span><span>{formatTime(duration)}</span></div>
          <div className="timeline-lane"><span className="lane-name">VIDEO</span><div className={`clip-track ${videoUrl ? "loaded" : "unloaded"}`}><i className="playhead" style={{ left: `${duration ? (currentTime / duration) * 100 : 0}%` }} /></div></div>
          <div className="timeline-lane"><span className="lane-name">AUDIO</span><div className="track-empty">{videoUrl ? "Embedded source audio · separate voice/music stems unavailable" : "No audio track loaded"}</div></div>
          <div className="timeline-lane"><span className="lane-name">CAPTIONS</span><div className={`clip-track captions ${captionEnabled && captionTimingValid && captionText ? "" : "unloaded"}`}><i className="playhead" style={{ left: `${duration ? (captionStart / duration) * 100 : 0}%` }} /></div></div>
          <label className="timeline-seek-label">Scrub source video<input className="timeline-seek" aria-label="Scrub source video" type="range" min="0" max={duration || 1} step="0.1" value={Math.min(currentTime, duration || 1)} disabled={!videoUrl} onChange={(event) => seekTo(Number(event.target.value))} /></label>
        </section>
      </div>

      <aside className="card editor-settings">
        <PanelHeading title="Edit your reel" subtitle="Local preview controls; no render service connected." />
        <div className="tool-tabs" role="tablist" aria-label="Editor tools">
          {editorTools.map((item) => <button key={item.key} type="button" role="tab" aria-selected={tool === item.key} className={`tool-tab ${tool === item.key ? "active" : ""}`} onClick={() => setTool(item.key)}><Icon name={item.icon} />{item.label}</button>)}
        </div>
        {tool === "captions" && <>
          <label className="setting-label" htmlFor="editor-caption">Caption text</label>
          <textarea id="editor-caption" className="editor-textarea" value={captionText} onChange={(event) => setCaptionText(event.target.value)} placeholder="Enter caption text to preview..." />
          <div className="toggle-row"><span>Show captions</span><button type="button" className={`toggle ${captionEnabled ? "on" : ""}`} onClick={() => setCaptionEnabled(!captionEnabled)} aria-label="Toggle captions" aria-pressed={captionEnabled} /></div>
          <label className="setting-label" htmlFor="caption-start">Caption starts (seconds)</label><input id="caption-start" className="editor-number" type="number" min="0" max={duration || undefined} value={captionStart} onChange={(event) => setCaptionStart(Number(event.target.value))} />
          <label className="setting-label" htmlFor="caption-end">Caption ends (seconds)</label><input id="caption-end" className="editor-number" type="number" min="0" max={duration || undefined} value={captionEnd} onChange={(event) => setCaptionEnd(Number(event.target.value))} />
          <label className="setting-label" htmlFor="caption-font">Font family</label><select id="caption-font" value={captionFont} onChange={(event) => setCaptionFont(event.target.value)}><option>Inter</option><option>Arial</option><option>Georgia</option></select>
          <label className="setting-label" htmlFor="caption-size">Font size · {captionSize}px</label><input id="caption-size" className="range-input" type="range" min="14" max="42" value={captionSize} onChange={(event) => setCaptionSize(Number(event.target.value))} />
          <label className="setting-label" htmlFor="caption-color">Text colour</label><input id="caption-color" className="editor-color" type="color" value={captionColor} onChange={(event) => setCaptionColor(event.target.value)} />
          <label className="setting-label" htmlFor="caption-position">Caption position</label><select id="caption-position" value={captionPosition} onChange={(event) => setCaptionPosition(event.target.value)}><option>Top</option><option>Center</option><option>Bottom</option></select>
        </>}
        {tool === "text" && <>
          <PanelHeading title="Caption timing" subtitle="Edit text and timing for the local preview." />
          <p className="editor-help">Caption appears from {formatTime(captionStart)} to {formatTime(captionEnd)}. {captionTimingValid ? "Timing is valid." : "End time must be after start and within the video duration."}</p>
        </>}
        {tool === "audio" && <>
          <p className="editor-help">Audio stems are unavailable. This control adjusts the selected source video&apos;s embedded audio only.</p>
          <label className="setting-label" htmlFor="source-volume">Source audio volume · {voiceVolume}%</label><input id="source-volume" className="range-input" type="range" min="0" max="100" value={voiceVolume} disabled={!videoUrl} onChange={(event) => setVoiceVolume(Number(event.target.value))} />
          <label className="setting-label" htmlFor="music-volume">Music mix target · {musicVolume}%</label><input id="music-volume" className="range-input" type="range" min="0" max="100" value={musicVolume} onChange={(event) => setMusicVolume(Number(event.target.value))} />
          <p className="editor-help">A separate music track can be mixed after audio upload and FFmpeg integration.</p>
        </>}
        {tool === "color" && <>
          <label className="setting-label" htmlFor="color-preset">Color preset preview</label><select id="color-preset" defaultValue="Cinematic"><option>Cinematic</option><option>Warm film</option><option>Soft daylight</option></select>
          <p className="editor-help">Color grading is a preview preference only. No rendered pixels are changed.</p>
        </>}
        <button type="button" className="button button-dark editor-save" onClick={saveSettings}><Icon name="check" /> Save preview settings</button>
      </aside>
    </div>

    <section className="card quality-panel">
      <PanelHeading title="Quality checks" subtitle="Checks use the local source video and current caption settings only." />
      <div className="quality-grid">
        <QualityCheck label="Video dimensions" value={videoUrl && dimensions ? `${dimensions.width} × ${dimensions.height}` : "Awaiting source"} state={videoUrl ? "review" : "pending"} />
        <QualityCheck label="Vertical 9:16 ratio" value={aspectRatio ? (Math.abs(aspectRatio - 9 / 16) < 0.02 ? "Matches target" : "Does not match target") : "Awaiting source"} state={aspectRatio ? (Math.abs(aspectRatio - 9 / 16) < 0.02 ? "pass" : "warning") : "pending"} />
        <QualityCheck label="Video duration" value={duration ? `${duration.toFixed(1)} seconds` : "Awaiting source"} state={duration ? (duration <= 65 ? "pass" : "warning") : "pending"} />
        <QualityCheck label="Audio presence" value={videoUrl ? "Browser cannot confirm audio tracks" : "Awaiting source"} state="pending" />
        <QualityCheck label="Caption timing" value={videoUrl ? (captionTimingValid ? "Valid" : "Needs correction") : "Awaiting source"} state={videoUrl ? (captionTimingValid ? "pass" : "warning") : "pending"} />
        <QualityCheck label="Caption readability" value={captionText ? (captionReadable ? "Within preview limits" : "Review text length or line count") : "No caption entered"} state={captionText ? (captionReadable ? "pass" : "warning") : "pending"} />
      </div>
      <p className="editor-render-status">Render status: Not rendered. FFmpeg is not connected. Export is unavailable until a completed render is returned.</p>
    </section>
    {notice && <p className="inline-notice" role="status" aria-live="polite">{notice}</p>}
  </>;
}

function QualityCheck({ label, value, state }: { label: string; value: string; state: "pass" | "warning" | "pending" | "review" }) {
  return <div className={`quality-check ${state}`}><span className="quality-dot" /><span><strong>{label}</strong><small>{value}</small></span></div>;
}
