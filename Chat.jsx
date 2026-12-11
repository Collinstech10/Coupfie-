import { useEffect, useRef, useState } from "react";
import { Send, Phone, Smile, ArrowLeft, LoaderCircle, RefreshCw, Paperclip, Download, X, CheckCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "./useStore";
import Avatar from "./Avatar";
import { requireSupabase } from "./supabase";

export default function Chat() {
  const messages = useStore(s => s.messages || []);
  const send = useStore(s => s.sendMessage);
  const user = useStore(s => s.user);
  const couple = useStore(s => s.couple || {});
  const coupleId = useStore(s => s.coupleId);
  const ownerId = useStore(s => s.coupleOwnerId);
  const syncReady = useStore(s => s.syncReady);
  const refresh = useStore(s => s.refreshSharedData);
  const sendMedia = useStore(s => s.sendChatMedia);
  const [text, setText] = useState("");
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState("");
  const [mediaUrls, setMediaUrls] = useState({});
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef(null);
  const fileInput = useRef(null);
  const typingChannel = useRef(null);
  const typingTimer = useRef(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  useEffect(() => {
    if (coupleId && syncReady) refresh().catch(cause => setError(cause.message || "Could not load messages."));
  }, [coupleId, syncReady, refresh]);

  useEffect(() => {
    if (!coupleId || !user?.id) return;
    const db = requireSupabase();
    let active = true;
    const channel = db.channel(`chat-live-${coupleId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload?.senderId === user.id) return;
        setPartnerTyping(Boolean(payload?.typing));
        window.clearTimeout(typingTimer.current);
        if (payload?.typing) typingTimer.current = window.setTimeout(() => setPartnerTyping(false), 2500);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_receipts" }, () => {
        if (active) refresh().catch(cause => setError(cause.message || "Could not refresh read receipts."));
      })
      .subscribe(status => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setError("Live chat updates are unavailable. Check that the chat migration is applied.");
        }
      });
    typingChannel.current = channel;
    return () => {
      active = false;
      window.clearTimeout(typingTimer.current);
      typingChannel.current = null;
      db.removeChannel(channel);
    };
  }, [coupleId, user?.id, refresh]);

  useEffect(() => {
    if (!coupleId || !user?.id) return;
    const unread = messages.filter(message => message.senderId !== user.id && !message.readByMe).map(message => message.id);
    if (unread.length) {
      useStore.getState().markMessagesRead(unread).catch(cause => setError(cause.message || "Could not update message read status."));
    }
  }, [messages, coupleId, user?.id]);

  useEffect(() => {
    let active = true;
    async function resolveMedia() {
      const db = requireSupabase();
      const entries = await Promise.all(messages.filter(message => message.mediaPath).map(async message => {
        const { data } = await db.storage.from("couple-chat").createSignedUrl(message.mediaPath, 3600);
        return [message.id, data?.signedUrl || ""];
      }));
      if (active) setMediaUrls(Object.fromEntries(entries));
    }
    resolveMedia().catch(() => {});
    return () => { active = false; };
  }, [messages]);

  async function submit(event) {
    event.preventDefault();
    if ((!text.trim() && !mediaFile) || busy) return;
    setBusy(true); setError("");
    try {
      if (mediaFile) {
        await sendMedia(mediaFile, text);
        setMediaFile(null);
        setMediaPreview("");
        if (fileInput.current) fileInput.current.value = "";
      } else {
        await send(text.trim());
      }
      setText("");
    }
    catch (cause) { setError(cause.message || "Message could not be sent. Check the Supabase setup and try again."); }
    finally { setBusy(false); }
  }

  function chooseMedia(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setError("Choose a photo or video.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("Choose a photo or video smaller than 25 MB.");
      return;
    }
    setMediaFile(file);
    setMediaPreview(URL.createObjectURL(file));
    setError("");
  }

  async function downloadMedia(message) {
    const url = mediaUrls[message.id];
    if (!url) return;
    const response = await fetch(url);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const extension = (message.mediaType || "").split("/")[1]?.replace("jpeg", "jpg") || "jpg";
    anchor.href = objectUrl;
    anchor.download = `coupfie-${message.id}.${extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }

  function updateText(value) {
    setText(value);
    typingChannel.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { senderId: user?.id, typing: Boolean(value.trim()) }
    });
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
        {messages.map(message => {
          const url = mediaUrls[message.id];
          const isVideo = message.type === "video" || message.mediaType?.startsWith("video/");
          return <div key={message.id} className={`message-row ${message.senderId === user?.id ? "mine" : "theirs"}`}>
            <div className={`bubble ${url ? "bubble-media" : ""}`}>
              {url && (isVideo ? <video src={url} controls playsInline preload="metadata" /> : <img src={url} alt={message.text || "Shared photo"} />)}
              {message.text && <p>{message.text}</p>}
              {url && <button type="button" className="chat-media-download" onClick={() => downloadMedia(message)}><Download size={13} /> Download</button>}
              <small>{new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{message.senderId === user?.id && <CheckCheck className={message.readByPartner ? "chat-read-tick is-read" : "chat-read-tick"} size={14} aria-label={message.readByPartner ? "Seen" : "Sent"} />}</small>
            </div>
          </div>;
        })}
        <div ref={end} />
      </div>
      {partnerTyping && <div className="chat-typing" role="status"><span /><span /><span /><b>{partnerName || "Your person"} is typing</b></div>}
      {error && <div className="chat-error" role="alert"><span>{error}</span><button type="button" onClick={() => { setError(""); refresh().catch(e => setError(e.message)); }} aria-label="Retry loading"><RefreshCw size={14} /></button></div>}
      {mediaPreview && <div className="chat-media-preview">{mediaFile?.type.startsWith("video/") ? <video src={mediaPreview} muted /> : <img src={mediaPreview} alt="Attachment preview" />}<button type="button" onClick={() => { setMediaFile(null); setMediaPreview(""); if (fileInput.current) fileInput.current.value = ""; }} aria-label="Remove attachment"><X size={15} /></button></div>}
      <form className="chat-composer" onSubmit={submit}><input ref={fileInput} className="chat-file-input" type="file" accept="image/*,video/*" onChange={chooseMedia} /><button type="button" className="emoji-button" onClick={() => fileInput.current?.click()} aria-label="Attach photo or video"><Paperclip /></button><button type="button" className="emoji-button" onClick={() => setText(value => `${value} ❤️`)} aria-label="Add heart"><Smile /></button><input value={text} onChange={event => updateText(event.target.value)} placeholder={mediaFile ? "Add a caption…" : "Write something sweet…"} aria-label="Message" /><button className="send-button" disabled={(!text.trim() && !mediaFile) || busy} aria-label="Send message">{busy ? <LoaderCircle size={18} className="chat-spinner" /> : <Send size={18} />}</button></form>
    </div>
  );
}
