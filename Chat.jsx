import { useEffect, useRef, useState } from "react";
import { Send, Phone, Smile, ArrowLeft, LoaderCircle, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "./useStore";
import Avatar from "./Avatar";

export default function Chat() {
  const messages = useStore(s => s.messages || []);
  const send = useStore(s => s.sendMessage);
  const user = useStore(s => s.user);
  const couple = useStore(s => s.couple || {});
  const coupleId = useStore(s => s.coupleId);
  const ownerId = useStore(s => s.coupleOwnerId);
  const syncReady = useStore(s => s.syncReady);
  const refresh = useStore(s => s.refreshSharedData);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  useEffect(() => {
    if (coupleId && syncReady) refresh().catch(cause => setError(cause.message || "Could not load messages."));
  }, [coupleId, syncReady, refresh]);

  async function submit(event) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    const message = text.trim();
    setBusy(true); setError("");
    try { await send(message); setText(""); }
    catch (cause) { setError(cause.message || "Message could not be sent. Check the Supabase setup and try again."); }
    finally { setBusy(false); }
  }

  if (!syncReady) return <div className="screen-page chat-state"><LoaderCircle className="chat-spinner" /><h2>Opening your chat…</h2><p className="muted">Loading your private conversation.</p></div>;
  if (!coupleId) return <div className="screen-page chat-state"><h1>Your chat is waiting 💗</h1><p className="muted">Create a shared space or join your partner's invite code before sending messages.</p><Link className="btn btn-primary" to="/onboarding">Set up your space</Link></div>;

  const partnerName = user?.id === ownerId ? couple.nameB : couple.nameA;
  return (
    <div className="chat-screen">
      <div className="chat-heading"><Link to="/home" className="back-icon" aria-label="Back home"><ArrowLeft /></Link><Avatar emoji="💗" size="sm" /><div><b>{partnerName || "Your person"}</b><small>Private shared chat</small></div><Link to="/call?new=1" className="chat-call" aria-label="Start voice or video call"><Phone /></Link></div>
      <div className="chat-date">YOUR CONVERSATION</div>
      <div className="messages">
        {messages.length === 0 && <div className="chat-empty">No messages yet. Send your person a little hello 💗</div>}
        {messages.map(message => <div key={message.id} className={`message-row ${message.senderId === user?.id ? "mine" : "theirs"}`}><div className="bubble">{message.text}<small>{new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></div></div>)}
        <div ref={end} />
      </div>
      {error && <div className="chat-error" role="alert"><span>{error}</span><button type="button" onClick={() => { setError(""); refresh().catch(e => setError(e.message)); }} aria-label="Retry loading"><RefreshCw size={14} /></button></div>}
      <form className="chat-composer" onSubmit={submit}><button type="button" className="emoji-button" onClick={() => setText(value => `${value} ❤️`)} aria-label="Add heart"><Smile /></button><input value={text} onChange={event => setText(event.target.value)} placeholder="Write something sweet…" aria-label="Message" /><button className="send-button" disabled={!text.trim() || busy} aria-label="Send message">{busy ? <LoaderCircle size={18} className="chat-spinner" /> : <Send size={18} />}</button></form>
    </div>
  );
}
