import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Device } from "@capacitor/device";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Heart, LogOut, PhoneCall } from "lucide-react";
import BottomNav from "./BottomNav";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";
import { syncPush } from "./push";
import MemoryReplay from "./MemoryReplay";

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const couple = useStore(s => s.couple || {});
  const user = useStore(s => s.user);
  const coupleId = useStore(s => s.coupleId);
  const signOut = useStore(s => s.signOut);
  const [incoming, setIncoming] = useState(null);
  const ringtoneRef = useRef({ context: null, timer: null, oscillators: [] });
  const noNav = ["/", "/welcome", "/onboarding", "/invite"].includes(location.pathname);

  // Every route starts at the top; do not carry the previous screen's scroll offset.
  useLayoutEffect(() => {
    const resetScroll = () => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      const shell = document.querySelector(".app-shell");
      if (shell) shell.scrollTop = 0;
      const page = document.querySelector(".app-shell > .page");
      if (page) page.scrollTop = 0;
    };
    resetScroll();
    requestAnimationFrame(resetScroll);
  }, [location.pathname]);

  useEffect(() => {
    const openFromNotification = event => {
      const target = event.detail?.url;
      if (typeof target === "string" && target.startsWith("/")) navigate(target);
    };
    window.addEventListener("coupfie:native-push-open", openFromNotification);
    return () => window.removeEventListener("coupfie:native-push-open", openFromNotification);
  }, [navigate]);

  // Keep device status fresh across every signed-in screen, not only Coupfie Connect.
  useEffect(() => {
    if (!coupleId || !user?.id) return;
    let active = true;
    let timer;
    let webBattery = null;

    const syncDeviceStatus = async () => {
      try {
        let level = null;
        let charging = false;
        if (Capacitor.isNativePlatform()) {
          const info = await Device.getBatteryInfo();
          if (Number.isFinite(info.batteryLevel)) level = Math.round(info.batteryLevel * 100);
          charging = Boolean(info.isCharging);
        } else if (typeof navigator.getBattery === "function") {
          webBattery = webBattery || await navigator.getBattery();
          level = Math.round(webBattery.level * 100);
          charging = Boolean(webBattery.charging);
        }
        if (!active || level === null) return;
        const { error } = await requireSupabase().from("device_status").upsert({
          user_id: user.id,
          couple_id: coupleId,
          battery_level: level,
          charging,
          is_online: true,
          updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });
        if (error) console.warn("[Coupfie] Device status sync failed:", error.message);
      } catch (error) {
        console.warn("[Coupfie] Device battery status unavailable:", error?.message || error);
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") syncDeviceStatus();
    };
    syncDeviceStatus();
    timer = window.setInterval(syncDeviceStatus, 30000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [coupleId, user?.id]);

  useEffect(() => {
    if (!coupleId || !user?.id) return;

    let syncTimer;
    const refreshSubscription = () => {
      window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(() => {
        syncPush();
      }, 1200);
    };

    // Keep the saved browser subscription current when the app is reopened,
    // connectivity returns, or the PWA service worker is replaced.
    refreshSubscription();
    window.addEventListener("focus", refreshSubscription);
    window.addEventListener("online", refreshSubscription);
    window.addEventListener("pageshow", refreshSubscription);
    document.addEventListener("visibilitychange", refreshSubscription);
    navigator.serviceWorker?.addEventListener("controllerchange", refreshSubscription);

    return () => {
      window.clearTimeout(syncTimer);
      window.removeEventListener("focus", refreshSubscription);
      window.removeEventListener("online", refreshSubscription);
      window.removeEventListener("pageshow", refreshSubscription);
      document.removeEventListener("visibilitychange", refreshSubscription);
      navigator.serviceWorker?.removeEventListener("controllerchange", refreshSubscription);
    };
  }, [coupleId, user?.id]);

  useEffect(() => {
    if (!coupleId || !user?.id) return;
    const db = requireSupabase();
    let alive = true;
    const showIfIncoming = row => {
      if (alive && row?.callee_id === user.id && row?.status === "ringing") setIncoming(row);
    };
    db.from("call_sessions").select("id, caller_id, callee_id, status, media_mode, created_at").eq("couple_id", coupleId).eq("callee_id", user.id).eq("status", "ringing").order("created_at", { ascending: false }).limit(1).maybeSingle().then(({ data }) => showIfIncoming(data));
    const channel = db.channel(`incoming-calls-${user.id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "call_sessions", filter: `couple_id=eq.${coupleId}` }, payload => showIfIncoming(payload.new)).subscribe();
    return () => { alive = false; db.removeChannel(channel); };
  }, [coupleId, user?.id]);

  // Ring locally while the app is open. The OS notification handles background alerts.
  useEffect(() => {
    if (!incoming?.id || location.pathname === "/call") return;
    let stopped = false;
    const audio = ringtoneRef.current;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;

    const stopTone = () => {
      audio.oscillators.forEach(oscillator => {
        try { oscillator.stop(); } catch {}
      });
      audio.oscillators = [];
    };

    const ring = async () => {
      if (stopped) return;
      try {
        if (!audio.context && AudioContextClass) audio.context = new AudioContextClass();
        if (audio.context?.state === "suspended") await audio.context.resume();
        if (!audio.context || audio.context.state !== "running") return;
        stopTone();
        const now = audio.context.currentTime;
        [0, 0.28].forEach((offset, index) => {
          const oscillator = audio.context.createOscillator();
          const gain = audio.context.createGain();
          oscillator.type = "sine";
          oscillator.frequency.value = index === 0 ? 880 : 660;
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.13, now + offset + 0.035);
          gain.gain.setValueAtTime(0.13, now + offset + 0.19);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.25);
          oscillator.connect(gain);
          gain.connect(audio.context.destination);
          oscillator.start(now + offset);
          oscillator.stop(now + offset + 0.27);
          audio.oscillators.push(oscillator);
        });
        if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
      } catch (error) {
        console.warn("[Coupfie] Incoming call ringtone could not start:", error);
      }
    };

    ring();
    audio.timer = window.setInterval(ring, 1800);
    return () => {
      stopped = true;
      window.clearInterval(audio.timer);
      audio.timer = null;
      stopTone();
      if (navigator.vibrate) navigator.vibrate(0);
    };
  }, [incoming?.id, location.pathname]);

  async function logout() {
    await signOut();
    navigate("/welcome", { replace: true });
  }

  async function dismissCall() {
    if (incoming?.id) await requireSupabase().from("call_sessions").update({ status: "declined", ended_at: new Date().toISOString() }).eq("id", incoming.id);
    setIncoming(null);
  }

  return (
    <div className={`app-shell ${noNav ? "app-shell-public" : "app-shell-member"}`}>
      <header className="topbar">
        <div className="brand-mark"><Heart size={18} fill="currentColor" /><span>coupfie</span></div>
        {!noNav && <div className="topbar-actions"><span className="layout-couple">{couple.nameA && couple.nameB ? `${couple.nameA} & ${couple.nameB}` : "Your space"}</span><button className="logout-button" type="button" onClick={logout} title="Log out"><LogOut size={17} /><span>Log out</span></button></div>}
      </header>
      {incoming && <div className="incoming-call"><PhoneCall size={19} /><span><b>Incoming Coupfie call</b><small>Your partner is calling you.</small></span><button onClick={() => { const id = incoming.id; setIncoming(null); navigate(`/call?callId=${id}&media=${incoming.media_mode === "audio" ? "audio" : "video"}`); }}>Answer</button><button className="incoming-decline" onClick={dismissCall} aria-label="Decline call">Decline</button></div>}
      <main className="page"><Outlet /></main>
      {!noNav && <MemoryReplay />}
      {!noNav && <BottomNav />}
    </div>
  );
}
