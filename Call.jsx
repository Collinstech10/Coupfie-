import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

export default function Call() {
  const navigate = useNavigate();
  const user = useStore(s => s.user);
  const coupleId = useStore(s => s.coupleId);
  const couple = useStore(s => s.couple);
  const ownerId = useStore(s => s.coupleOwnerId);
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [status, setStatus] = useState("Preparing secure call…");
  const [error, setError] = useState("");
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const peer = useRef(null);
  const stream = useRef(null);
  const channel = useRef(null);

  useEffect(() => {
    if (!coupleId) { setError("Pair your account before calling."); return; }
    let disposed = false;
    const db = requireSupabase();

    async function start() {
      try {
        stream.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        if (disposed) { stream.current.getTracks().forEach(track => track.stop()); return; }
        if (localVideo.current) localVideo.current.srcObject = stream.current;

        peer.current = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
        stream.current.getTracks().forEach(track => peer.current.addTrack(track, stream.current));
        peer.current.ontrack = event => { if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0]; setConnected(true); setStatus("Connected"); };
        peer.current.onicecandidate = async event => {
          if (event.candidate) await db.from("call_signals").insert({ couple_id: coupleId, sender_id: user.id, kind: "candidate", payload: event.candidate.toJSON() });
        };

        channel.current = db.channel(`call-${coupleId}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "call_signals", filter: `couple_id=eq.${coupleId}` }, async payload => {
            const row = payload.new;
            if (!row || row.sender_id === user.id) return;
            if (row.kind === "offer") {
              await peer.current.setRemoteDescription(row.payload);
              const answer = await peer.current.createAnswer();
              await peer.current.setLocalDescription(answer);
              await db.from("call_signals").insert({ couple_id: coupleId, sender_id: user.id, kind: "answer", payload: answer });
              setStatus("Connecting…");
            } else if (row.kind === "answer") {
              await peer.current.setRemoteDescription(row.payload);
              setStatus("Connecting…");
            } else if (row.kind === "candidate") {
              await peer.current.addIceCandidate(row.payload);
            }
          }).subscribe();

        const offer = await peer.current.createOffer();
        await peer.current.setLocalDescription(offer);
        await db.from("call_signals").insert({ couple_id: coupleId, sender_id: user.id, kind: "offer", payload: offer });
        setStatus("Waiting for your partner…");
      } catch (cause) { setError(cause.message || "Camera and microphone permission are required for a call."); }
    }

    start();
    return () => {
      disposed = true;
      stream.current?.getTracks().forEach(track => track.stop());
      peer.current?.close();
      if (channel.current) db.removeChannel(channel.current);
    };
  }, [coupleId, user?.id]);

  useEffect(() => {
    if (!connected) return;
    const timer = setInterval(() => setSeconds(value => value + 1), 1000);
    return () => clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    stream.current?.getAudioTracks().forEach(track => { track.enabled = !muted; });
  }, [muted]);

  useEffect(() => {
    stream.current?.getVideoTracks().forEach(track => { track.enabled = videoOn; });
  }, [videoOn]);

  const partnerName = user?.id === ownerId ? couple.nameB : couple.nameA;
  function endCall() { navigate("/chat"); }

  return (
    <div className="real-call-page">
      <div className="call-videos"><video ref={remoteVideo} autoPlay playsInline /><video ref={localVideo} autoPlay muted playsInline /></div>
      <div className="call-overlay"><div><b>{partnerName || "Your partner"}</b><small>{error || status}{connected ? ` · ${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}` : ""}</small></div></div>
      <div className="call-controls"><button className={muted ? "control-active" : ""} onClick={() => setMuted(value => !value)} aria-label="Toggle microphone">{muted ? <MicOff /> : <Mic />}</button><button className={!videoOn ? "control-active" : ""} onClick={() => setVideoOn(value => !value)} aria-label="Toggle camera">{videoOn ? <Video /> : <VideoOff />}</button><button className="hangup" onClick={endCall} aria-label="End call"><PhoneOff /></button></div>
    </div>
  );
}
