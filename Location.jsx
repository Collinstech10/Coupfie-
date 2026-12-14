import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, ShieldCheck, Clock } from "lucide-react";
import { useStore } from "./useStore";
import { requireSupabase } from "./supabase";

export default function Location() {
  const navigate = useNavigate();
  const coupleId = useStore(s => s.coupleId);
  const user = useStore(s => s.user);
  const [sharing, setSharing] = useState(false);
  const [position, setPosition] = useState(null);
  const [partnerPosition, setPartnerPosition] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!coupleId || !user) return;
    const db = requireSupabase();
    async function load() {
      const { data } = await db.from("locations").select("*").eq("couple_id", coupleId);
      (data || []).forEach(row => {
        if (row.user_id === user.id) setSharing(row.sharing_enabled);
        else {
          const active = row.sharing_enabled && row.expires_at && new Date(row.expires_at).getTime() > Date.now();
          setPartnerPosition(active ? { latitude: row.latitude, longitude: row.longitude, updated_at: row.updated_at, expires_at: row.expires_at } : null);
        }
      });
    }
    load();
    const channel = db.channel(`location-${coupleId}`).on("postgres_changes", { event: "*", schema: "public", table: "locations", filter: `couple_id=eq.${coupleId}` }, load).subscribe();
    return () => db.removeChannel(channel);
  }, [coupleId, user?.id]);

  async function toggleSharing() {
    setError("");
    if (!coupleId) { setError("Pair your accounts before sharing location."); return; }
    if (!sharing) {
      if (!navigator.geolocation) { setError("This browser does not support location sharing."); return; }
      navigator.geolocation.getCurrentPosition(async point => {
        const latitude = point.coords.latitude;
        const longitude = point.coords.longitude;
        setPosition({ latitude, longitude });
        const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
        const { error: saveError } = await requireSupabase().from("locations").upsert({ couple_id: coupleId, user_id: user.id, latitude, longitude, sharing_enabled: true, expires_at: expiresAt, updated_at: new Date().toISOString() }, { onConflict: "couple_id,user_id" });
        if (saveError) setError(saveError.message); else setSharing(true);
      }, cause => setError(cause.message || "Location permission is required."), { enableHighAccuracy: true });
    } else {
      const { error: saveError } = await requireSupabase().from("locations").update({ sharing_enabled: false, expires_at: null, updated_at: new Date().toISOString() }).eq("couple_id", coupleId).eq("user_id", user.id);
      if (saveError) setError(saveError.message); else setSharing(false);
    }
  }

  return (
    <div className="screen-page">
      <div className="eyebrow">PRIVATE LOCATION</div>
      <h1>Close, even<br /><em>when you're apart.</em></h1>
      {!coupleId ? <div className="safety-card"><ShieldCheck /><div><b>Pair your accounts first</b><p>Location sharing only works inside a shared couple space.</p><button className="text-button" onClick={() => navigate("/onboarding")}>Set up our space</button></div></div> : <>
        <div className="location-status"><div className="status-icon"><MapPin /></div><div><b>{sharing ? "Location sharing is active" : "Location sharing is off"}</b><small>{position ? `${position.latitude.toFixed(4)}, ${position.longitude.toFixed(4)}` : partnerPosition ? `Partner: ${partnerPosition.latitude?.toFixed(4)}, ${partnerPosition.longitude?.toFixed(4)}` : "Only share when you choose"}</small></div><button className={`toggle ${sharing ? "on" : ""}`} onClick={toggleSharing}><i /></button></div>
        {error && <div className="auth-error">{error}</div>}
        <div className="safety-card"><ShieldCheck /><div><b>Private and reversible</b><p>Turn sharing off anytime. Your browser may ask for GPS permission.</p></div></div>
      </>}
    </div>
  );
}
