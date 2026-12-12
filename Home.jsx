import { useEffect, useMemo, useState } from "react";import { Link } from "react-router-dom";import { ArrowUpRight,Heart,MessageCircle,Phone,Gamepad2,MapPin,Images,Sparkles } from "lucide-react";import { useStore } from "./useStore";
export default function Home(){
  const couple=useStore(s=>s.couple),prompts=useStore(s=>s.prompts),answer=useStore(s=>s.answerPrompt);
  const [value,setValue]=useState("");
  const [today,setToday]=useState(()=>new Date());
  useEffect(()=>{
    const refresh=()=>setToday(new Date());
    const timer=window.setInterval(refresh,60*1000);
    window.addEventListener("focus",refresh);
    return()=>{
      window.clearInterval(timer);
      window.removeEventListener("focus",refresh);
    };
  },[]);
  const p=prompts[0];
  const createdAt=couple.createdAt ? new Date(couple.createdAt) : today;
  const elapsed=Math.floor((Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())-Date.UTC(createdAt.getFullYear(),createdAt.getMonth(),createdAt.getDate()))/86400000);
  const days=Math.max(1,elapsed+1);
  const dateLabel=today.toLocaleDateString([], { weekday:"long", month:"long", day:"numeric" }).toUpperCase();
  return <div className="home-page"><div className="home-greeting"><div><div className="eyebrow">{dateLabel}</div><h1>Hey, {couple.myName||couple.nameA||"love"} <span>☀️</span></h1><p className="muted">A little moment for you two.</p></div><div className="couple-avatars"><span>{couple.avatarA}</span><span>{couple.avatarB}</span></div></div><div className="together-card"><div className="together-top"><span className="pill pill-light"><Heart size={12} fill="currentColor"/> YOUR STORY</span><span className="sparkle">✦</span></div><div className="together-count">{days} <small>{days===1?"day":"days"}</small></div><p>of choosing each other, {couple.nameA} & {couple.nameB}.</p><div className="together-bottom"><span>Still writing the best parts.</span><span>♡</span></div></div><div className="section-heading"><div><div className="eyebrow">A QUESTION FOR TODAY</div><h2>Little things, big feelings.</h2></div><Sparkles color="#ff8b80"/></div><div className="prompt-card"><div className="prompt-number">TODAY'S PROMPT · 01</div><h3>{p.question}</h3>{p.answerA?<div className="answer-saved">Your answer: “{p.answerA}”</div>:<div className="answer-row"><input value={value} onChange={e=>setValue(e.target.value)} placeholder="Tell them what you think…"/><button disabled={!value.trim()} onClick={()=>{answer(p.id,value);setValue("")}}>Send</button></div>}<small>{p.answerA&&p.answerB?"You both answered 💞":"One answer is waiting for the other."}</small></div><div className="section-heading"><h2>Your space</h2><span className="muted tiny">MAKE A MOMENT</span></div><div className="quick-grid"><Link to="/chat" className="quick-tile tile-coral"><MessageCircle/><b>Chat</b><small>Say it all</small><ArrowUpRight/></Link><Link to="/call" className="quick-tile tile-plum"><Phone/><b>Call</b><small>Voice or video</small><ArrowUpRight/></Link><Link to="/games" className="quick-tile tile-mint"><Gamepad2/><b>Play</b><small>Just for fun</small><ArrowUpRight/></Link><Link to="/memories" className="quick-tile tile-yellow"><Images/><b>Memories</b><small>Keep the good bits</small><ArrowUpRight/></Link></div><Link to="/location" className="location-strip"><span className="location-icon"><MapPin/></span><span><b>Little check-in</b><small>Share your location privately</small></span><ArrowUpRight/></Link></div>;
}
