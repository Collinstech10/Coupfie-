import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, X, Camera, Heart, Download, Video, Search, ImagePlus, Trash2 } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

export default function Memories() {
  const memories = useStore(s => s.memories);
  const add = useStore(s => s.addMemory);
  const user = useStore(s => s.user);
  const removeMemoryFromStore = useStore(s => s.deleteMemory);
  const coupleId = useStore(s => s.coupleId);
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState("");
  const [mediaUrls, setMediaUrls] = useState({});
  const [viewer, setViewer] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const filters = ["All", "Photo", "Video", "Note", "Milestone"];
  const visible = useMemo(() => memories.filter(item => {
    const matchesType = filter === "All" || item.type?.toLowerCase() === filter.toLowerCase();
    const haystack = `${item.title || ""} ${item.note || ""}`.toLowerCase();
    return matchesType && haystack.includes(query.trim().toLowerCase());
  }), [memories, filter, query]);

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
    resolveMedia().catch(() => setError("Some media could not be loaded. Check your connection and try again."));
    return () => { active = false; };
  }, [memories]);

  useEffect(() => {
    if (!viewer) return undefined;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = event => {
      if (event.key === "Escape") setViewer(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [viewer]);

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

  async function removeMemory(item) {
    if (!window.confirm("Delete this memory for both of you? This can't be undone.")) return;
    try {
      setError("");
      await removeMemoryFromStore(item);
      setViewer(null);
    } catch (cause) {
      setError(cause.message || "Could not delete this memory.");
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
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setError("Could not download this memory.");
    }
  }

  return (
    <main className="screen-page memories-page memories-hub-redesign">
      <section className="memories-hero"><div className="memories-hero-copy"><span className="eyebrow"><Heart size={12} fill="currentColor" /> LITTLE MOMENTS, KEPT</span><h1>Your story,<br /><em>in every little thing.</em></h1><p>{coupleId ? "A shared collection of the moments you never want to lose." : "Pair your accounts to start saving moments together."}</p><div className="memories-hero-meta"><span><Camera size={14} /> Photos</span><span><Video size={14} /> Videos</span><span><Heart size={13} /> Notes</span></div></div><div className="memories-hero-art" aria-hidden="true"><span>♡</span><i>✦</i><b>2</b></div></section>
      <div className="memories-collection-heading"><div><span className="eyebrow">YOUR SHARED ALBUM</span><h2>Saved moments</h2></div><button className="memories-add-button" onClick={() => { setOpen(true); setError(""); }}><Plus size={17} /> Add memory</button></div>
      {memories.length > 0 && <label className="memory-search memories-search-redesign"><Search size={17} /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search your moments" aria-label="Search memories" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={15} /></button>}</label>}
      <div className="memory-filters memories-filters-redesign" role="group" aria-label="Filter memories">{filters.map(item => {
        const count = item === "All" ? memories.length : memories.filter(memory => memory.type?.toLowerCase() === item.toLowerCase()).length;
        return <button key={item} type="button" className={filter === item ? "active" : ""} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}<span>{count}</span></button>;
      })}</div>
      {visible.length ? <div className="memory-grid memories-grid-redesign">{visible.map(item => {
        const mediaUrl = mediaUrls[item.id] || (/^(data:|https?:|blob:)/.test(item.image || "") ? item.image : "");
        const isVideo = item.media_type?.startsWith("video/") || item.type?.toLowerCase() === "video";
        return <article className="memory-card memory-card-redesign" key={item.id}>
          {mediaUrl ? isVideo ? <button type="button" className="memory-media-button" onClick={() => setViewer({ item, url: mediaUrl, isVideo })} aria-label={`Open ${item.title}`}><video className="memory-media" src={mediaUrl} muted playsInline preload="metadata" /><span className="memory-media-badge"><Video size={12} /> VIDEO</span><span className="memory-open-icon">↗</span></button> : <button type="button" className="memory-media-button" onClick={() => setViewer({ item, url: mediaUrl, isVideo })} aria-label={`Open ${item.title}`}><img src={mediaUrl} alt={item.title} loading="lazy" /><span className="memory-media-badge"><Camera size={12} /> PHOTO</span><span className="memory-open-icon">↗</span></button> : <div className="memory-placeholder memory-placeholder-redesign">{isVideo ? <Video /> : <Heart fill="currentColor" />}<span>{isVideo ? "VIDEO MEMORY" : "A WRITTEN MEMORY"}</span></div>}
          <div className="memory-card-copy"><span className="memory-card-meta">{item.type || "Note"} <i>·</i> {item.at ? new Date(`${item.at}T12:00:00`).toLocaleDateString() : ""}</span><h3>{item.title}</h3>{item.note && <p>{item.note}</p>}{mediaUrl && <button type="button" className="memory-download" onClick={() => downloadMedia(item)}><Download size={15} /> Download</button>}{item.creator_id === user?.id && <button type="button" className="memory-download" onClick={() => removeMemory(item)}><Trash2 size={15} /> Delete</button>}</div>
        </article>;
      })}</div> : memories.length ? <div className="memory-empty"><Search size={24} /><b>No moments match that</b><span>Try a different search or filter.</span><button type="button" className="memory-clear-filter" onClick={() => { setQuery(""); setFilter("All"); }}>Show all memories</button></div> : <div className="memory-empty"><Camera size={24} /><b>Your story, in little moments</b><span>Add your first photo, video, or note. You’ll both be able to come back to it.</span><button type="button" className="memory-first-add" onClick={() => setOpen(true)}><ImagePlus size={16} /> Add your first memory</button></div>}
      {error && !open && <div className="auth-error" role="alert">{error}</div>}
      {open && <div className="modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}><form className="memory-modal" onSubmit={save}><button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close"><X /></button><div className="eyebrow">SAVE A MOMENT</div><h2>A little something to remember</h2><label>Title<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Our lovely afternoon" /></label><label>Note<textarea value={note} onChange={e => setNote(e.target.value)} placeholder="What made it special?" /></label><label>Photo or video <span>(optional, up to 25 MB)</span><input type="file" accept="image/*,video/*" onChange={chooseMedia} /></label>{mediaPreview && (mediaFile?.type.startsWith("video/") ? <video className="memory-photo-preview" src={mediaPreview} controls playsInline /> : <img className="memory-photo-preview" src={mediaPreview} alt="Selected memory preview" />)}{error && <div className="auth-error" role="alert">{error}</div>}<button className="btn btn-primary btn-wide" disabled={saving}>{saving ? "Saving…" : "Save shared memory"}</button></form></div>}
      {viewer && createPortal(
        <div className="memory-viewer-backdrop" role="dialog" aria-modal="true" aria-label={viewer.item.title} onClick={event => { if (event.target === event.currentTarget) setViewer(null); }}>
          <div className="memory-viewer">
            <button type="button" className="memory-viewer-close" onClick={() => setViewer(null)} aria-label="Close viewer"><X /></button>
            {viewer.isVideo ? <video src={viewer.url} controls autoPlay playsInline /> : <img src={viewer.url} alt={viewer.item.title} />}
            <div className="memory-viewer-caption">
              <div><span>{viewer.item.type || "Memory"}</span><h2>{viewer.item.title}</h2>{viewer.item.note && <p>{viewer.item.note}</p>}</div>
              <button type="button" className="memory-download" onClick={() => downloadMedia(viewer.item)}><Download size={15} /> Download</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </main>
  );
}
