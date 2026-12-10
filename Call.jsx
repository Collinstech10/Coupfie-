import { useEffect, useRef, useState } from "react";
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
  const [sessionId, setSessionId] = useState(params.get("callId"));
  const [status, setStatus] = useState("Ready to call");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(true);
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

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    if (!sessionId || !user?.id) return;
    const db = requireSupabase();
    let timer;

    async function setup() {
      try {
        const { data: call, error: callError } = await db.from("call_sessions").select("*").eq("id", sessionId).single();
        if (callError) throw callError;
        role.current = call.caller_id === user.id ? "caller" : "callee";
        if (role.current === "callee" && call.status === "ringing") await db.from("call_sessions").update({ status: "connecting" }).eq("id", sessionId);

        stream.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        if (!alive.current) { stream.current.getTracks().forEach(track => track.stop()); return; }
        if (localVideo.current) localVideo.current.srcObject = stream.current;
        peer.current = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
        stream.current.getTracks().forEach(track => peer.current.addTrack(track, stream.current));
        peer.current.ontrack = event => { if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0]; setStatus("Connected"); };

        async function applySignal(signal) {
          if (!signal || signal.sender_id === user.id || seenSignals.current.has(signal.id)) return;
          seenSignals.current.add(signal.id);
          if (signal.kind === "offer" && role.current === "callee") {
            await peer.current.setRemoteDescription(signal.payload);
            remoteSet.current = true;
            for (const candidate of incomingCandidates.current.splice(0)) await peer.current.addIceCandidate(candidate);
            const answer = await peer.current.createAnswer();
            await peer.current.setLocalDescription(answer);
            await db.from("call_signals").insert({ call_id: sessionId, sender_id: user.id, kind: "answer", payload: answer });
          } else if (signal.kind === "answer" && role.current === "caller") {
            await peer.current.setRemoteDescription(signal.payload); remoteSet.current = true;
            for (const candidate of incomingCandidates.current.splice(0)) await peer.current.addIceCandidate(candidate);
          } else if (signal.kind === "candidate") {
            if (remoteSet.current) await peer.current.addIceCandidate(signal.payload); else incomingCandidates.current.push(signal.payload);
          }
        }

        peer.current.onicecandidate = event => { if (event.candidate) db.from("call_signals").insert({ call_id: sessionId, sender_id: user.id, kind: "candidate", payload: event.candidate.toJSON() }); };
        channel.current = db.channel(`call-signals-${sessionId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "call_signals", filter: `call_id=eq.${sessionId}` }, payload => applySignal(payload.new).catch(cause => setError(cause.message))).subscribe(async state => {
          if (state !== "SUBSCRIBED") return;
          const { data: signals } = await db.from("call_signals").select("*").eq("call_id", sessionId).order("created_at");
          for (const signal of signals || []) await applySignal(signal);
          if (role.current === "caller" && !signals?.some(signal => signal.kind === "offer" && signal.sender_id === user.id)) {
            const offer = await peer.current.createOffer(); await peer.current.setLocalDescription(offer);
            await db.from("call_signals").insert({ call_id: sessionId, sender_id: user.id, kind: "offer", payload: offer });
            setStatus("Calling your partner…");
          }
        });
        timer = setInterval(() => setSeconds(value => value + 1), 1000);
      } catch (cause) { setError(cause.message || "Allow camera and microphone access, then try again."); setStatus("Call unavailable"); }
    }
    setup();
    return () => { clearInterval(timer); stream.current?.getTracks().forEach(track => track.stop()); peer.current?.close(); if (channel.current) db.removeChannel(channel.current); };
  }, [sessionId, user?.id]);

  useEffect(() => { stream.current?.getAudioTracks().forEach(track => { track.enabled = !muted; }); }, [muted]);
  useEffect(() => { stream.current?.getVideoTracks().forEach(track => { track.enabled = videoOn; }); }, [videoOn]);

  async function startCall() {
    setError("");
    if (!coupleId || !user?.id) { setError("Create or join a shared couple space first."); return; }
    try {
      const { data: coupleRow } = await requireSupabase().from("couples").select("owner_id, partner_id").eq("id", coupleId).single();
      const calleeId = coupleRow.owner_id === user.id ? coupleRow.partner_id : coupleRow.owner_id;
      if (!calleeId) { setError("Your partner has not joined this couple space yet."); return; }
      const { data, error: createError } = await requireSupabase().from("call_sessions").insert({ couple_id: coupleId, caller_id: user.id, callee_id: calleeId, status: "ringing" }).select().single();
      if (createError) throw createError;
      setSessionId(data.id); setStatus("Calling your partner…"); navigate(`/call?callId=${data.id}`, { replace: true });
    } catch (cause) { setError(cause.message || "Could not start the call."); }
  }

  async function endCall() {
    try { if (sessionId) await requireSupabase().from("call_sessions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", sessionId); }
    finally { stream.current?.getTracks().forEach(track => track.stop()); peer.current?.close(); navigate("/chat"); }
  }

  if (!params.get("callId") && !sessionId) return <div className="screen-page call-start"><div className="eyebrow">VOICE & VIDEO</div><h1>Call your person.</h1><p className="muted">A private browser call for you and your partner.</p>{error && <div className="auth-error">{error}</div>}<button className="btn btn-primary" onClick={startCall}><Video size={18} /> Start video call</button><p className="call-permission-note">Your browser will ask for camera and microphone access.</p></div>;

  const partnerName = user?.id === ownerId ? couple.nameB : couple.nameA;
  return <div className="real-call-page"><div className="call-videos"><video ref={remoteVideo} autoPlay playsInline /><video ref={localVideo} autoPlay muted playsInline /></div><div className="call-overlay"><b>{partnerName || "Your partner"}</b><small>{error || status} · {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</small></div>{error && <div className="call-error">{error}</div>}<div className="call-controls"><button className={muted ? "control-active" : ""} onClick={() => setMuted(v => !v)} aria-label="Toggle microphone">{muted ? <MicOff /> : <Mic />}</button><button className={!videoOn ? "control-active" : ""} onClick={() => setVideoOn(v => !v)} aria-label="Toggle camera">{videoOn ? <Video /> : <VideoOff />}</button><button className="hangup" onClick={endCall} aria-label="End call"><PhoneOff /></button></div></div>;
}
