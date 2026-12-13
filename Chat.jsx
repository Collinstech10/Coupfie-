import { Fragment, useEffect, useRef, useState } from "react";
import { Send, Phone, Heart, ArrowLeft, LoaderCircle, RefreshCw, Paperclip, Download, X, CheckCheck, LockKeyhole } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "./useStore";
import Avatar from "./Avatar";
import { requireSupabase } from "./supabase";
import LoadingScreen from "./LoadingScreen";

function getDayLabel(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}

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
  const messagesViewport = useRef(null);
  const stickToBottom = useRef(true);
  const fileInput = useRef(null);
  const typingChannel = useRef(null);
  const typingTimer = useRef(null);

  useEffect(() => {
    const viewport = messagesViewport.current;
    if (viewport && stickToBottom.current) {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: "auto" });
    }
  }, [messages, partnerTyping, mediaUrls]);

  useEffect(() => {
    const visualViewport = window.visualViewport;
    const updateViewportHeight = () => {
      const height = visualViewport?.height || window.innerHeight;
      document.documentElement.style.setProperty("--coupfie-chat-vh", `${height}px`);
    };
    updateViewportHeight();
    visualViewport?.addEventListener("resize", updateViewportHeight);
    window.addEventListener("resize", updateViewportHeight);
    return () => {
      visualViewport?.removeEventListener("resize", updateViewportHeight);
      window.removeEventListener("resize", updateViewportHeight);
      document.documentElement.style.removeProperty("--coupfie-chat-vh");
    };
  }, []);

  function handleMessagesScroll() {
    const viewport = messagesViewport.current;
    if (!viewport) return;
    const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    stickToBottom.current = distanceFromBottom < 120;
  }

  function keepMessagesAtBottom() {
    const viewport = messagesViewport.current;
    if (viewport && stickToBottom.current) {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: "auto" });
    }
  }
  useEffect(() => () => {
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
  }, [mediaPreview]);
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
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("The media download failed.");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const extension = (message.mediaType || "").split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      anchor.href = objectUrl;
      anchor.download = `coupfie-${message.id}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (cause) {
      setError(cause.message || "Could not download this attachment.");
    }
  }

  function updateText(value) {
    setText(value);
    typingChannel.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { senderId: user?.id, typing: Boolean(value.trim()) }
    });
  }

  if (!syncReady) return <LoadingScreen title="Opening your conversation" detail="Bringing your shared moments together…" />;
  if (!coupleId) return <div className="screen-page chat-state"><h1>Your chat is waiting 💗</h1><p className="muted">Create a shared space or join your partner's invite code before sending messages.</p><Link className="btn btn-primary" to="/onboarding">Set up your space</Link></div>;

  const partnerName = couple.partnerName || (user?.id === ownerId ? couple.nameB : couple.nameA);
  let previousDay = "";
  return (
    <div className="chat-screen">
      <header className="chat-heading"><Link to="/home" className="back-icon" aria-label="Back home"><ArrowLeft /></Link><Avatar emoji="💗" size="sm" /><div className="chat-heading-copy"><b>{partnerName || "Your person"}</b><small><LockKeyhole size={11} /> Private conversation</small></div><Link to="/call?new=1" className="chat-call" aria-label="Start a voice or video call"><Phone /></Link></header>
      <div className="chat-privacy-strip"><LockKeyhole size={12} /><span>This conversation is just for the two of you</span></div><div ref={messagesViewport} onScroll={handleMessagesScroll} className="messages" role="log" aria-label={`Conversation with ${partnerName || "your person"}`} aria-relevant="additions text">
        {messages.length === 0 && <div className="chat-empty"><span className="chat-empty-heart">♡</span><b>Your conversation starts here</b><span>Send a hello, share a photo, or tell them something on your mind.</span></div>}
        {messages.map(message => {
          const url = mediaUrls[message.id];
          const isVideo = message.type === "video" || message.mediaType?.startsWith("video/");
          const day = getDayLabel(message.at);
          const showDay = day !== previousDay;
          previousDay = day;
          return <Fragment key={message.id}>
            {showDay && <div className="chat-day-divider"><span>{day}</span></div>}
            <div className={`message-row ${message.senderId === user?.id ? "mine" : "theirs"}`}>
              <div className={`bubble ${url ? "bubble-media" : ""}`}>
                {url && (isVideo ? <video src={url} controls playsInline preload="metadata" onLoadedMetadata={keepMessagesAtBottom} aria-label="Video from your person" /> : <img src={url} onLoad={keepMessagesAtBottom} alt={message.text && message.text !== "Photo" ? message.text : "Shared photo"} />)}
                {message.text && message.text !== "Photo" && message.text !== "Video" && <p>{message.text}</p>}
                {url && <button type="button" className="chat-media-download" onClick={() => downloadMedia(message)}><Download size={13} /> Save {isVideo ? "video" : "photo"}</button>}
                <small><time dateTime={message.at}>{new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>{message.senderId === user?.id && <span className="chat-delivery-status"><CheckCheck className={message.readByPartner ? "chat-read-tick is-read" : "chat-read-tick"} size={14} aria-hidden="true" /><span>{message.readByPartner ? "Seen" : "Sent"}</span></span>}</small>
              </div>
            </div>
          </Fragment>;
        })}
        <div ref={end} />
        {partnerTyping && <div className="chat-typing" role="status"><span /><span /><span /><b>{partnerName || "Your person"} is typing…</b></div>}
      </div>
      {error && <div className="chat-error" role="alert"><span>{error}</span><button type="button" onClick={() => { setError(""); refresh().catch(e => setError(e.message)); }} aria-label="Retry loading"><RefreshCw size={14} /></button></div>}
      {mediaPreview && <div className="chat-media-preview"><div>{mediaFile?.type.startsWith("video/") ? <video src={mediaPreview} muted /> : <img src={mediaPreview} alt="Attachment preview" />}</div><span>{mediaFile?.name}</span><button type="button" onClick={() => { setMediaFile(null); setMediaPreview(""); if (fileInput.current) fileInput.current.value = ""; }} aria-label="Remove attachment"><X size={15} /></button></div>}
      <form className="chat-composer" onSubmit={submit} aria-label="Send a message"><input ref={fileInput} className="chat-file-input" type="file" accept="image/*,video/*" onChange={chooseMedia} /><button type="button" className="emoji-button" onClick={() => fileInput.current?.click()} aria-label="Attach photo or video"><Paperclip /></button><button type="button" className="emoji-button" onClick={() => setText(value => `${value} ❤️`)} aria-label="Insert a heart"><Heart /></button><input value={text} maxLength={5000} onChange={event => updateText(event.target.value)} placeholder={mediaFile ? "Add a caption…" : "Message your person…"} aria-label="Message" /><button className="send-button" disabled={(!text.trim() && !mediaFile) || busy} aria-label={busy ? "Sending message" : "Send message"}>{busy ? <LoaderCircle size={18} className="chat-spinner" /> : <Send size={18} />}</button></form>
    </div>
  );
}
