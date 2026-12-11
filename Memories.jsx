import { useMemo, useState } from "react";
import { useEffect } from "react";
import { Plus, X, Camera, Heart, Download, Video } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

export default function Memories() {
  const memories = useStore(s => s.memories);
  const add = useStore(s => s.addMemory);
  const coupleId = useStore(s => s.coupleId);
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState("");
  const [mediaUrls, setMediaUrls] = useState({});
  const [viewer, setViewer] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const filters = ["All", "Photo", "Video", "Note", "Milestone"];
  const visible = useMemo(() => memories.filter(item => filter === "All" || item.type?.toLowerCase() === filter.toLowerCase()), [memories, filter]);

  useEffect(() => {
    let active = true;
    async function resolveMedia() {
      const db = requireSupabase();
      const entries = await Promise.all((memories || []).map(async item => {
        if (!item.image) return [item.id, ""];
        if (/^(data:|https?:|blob:)/.test(item.image)) return [item.id, item.image];
        const { data } = await db.storage.from("couple-memories").createSignedUrl(item.image, 3600);
        return [item.id, data?.signedUrl || ""];
      }));
      if (active) setMediaUrls(Object.fromEntries(entries));
    }
    resolveMedia().catch(() => {});
    return () => { active = false; };
  }, [memories]);

  function chooseMedia(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setError("Please choose a photo or video file.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("Please choose a photo or video smaller than 25 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setMediaFile(file); setMediaPreview(String(reader.result || "")); setError(""); };
    reader.onerror = () => setError("Could not read that file.");
    reader.readAsDataURL(file);
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await add({ title: title.trim(), note: note.trim(), mediaFile, type: mediaFile?.type.startsWith("video/") ? "video" : mediaFile ? "photo" : "note", at: new Date().toISOString().slice(0, 10) });
      setTitle("");
      setNote("");
      setMediaFile(null);
      setMediaPreview("");
      setOpen(false);
    } catch (cause) {
      setError(cause.message || "Could not save this memory.");
    } finally {
      setSaving(false);
    }
  }

  async function downloadMedia(item) {
    const url = mediaUrls[item.id];
    if (!url) return;
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const extension = (item.media_type || "").split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      anchor.href = objectUrl;
      anchor.download = `${(item.title || "coupfie-memory").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setError("Could not download this memory.");
    }
  }

  return (
    <div className="screen-page">
      <div className="title-row"><div><div className="eyebrow">LITTLE MOMENTS, KEPT</div><h1>Your memories</h1></div><button className="round-add" onClick={() => { setOpen(true); setError(""); }} aria-label="Add memory"><Plus /></button></div>
      <p className="muted">{coupleId ? "A shared collection, saved for both of you." : "Pair your accounts to share memories."}</p>
      <div className="memory-filters">{filters.map(item => <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div>
      {visible.length ? <div className="memory-grid">{visible.map(item => {
        const mediaUrl = mediaUrls[item.id] || (/^(data:|https?:|blob:)/.test(item.image || "") ? item.image : "");
        const isVideo = item.media_type?.startsWith("video/") || item.type?.toLowerCase() === "video";
        return <article className="memory-card" key={item.id}>
          {mediaUrl ? isVideo ? <button type="button" className="memory-media-button" onClick={() => setViewer({ item, url: mediaUrl, isVideo })} aria-label={`Open ${item.title}`}><video className="memory-media" src={mediaUrl} muted playsInline preload="metadata" /></button> : <button type="button" className="memory-media-button" onClick={() => setViewer({ item, url: mediaUrl, isVideo })} aria-label={`Open ${item.title}`}><img src={mediaUrl} alt={item.title} /></button> : <div className="memory-placeholder">{isVideo ? <Video /> : <Heart fill="currentColor" />}</div>}
          <div><span>{item.type || "Note"} · {item.at ? new Date(`${item.at}T12:00:00`).toLocaleDateString() : ""}</span><h3>{item.title}</h3>{item.note && <p>{item.note}</p>}{mediaUrl && <button type="button" className="memory-download" onClick={() => downloadMedia(item)}><Download size={15} /> Download</button>}</div>
        </article>;
      })}</div> : <div className="memory-empty"><Camera size={24} /><b>No shared memories yet</b><span>Add the first photo, video, or note you want to keep.</span></div>}
      {open && <div className="modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}><form className="memory-modal" onSubmit={save}><button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close"><X /></button><div className="eyebrow">SAVE A MOMENT</div><h2>A little something to remember</h2><label>Title<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Our lovely afternoon" /></label><label>Note<textarea value={note} onChange={e => setNote(e.target.value)} placeholder="What made it special?" /></label><label>Photo or video <span>(optional, up to 25 MB)</span><input type="file" accept="image/*,video/*" onChange={chooseMedia} /></label>{mediaPreview && (mediaFile?.type.startsWith("video/") ? <video className="memory-photo-preview" src={mediaPreview} controls playsInline /> : <img className="memory-photo-preview" src={mediaPreview} alt="Selected memory preview" />)}{error && <div className="auth-error" role="alert">{error}</div>}<button className="btn btn-primary btn-wide" disabled={saving}>{saving ? "Saving…" : "Save shared memory"}</button></form></div>}
      {viewer && <div className="memory-viewer-backdrop" role="dialog" aria-modal="true" aria-label={viewer.item.title} onClick={event => { if (event.target === event.currentTarget) setViewer(null); }}><div className="memory-viewer"><button type="button" className="memory-viewer-close" onClick={() => setViewer(null)} aria-label="Close viewer"><X /></button>{viewer.isVideo ? <video src={viewer.url} controls autoPlay playsInline /> : <img src={viewer.url} alt={viewer.item.title} />}<div className="memory-viewer-caption"><div><span>{viewer.item.type || "Memory"}</span><h2>{viewer.item.title}</h2>{viewer.item.note && <p>{viewer.item.note}</p>}</div><button type="button" className="memory-download" onClick={() => downloadMedia(viewer.item)}><Download size={15} /> Download</button></div></div></div>}
    </div>
  );
}
