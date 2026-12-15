import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {Capacitor, registerPlugin} from "@capacitor/core";
import {Device} from "@capacitor/device";
import {LocalNotifications} from "@capacitor/local-notifications";
const BackgroundGeolocation = registerPlugin("BackgroundGeolocation");
import {BatteryCharging,Heart,MapPin,Navigation,ShieldCheck,Siren,Moon,History,Zap,Footprints} from "lucide-react";
import {Link} from "react-router-dom";
import {useStore} from "./useStore";
import {requireSupabase} from "./supabase";
import "./connect.css";
import ConnectMap from "./ConnectMap";

const when=v=>v?new Date(v).toLocaleString([],{dateStyle:"medium",timeStyle:"short"}):"—";
export default function Location(){
 const coupleId=useStore(s=>s.coupleId), user=useStore(s=>s.user), couple=useStore(s=>s.couple||{});
 const db=useMemo(()=>requireSupabase(),[]), watch=useRef(null), nativeWatch=useRef(localStorage.getItem("coupfie-bg-location-watcher")||null), saved=useRef(0);
 const [sharing,setSharing]=useState(false),[tracking,setTracking]=useState(false),[mine,setMine]=useState(null),[partner,setPartner]=useState(null),[history,setHistory]=useState([]),[devices,setDevices]=useState([]),[checks,setChecks]=useState([]),[sleep,setSleep]=useState([]),[battery,setBattery]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [start,setStart]=useState(""),[wake,setWake]=useState(""),[quality,setQuality]=useState("good");
 const refresh=useCallback(async()=>{
  if(!coupleId||!user?.id)return;
  const [l,h,d,c,s]=await Promise.all([
   db.from("locations").select("*").eq("couple_id",coupleId),
   db.from("location_history").select("*").eq("couple_id",coupleId).order("recorded_at",{ascending:false}).limit(80),
   db.from("device_status").select("*").eq("couple_id",coupleId),
   db.from("safety_checkins").select("*").eq("couple_id",coupleId).order("created_at",{ascending:false}).limit(10),
   db.from("sleep_logs").select("*").eq("couple_id",coupleId).order("created_at",{ascending:false}).limit(8)
  ]);
  const mineRow=l.data?.find(x=>x.user_id===user.id), partnerRow=l.data?.find(x=>x.user_id!==user.id);
  setSharing(!!(mineRow?.sharing_enabled&&mineRow.expires_at&&new Date(mineRow.expires_at)>new Date()));
  setMine(mineRow||null);setPartner(partnerRow?.sharing_enabled&&partnerRow.expires_at&&new Date(partnerRow.expires_at)>new Date()?partnerRow:null);
  setHistory(h.data||[]);setDevices(d.data||[]);setChecks(c.data||[]);setSleep(s.data||[]);
 },[coupleId,user?.id,db]);
 useEffect(()=>{refresh()},[refresh]);
 useEffect(()=>{let cancelled=false;const resetStaleWatcher=async()=>{const staleId=nativeWatch.current;if(!staleId)return;try{await BackgroundGeolocation.removeWatcher({id:staleId})}catch{}if(cancelled)return;nativeWatch.current=null;localStorage.removeItem("coupfie-bg-location-watcher");setTracking(false)};resetStaleWatcher();return()=>{cancelled=true}},[]);
 useEffect(()=>{if(!coupleId)return;const ch=db.channel("connect-"+coupleId).on("postgres_changes",{event:"*",schema:"public",table:"locations",filter:"couple_id=eq."+coupleId},refresh).on("postgres_changes",{event:"*",schema:"public",table:"device_status",filter:"couple_id=eq."+coupleId},refresh).on("postgres_changes",{event:"INSERT",schema:"public",table:"safety_checkins",filter:"couple_id=eq."+coupleId},refresh).subscribe();return()=>db.removeChannel(ch)},[coupleId,db,refresh]);
 useEffect(()=>{
  let active=true, timer=null, webBattery=null;
  const sync=async()=>{
   try{
    let level=null, charging=false;
    if(Capacitor.isNativePlatform()){
     const info=await Device.getBatteryInfo();
     if(Number.isFinite(info.batteryLevel))level=Math.round(info.batteryLevel*100);
     charging=!!info.isCharging;
    }else if(typeof navigator.getBattery==="function"){
     webBattery=webBattery||await navigator.getBattery();
     level=Math.round(webBattery.level*100);
     charging=!!webBattery.charging;
    }
    if(!active||level===null)return;
    setBattery({level,charging});
    const {error:e}=await db.from("device_status").upsert({
     user_id:user.id,couple_id:coupleId,battery_level:level,charging,
     is_online:true,updated_at:new Date().toISOString()
    },{onConflict:"user_id"});
    if(e)console.warn("Coupfie battery status sync failed:",e.message);
   }catch(e){console.warn("Coupfie battery status unavailable:",e?.message||e)}
  };
  const onVisible=()=>{if(document.visibilityState==="visible")sync()};
  if(coupleId&&user?.id){
   sync();
   timer=setInterval(sync,30000);
   document.addEventListener("visibilitychange",onVisible);
  }
  return()=>{
   active=false;
   if(timer)clearInterval(timer);
   document.removeEventListener("visibilitychange",onVisible);
  };
 },[coupleId,user?.id,db]);
 const savePoint=useCallback(async p=>{const c=p.coords,now=Date.now();setMine({latitude:c.latitude,longitude:c.longitude,updated_at:new Date(now).toISOString()});if(now-saved.current<30000)return;saved.current=now;
  const speed=Number.isFinite(c.speed)&&c.speed>=0?Math.round(c.speed*3.6):null;
  const [a,b]=await Promise.all([
   db.from("locations").upsert({couple_id:coupleId,user_id:user.id,latitude:c.latitude,longitude:c.longitude,sharing_enabled:true,expires_at:new Date(now+7200000).toISOString(),updated_at:new Date(now).toISOString()},{onConflict:"couple_id,user_id"}),
   db.from("location_history").insert({couple_id:coupleId,user_id:user.id,latitude:c.latitude,longitude:c.longitude,accuracy_m:c.accuracy||null,speed_kmh:speed})
  ]);if(a.error||b.error)setError(a.error?.message||b.error?.message);refresh();
 },[coupleId,user?.id,db,refresh]);
 const startTracking=async()=>{
  setError("");
  if(!window.confirm("Share your live location with your paired partner, including while Coupfie is in the background? Android will show a persistent location notification. You can stop sharing at any time."))return;
  if(Capacitor.isNativePlatform()){
   try{
    const notice=await LocalNotifications.requestPermissions();
    if(notice.display!=="granted")throw new Error("Allow notifications so Android can show the location-sharing indicator.");
    const id=await BackgroundGeolocation.addWatcher({
     backgroundTitle:"Coupfie location sharing is on",
     backgroundMessage:"Your live location is being shared with your partner. Open Coupfie to stop.",
     requestPermissions:true,
     stale:false,
     distanceFilter:25
    },(location,error)=>{
     if(error){setError(error.message||"Background GPS error.");return}
     if(location)savePoint({coords:{latitude:location.latitude,longitude:location.longitude,accuracy:location.accuracy,speed:location.speed},timestamp:location.time});
    });
    nativeWatch.current=id;localStorage.setItem("coupfie-bg-location-watcher",id);setTracking(true);
   }catch(e){setError(e?.message||"Could not start background location. Check app permissions.");}
   return;
  }
  if(!navigator.geolocation){setError("GPS is not supported on this device.");return}
  navigator.geolocation.getCurrentPosition(p=>{savePoint(p);watch.current=navigator.geolocation.watchPosition(savePoint,e=>setError(e.message),{enableHighAccuracy:true,maximumAge:10000,timeout:20000});setTracking(true)},e=>setError(e.message||"Allow location permission."),{enableHighAccuracy:true,timeout:20000})
 };
 const stopTracking=async()=>{
  if(nativeWatch.current){try{await BackgroundGeolocation.removeWatcher({id:nativeWatch.current})}catch(e){setError(e?.message||"Could not stop native tracking.")}nativeWatch.current=null;localStorage.removeItem("coupfie-bg-location-watcher")}
  if(watch.current!==null)navigator.geolocation.clearWatch(watch.current);
  watch.current=null;setTracking(false);
  const {error:e}=await db.from("locations").upsert({couple_id:coupleId,user_id:user.id,sharing_enabled:false,expires_at:null,updated_at:new Date().toISOString()},{onConflict:"couple_id,user_id"});
  if(e)setError(e.message);refresh()
 };
 const checkin=async kind=>{setBusy(true);const {error:e}=await db.from("safety_checkins").insert({couple_id:coupleId,user_id:user.id,kind});if(e)setError(e.message);else refresh();setBusy(false)};
 const saveSleep=async e=>{e.preventDefault();setBusy(true);const {error:x}=await db.from("sleep_logs").insert({couple_id:coupleId,user_id:user.id,sleep_start:new Date(start).toISOString(),wake_time:new Date(wake).toISOString(),quality});if(x)setError(x.message);else{setStart("");setWake("");refresh()}setBusy(false)};
 const mapUrl=p=>p&&`https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=16/${p.latitude}/${p.longitude}`;
 const partnerDevice=devices.find(x=>x.user_id!==user?.id),speed=history.find(x=>x.user_id===user?.id)?.speed_kmh;
 const anniversary=couple.anniversaryDate||couple.anniversary_date,days=anniversary?Math.max(0,Math.floor((Date.now()-new Date(anniversary+"T00:00:00"))/86400000)):null;
 if(!coupleId)return <section className="connect-page"><h1>Coupfie Connect</h1><p>Pair your accounts to use these private features.</p><Link to="/onboarding">Create your couple space</Link></section>;
 return <section className="connect-page">
  <header className="connect-hero"><small><Heart size={14}/> COUPFIE CONNECT</small><h1>Close, wherever<br/><em>life takes you.</em></h1><p>Private location and safety tools, always under your control.</p>{days!==null&&<b className="connect-days">{days.toLocaleString()} days together</b>}</header>
  {error&&<div className="connect-error" role="alert">{error}</div>}
  <article className="connect-card"><h2><MapPin/> Live location <small>{sharing?"SHARING ON":"SHARING OFF"}</small></h2><p>On Android, native background GPS keeps updating with a visible notification. Web tracking only works while the page stays active. Shared points expire after two hours.</p><ConnectMap mine={mine} partner={partner} myName={couple.myName || "You"} partnerName={couple.partnerName || "Your partner"} />\n  <div className="connect-pair"><span><b>You</b><small>{mine?when(mine.updated_at):"No GPS point yet"}</small></span><span><b>Partner</b><small>{partner?when(partner.updated_at):"Not sharing right now"}</small></span></div>{mine?.latitude&&<a href={mapUrl(mine)} target="_blank" rel="noreferrer"><Navigation/> Open my map</a>}{partner?.latitude&&<a href={mapUrl(partner)} target="_blank" rel="noreferrer"><Navigation/> Open partner map</a>}<button className="connect-primary" onClick={tracking?stopTracking:startTracking}>{tracking?"Stop location sharing":"Start live location sharing"}</button><small className="connect-note">For background sharing, install the updated Android app and allow Location: “Allow all the time” plus notifications in Android Settings. You can stop sharing here at any time.</small></article>
  <div className="connect-grid"><article><BatteryCharging/><small>YOUR BATTERY</small><b>{battery?battery.level+"%":"Unavailable"}</b><span>{battery?(battery.charging?"Charging":"On battery"):"Not exposed by this browser"}</span></article><article><BatteryCharging/><small>PARTNER BATTERY</small><b>{partnerDevice?.battery_level!=null?partnerDevice.battery_level+"%":"Unavailable"}</b><span>{partnerDevice?(partnerDevice.charging?"Charging":"On battery"):"Partner device has not shared status"}</span></article><article><Zap/><small>GPS SPEED</small><b>{speed!=null?speed+" km/h":"—"}</b><span>GPS estimate while tracking</span></article><article><Footprints/><small>ACTIVITY</small><b>Step counter</b><span>See your walking dashboard</span><Link to="/walking">Open steps</Link></article></div>
  <article className="connect-card"><h2><ShieldCheck/> Safety check-ins</h2><p>Let your partner know you're okay or that you arrived safely.</p><div className="connect-buttons"><button onClick={()=>checkin("check_in")} disabled={busy}>I'm okay</button><button onClick={()=>checkin("safe_arrival")} disabled={busy}>Arrived safely</button><button className="connect-danger" onClick={()=>checkin("emergency")} disabled={busy}><Siren/> Need help</button></div>{checks.map(x=><div className="connect-row" key={x.id}><b>{x.user_id===user.id?"You":"Partner"} · {x.kind.replace("_"," ")}</b><small>{when(x.created_at)}</small></div>)}</article>
  <article className="connect-card"><h2><History/> Location history</h2><p>Recorded only when sharing is enabled and the app is actively tracking.</p>{history.slice(0,12).map(x=><a className="connect-row" key={x.id} href={mapUrl(x)} target="_blank" rel="noreferrer"><span><b>{x.user_id===user.id?"You":"Partner"}</b><small>{when(x.recorded_at)}</small></span><small>{x.speed_kmh!=null?x.speed_kmh+" km/h":"GPS point"} ↗</small></a>)}{!history.length&&<p>No history yet.</p>}</article>
  <article className="connect-card"><h2><Moon/> Sleep report</h2><p>Log sleep manually; Coupfie does not silently monitor sleep.</p><form className="connect-form" onSubmit={saveSleep}><label>Sleep time<input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label><label>Wake time<input type="datetime-local" required value={wake} onChange={e=>setWake(e.target.value)}/></label><label>Sleep quality<select value={quality} onChange={e=>setQuality(e.target.value)}><option value="poor">Poor</option><option value="okay">Okay</option><option value="good">Good</option><option value="great">Great</option></select></label><button className="connect-primary" disabled={busy}>Save sleep report</button></form>{sleep.map(x=><div className="connect-row" key={x.id}><b>{x.user_id===user.id?"Your sleep":"Partner sleep"} · {x.quality}</b><small>{when(x.sleep_start)} – {when(x.wake_time)}</small></div>)}</article>
  <p className="connect-foot"><ShieldCheck/> Coupfie is not an emergency service. Battery, GPS and speed availability vary by phone. Sleep reports are self-reported.</p>
 </section>
}