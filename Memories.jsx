import { useMemo, useState } from "react";
import { Plus, X, Camera, Heart } from "lucide-react";
import { useStore } from "./useStore";

export default function Memories() {
  const memories = useStore(s => s.memories);
  const add = useStore(s => s.addMemory);
  const coupleId = useStore(s => s.coupleId);
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const filters = ["All", "Photo", "Note", "Milestone"];
  const visible = useMemo(() => memories.filter(item => filter === "All" || item.type?.toLowerCase() === filter.toLowerCase()), [memories, filter]);

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Please choose a photo smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setPhoto(String(reader.result || "")); setError(""); };
    reader.onerror = () => setError("Could not read that photo.");
    reader.readAsDataURL(file);
  }

  async function save(event) {
    event.preventEvent?.();
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await add({ title: title.trim(), note: note.trim(), image: photo, type: photo ? "photo" : "note", at: new Date().toISOString().slice(0, 10) });
      setTitle("");
      setNote("");
      setPhoto("");
      setOpen(false);
    } catch (cause) {
      setError(cause.message || "Could not save this memory.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="screen-page">
      <div className="title-row"><div><div className="eyebrow">LITTLE MOMENTS, KEPT</div><h1>Your memories</h1></div><button className="round-add" onClick={() => { setOpen(true); setError(""); }} aria-label="Add memory"><Plus /></button></div>
      <p className="muted">{coupleId ? "A shared collection, saved for both of you." : "Pair your accounts to share memories."}</p>
      <div className="memory-filters">{filters.map(item => <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div>
      {visible.length ? <div className="memory-grid">{visible.map(item => <article className="memory-card" key={item.id}>{item.image ? <img src={item.image} alt={item.title} /> : <div className="memory-placeholder"><Heart fill="currentColor" /></div>}<div><span>{item.type || "Note"} · {item.at ? new Date(`${item.at}T12:00:00`).toLocaleDateDateString() : ""}</span><h3>{item.title}</h3>{item.note && <p>{item.note}</p>}</div></article>)}</div> : <div className="memory-empty"><Camera size={24} /><b>No shared memories yet</b><span>Add the first little moment you want to keep.</span></div>}
      {open && <div className="modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}><form className="memory-modal" onSubmit={save}><button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close"><X /></button><div className="eyebrow">SAVE A MOMENT</div><h2>A little something to remember</h2><label>Title<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Our lovely afternoon" /></label><label>Note<textarea value={note} onChange={e => setNote(e.target.value)} placeholder="What made it special?" /></label><label>Photo <span>(optional)</span><input type="file" accept="image/*" onChange={choosePhoto} /></label>{photo && <img className="memory-photo-preview" src={photo} alt="Selected memory preview" />}{error && <div className="auth-error" role="alert">{error}</div>}<button className="btn btn-primary btn-wide" disabled={saving}>{saving ? "Saving…" : "Save shared memory"}</button></form></div>}
    </div>
  );
}
