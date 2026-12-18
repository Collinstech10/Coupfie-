import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import { requireSupabase } from "./supabase";
import { useStore } from "./useStore";

export default function Call() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const user = useStore(s => s.user);
  const coupleId = useStore(s => s.coupleId);
  const couple = useStore(s => s.couple || {});
  const ownerId = useStore(s => s.coupleOwnerId);
  const routeCallId = params.get("callId");
  const mediaMode = params.get("media") === "audio" ? "audio" : "video";
  const [sessionId, setSessionId] = useState(routeCallId);
  const [incomingCall, setIncomingCall] = useState(null);
  const [status, setStatus] = useState("Ready to call");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const peer = useRef(null);
  const stream = useRef(null);
  const channel = useRef(null);
  const incomingCandidates = useRef([]);
  const seenSignals = useRef(new Set());
  const remoteSet = useRef(false);
  const role = useRef(null);
  const alive = useRef(true);
  const terminalHandled = useRef(false);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // Keep the active session in sync when a notification or incoming-call banner
  // changes the query string without remounting the route.
  useEffect(() => {
    if (routeCallId && routeCallId !== sessionId) setSessionId(routeCallId);
  }, [routeCallId, sessionId]);

  useEffect(() => {
    if (!user?.id || !coupleId || sessionId) return;
    let db;
    try { db = requireSupabase(); }
    catch (cause) { setError(cause.message || "Call service is unavailable."); return; }
    let active = true;
    const loadIncoming = async () => {
      const { data, error: incomingError } = await db.from("call_sessions")
        .select("id, caller_id, status, media_mode, created_at")
        .eq("callee_id", user.id).eq("couple_id", coupleId).eq("status", "ringing")
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!active) return;
      if (incomingError) { setError(incomingError.message); return; }
      setIncomingCall(data || null);
    };
    loadIncoming();
    const channel = db.channel(`call-screen-incoming-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "call_sessions", filter: `callee_id=eq.${user.id}` }, loadIncoming)
      .subscribe();
    return () => { active = false; db.removeChannel(channel); };
  }, [user?.id, coupleId, sessionId]);

  async function answerIncomingCall() {
    if (!incomingCall) return;
    const mode = incomingCall.media_mode === "audio" ? "audio" : "video";
    setIncomingCall(null);
    setSessionId(incomingCall.id);
    navigate(`/call?callId=${incomingCall.id}&media=${mode}`, { replace: true });
  }

  async function declineIncomingCall() {
    if (!incomingCall) return;
    const callId = incomingCall.id;
    setIncomingCall(null);
    const { error: declineError } = await requireSupabase().from("call_sessions")
      .update({ status: "declined", ended_at: new Date().toISOString() }).eq("id", callId).eq("callee_id", user.id);
    if (declineError) setError(declineError.message || "Could not decline the call.");
  }

  useEffect(() => {
    if (!sessionId || !user?.id) return;
    const db = requireSupabase();
    let timer;
    let cancelled = false;

    async function setup() {
      try {
        setStatus("Preparing your call…");
        setError("");
        remoteSet.current = false;
        incomingCandidates.current = [];
        seenSignals.current.clear();
        const { data: call, error: callError } = await db.from("call_sessions").select("*").eq("id", sessionId).maybeSingle();
        if (callError) throw callError;
        if (!call) throw new Error("This call link is no longer valid. Start a new call from Coupfie.");
        if (call.caller_id !== user.id && call.callee_id !== user.id) throw new Error("You are not a participant in this call.");
        if (["ended", "declined"].includes(call.status)) throw new Error("This call has already ended.");
        role.current = call.caller_id === user.id ? "caller" : "callee";
        terminalHandled.current = false;
        setSeconds(0);
        if (role.current === "caller") {
          setStatus(call.status === "connecting" ? "Answered · connecting…" : "Ringing…");
        }
        if (role.current === "callee" && call.status === "ringing") {
          const { error: updateError } = await db.from("call_sessions").update({ status: "connecting" }).eq("id", sessionId);
          if (updateError) throw updateError;
        }

        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls require HTTPS and a browser with camera and microphone support.");
        stream.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: mediaMode === "video" });
        if (cancelled || !alive.current) { stream.current.getTracks().forEach(track => track.stop()); return; }
        if (localVideo.current) localVideo.current.srcObject = stream.current;
        const iceServers = [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" }
        ];
        if (import.meta.env.VITE_TURN_URL) {
          const turnServer = {
            urls: import.meta.env.VITE_TURN_URL.split(",").map(url => url.trim()).filter(Boolean)
          };
          if (import.meta.env.VITE_TURN_USERNAME) turnServer.username = import.meta.env.VITE_TURN_USERNAME;
          if (import.meta.env.VITE_TURN_CREDENTIAL) turnServer.credential = import.meta.env.VITE_TURN_CREDENTIAL;
          if (turnServer.urls.length) iceServers.push(turnServer);
        }
        peer.current = new RTCPeerConnection({ iceServers });
        stream.current.getTracks().forEach(track => peer.current.addTrack(track, stream.current));
        const markConnected = () => {
          setStatus("Connected");
          db.from("call_sessions").update({ status: "connected" })
            .eq("id", sessionId).in("status", ["ringing", "connecting"])
            .then(({ error: statusError }) => {
              if (statusError && alive.current) setError(statusError.message || "Call connected, but its status could not sync.");
            });
        };
        peer.current.ontrack = event => {
          if (remoteVideo.current) {
            remoteVideo.current.srcObject = event.streams[0] || new MediaStream([event.track]);
            remoteVideo.current.play().then(() => setAudioBlocked(false)).catch(() => setAudioBlocked(true));
          }
          markConnected();
        };
        peer.current.onconnectionstatechange = () => {
          const state = peer.current?.connectionState;
          if (state === "connected") {
            markConnected();
            if (!timer) timer = setInterval(() => setSeconds(value => value + 1), 1000);
          } else if (state === "connecting") setStatus(role.current === "caller" ? "Answered · connecting…" : "Connecting securely…");
          else if (state === "disconnected") setStatus("Reconnecting…");
          else if (state === "failed") {
            setStatus("Connection failed");
            setError("Could not connect between these networks. Configure a TURN relay (VITE_TURN_URL, VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL) in Vercel and redeploy.");
          }
        };

        async function applySignal(signal) {
          if (!signal || signal.sender_id === user.id || seenSignals.current.has(signal.id)) return;
          if (signal.kind === "offer" && role.current === "callee") {
            await peer.current.setRemoteDescription(signal.payload);
            remoteSet.current = true;
            for (const candidate of incomingCandidates.current.splice(0)) await peer.current.addIceCandidate(candidate);
            const answer = await peer.current.createAnswer();
            await peer.current.setLocalDescription(answer);
            const { error } = await db.from("call_signals").insert({ call_id: sessionId, sender_id: user.id, kind: "answer", payload: answer });
            if (error) throw error;
          } else if (signal.kind === "answer" && role.current === "caller") {
            await peer.current.setRemoteDescription(signal.payload); remoteSet.current = true;
            for (const candidate of incomingCandidates.current.splice(0)) await peer.current.addIceCandidate(candidate);
          } else if (signal.kind === "candidate") {
            if (remoteSet.current) await peer.current.addIceCandidate(signal.payload); else incomingCandidates.current.push(signal.payload);
          }
          seenSignals.current.add(signal.id);
        }

        peer.current.onicecandidate = async event => {
          if (!event.candidate) return;
          const { error } = await db.from("call_signals").insert({ call_id: sessionId, sender_id: user.id, kind: "candidate", payload: event.candidate.toJSON() });
          if (error && alive.current) setError(error.message);
        };
        channel.current = db.channel(`call-signals-${sessionId}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "call_signals", filter: `call_id=eq.${sessionId}` }, payload => applySignal(payload.new).catch(cause => setError(cause.message)))
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "call_sessions", filter: `id=eq.${sessionId}` }, payload => {
            const nextStatus = payload.new.status;
            if (nextStatus === "connecting" && role.current === "caller") {
              setStatus("Answered · connecting…");
            }
            if (nextStatus === "ringing" && role.current === "caller") {
              setStatus("Ringing…");
            }
            if (["ended", "declined"].includes(nextStatus) && !terminalHandled.current) {
              terminalHandled.current = true;
              setStatus(nextStatus === "declined" ? "Call declined" : "Call ended");
              clearInterval(timer);
              stream.current?.getTracks().forEach(track => track.stop());
              peer.current?.close();
              if (channel.current) db.removeChannel(channel.current);
              window.setTimeout(() => {
                if (alive.current) navigate("/chat", { replace: true });
              }, 700);
            }
          })
          .subscribe(async state => {
          if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
            setStatus("Call connection unavailable");
            setError("Call signaling could not connect. Check your connection and try again.");
            return;
          }
          if (state === "CLOSED") {
            setStatus("Call signaling disconnected");
          }
          if (state === "SUBSCRIBED") {
            try {
              const { data: signals, error: signalsError } = await db.from("call_signals").select("*").eq("call_id", sessionId).order("created_at");
              if (signalsError) throw signalsError;
              for (const signal of signals || []) await applySignal(signal);
              if (role.current === "caller" && !signals?.some(signal => signal.kind === "offer" && signal.sender_id === user.id)) {
                const offer = await peer.current.createOffer();
                await peer.current.setLocalDescription(offer);
                const { error: offerError } = await db.from("call_signals").insert({ call_id: sessionId, sender_id: user.id, kind: "offer", payload: offer });
                if (offerError) throw offerError;
                setStatus("Ringing…");
              }
            } catch (cause) {
              setError(cause.message || "Call signaling failed.");
            }
          }
        });
      } catch (cause) {
        if (!cancelled && alive.current) {
          setError(cause?.message || "Allow camera and microphone access, then try again.");
          setStatus("Call unavailable");
        }
      }
    }
    setup();
    return () => {
      cancelled = true;
      clearInterval(timer);
      stream.current?.getTracks().forEach(track => track.stop());
      peer.current?.close();
      if (channel.current) db.removeChannel(channel.current);
    };
  }, [sessionId, user?.id, mediaMode]);

  useEffect(() => { stream.current?.getAudioTracks().forEach(track => { track.enabled = !muted; }); }, [muted]);
  useEffect(() => { stream.current?.getVideoTracks().forEach(track => { track.enabled = videoOn; }); }, [videoOn]);

  async function startCall(mode) {
    setError("");
    if (!coupleId || !user?.id) { setError("Create or join a shared couple space first."); return; }
    try {
      const { data: coupleRow, error: coupleError } = await requireSupabase().from("couples").select("owner_id, partner_id").eq("id", coupleId).single();
      if (coupleError) throw coupleError;
      if (!coupleRow) throw new Error("Could not load your shared space.");
      const calleeId = coupleRow.owner_id === user.id ? coupleRow.partner_id : coupleRow.owner_id;
      if (!calleeId) { setError("Your partner has not joined this couple space yet."); return; }
      const { data, error: createError } = await requireSupabase().from("call_sessions").insert({ couple_id: coupleId, caller_id: user.id, callee_id: calleeId, status: "ringing", media_mode: mode }).select().single();
      if (createError) throw createError;
      setSessionId(data.id); setStatus("Calling your partner…"); navigate(`/call?callId=${data.id}&media=${mode}`, { replace: true });
    } catch (cause) { setError(cause.message || "Could not start the call."); }
  }

  async function endCall() {
    terminalHandled.current = true;
    try {
      if (sessionId) {
        const db = requireSupabase();
        await db.from("call_sessions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", sessionId).in("status", ["ringing", "connecting"]);
        await db.from("call_sessions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", sessionId).eq("status", "connected");
      }
    } finally {
      stream.current?.getTracks().forEach(track => track.stop());
      peer.current?.close();
      if (channel.current) requireSupabase().removeChannel(channel.current);
      navigate("/chat", { replace: true });
    }
  }

  if (!params.get("callId") && !sessionId) return createPortal(<main className="screen-page call-start call-start-redesign"><div className="call-start-orbit"><span>♡</span><i>✦</i><b>2</b></div><div className="eyebrow">A LITTLE CLOSER</div><h1>Make their day.<br /><em>Call your person.</em></h1><p className="muted">A private space for the voices and faces you never get tired of.</p>{incomingCall && <section className="incoming-call-card call-incoming-redesign"><div className="call-incoming-icon">{incomingCall.media_mode === "audio" ? <Mic /> : <Video />}</div><div><span className="eyebrow">INCOMING CALL</span><b>Your person is calling</b><p>{incomingCall.media_mode === "audio" ? "Voice call" : "Video call"} · Just the two of you</p></div><div className="call-start-actions"><button className="btn btn-primary" onClick={answerIncomingCall}>Answer</button><button className="btn call-decline" onClick={declineIncomingCall}>Decline</button></div></section>}{error && <div className="auth-error">{error}</div>}<section className="call-choice-card"><span className="eyebrow">CHOOSE YOUR MOMENT</span><button className="call-choice call-choice-audio" onClick={() => startCall("audio")}><span className="call-choice-icon"><Mic size={21} /></span><span><b>Voice call</b><small>Just hear their voice</small></span><i>→</i></button><button className="call-choice call-choice-video" onClick={() => startCall("video")}><span className="call-choice-icon"><Video size={21} /></span><span><b>Video call</b><small>See that lovely face</small></span><i>→</i></button></section><p className="call-permission-note">Calls need microphone access. Video calls also need camera access. For the best connection, use a stable network.</p></main>, document.body);

  const partnerName = couple.partnerName || (user?.id === ownerId ? couple.nameB : couple.nameA);
  return createPortal(<main className={`real-call-page call-stage-redesign ${mediaMode === "audio" ? "call-audio-mode" : ""}`} role="region" aria-label="Active Coupfie call"><div className="call-stage-top"><button type="button" onClick={endCall} aria-label="Leave call"><PhoneOff size={18} /></button><span>COUPFIE PRIVATE CALL</span><i>♡</i></div><div className="call-videos"><video ref={remoteVideo} autoPlay playsInline /><video ref={localVideo} autoPlay muted playsInline /></div><div className="call-overlay"><span className="call-live-pill"><i /> {status}</span><b>{partnerName || "Your partner"}</b><small>{error || (audioBlocked ? "Tap to enable audio" : "Together, even from miles away")} · {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</small></div>{audioBlocked && <button className="call-audio-unlock" onClick={() => remoteVideo.current?.play().then(() => setAudioBlocked(false)).catch(() => {})}>Tap to enable call audio</button>}{error && <div className="call-error">{error}</div>}<div className="call-controls"><button className={muted ? "control-active" : ""} onClick={() => setMuted(v => !v)} aria-label={muted ? "Unmute microphone" : "Mute microphone"}>{muted ? <MicOff /> : <Mic />}</button>{mediaMode === "video" && <button className={!videoOn ? "control-active" : ""} onClick={() => setVideoOn(v => !v)} aria-label={videoOn ? "Turn camera off" : "Turn camera on"}>{videoOn ? <Video /> : <VideoOff />}</button>}<button className="hangup" onClick={endCall} aria-label="End call"><PhoneOff /></button></div></main>, document.body);
}
