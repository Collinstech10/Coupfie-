import {useEffect,useMemo,useState} from "react";
import {Link} from "react-router-dom";
import {ArrowLeft,Sparkles,Heart,LockKeyhole,MailOpen,Gift,CalendarHeart,BookHeart,MapPin,Music,Gamepad2,Clapperboard,Search,ShieldCheck,Target,Timer,Send,RefreshCw,Check,ExternalLink,MessageCircleHeart} from "lucide-react";
import {useStore} from "./useStore";
import {requireSupabase} from "./supabase";

const features=[
 ["open_letter","Open When Letters","Write letters for moments they need you.","💌"],
 ["capsule","Time Capsule","Lock a note until a future date.","⏳"],
 ["surprise","Surprise Me","Schedule a sweet surprise.","🎁"],
 ["date_idea","Date Night Generator","Find a date for your mood and budget.","🌙"],
 ["scrapbook","Our Scrapbook","Collect your favourite shared memories.","📸"],
 ["distance","Distance Mode","Little rituals for when you're apart.","🌍"],
 ["arcade","Couple Arcade","Play a quick game together.","🎮"],
 ["watch","Watch Together","Share a video room link and sync the plan.","🍿"],
 ["ai","AI Love Assistant","Draft thoughtful messages and date ideas.","✨"],
 ["checkin","Relationship Check-in","Share how connected you feel this week.","💗"],
 ["playlist","Our Soundtrack","Save the songs that tell your story.","🎵"],
 ["map","Love Map","Save places you have been or dream of visiting.","📍"],
 ["search","Memory Search","Find a moment in your shared archive.","🔎"],
 ["diary","Secret Diary","A private journal entry just for you.","📓"],
 ["emergency","Emergency Love Message","Keep a reassuring note ready for a hard day.","🫶"],
 ["goals","Couple Goals","Track little goals you are building together.","🎯"],
 ["wrapped","Relationship Wrapped","A recap of your shared moments.","🎞️"],
 ["quiz","Who Knows Who Better?","A playful question for both of you.","🧠"],
 ["truth","Truth or Dare","A playful prompt for two.","🎲"],
 ["playlist","Shared Music","Keep your favourite song links together.","🎧"]
];
const config={
 open_letter:["Letter title","When should they open it?","Write your letter…"],
 capsule:["Time capsule title","Unlock date","This stays locked until the date…"],
 surprise:["Surprise title","Reveal date","What have you planned?"],
 date_idea:["Date idea","Date date","Budget, place or details…"],
 distance:["Distance ritual","When to do it (optional)","A tiny way to feel close…"],
 watch:["Watch party title","Video URL","Paste a shareable video URL…"],
 checkin:["Your check-in","How connected do you feel?","Anything you want your partner to know…"],
 playlist:["Song title","Song / playlist URL","Why this song matters…"],
 map:["Place name","Place or map URL","Why this place matters to us…"],
 diary:["Diary title","Private entry","Write honestly. This entry is only visible to you…"],
 emergency:["Message title","Optional unlock date","A reassuring message for your partner…"],
 goals:["Our goal","Target date (optional)","How will we work towards it?"],
 quiz:["Question","Your answer","Add a question you both can answer…"],
 truth:["Truth or dare prompt","Choose Truth or Dare","A fun prompt…"],quiz:["Question","Your answer","Add a question you both can answer…"]
};
const prompts={
 date:["Stay in and cook one new meal together","Take a sunset walk and make a mini photo challenge","Have a no-phone dessert date","Recreate your first date at home","Pick a film, snacks and matching cosy outfits"],
 truth:["What is one thing you wish we did more often?","What is a moment with me you replay in your head?","Dare: send a 20-second voice note saying three things you love."]
};
const stamp=v=>v?new Date(v).toLocaleString([],{dateStyle:"medium",timeStyle:"short"}):"";
const winnerOf=b=>{if(!b)return "";for(const [a,c,d] of [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]])if(b[a]&&b[a]===b[c]&&b[a]===b[d])return b[a];return b.every(Boolean)?"draw":""};
const esc=v=>String(v||"").trim();
export default function CoupleSuite(){
 const coupleId=useStore(s=>s.coupleId),user=useStore(s=>s.user),memories=useStore(s=>s.memories)||[];
 const [rows,setRows]=useState([]),[diaryRows,setDiaryRows]=useState([]),[loading,setLoading]=useState(true),[kind,setKind]=useState("open_letter"),[title,setTitle]=useState(""),[body,setBody]=useState(""),[date,setDate]=useState(""),[extra,setExtra]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[aiPrompt,setAiPrompt]=useState(""),[aiResult,setAiResult]=useState(""),[aiBusy,setAiBusy]=useState(false),[query,setQuery]=useState(""),[mood,setMood]=useState("😊 Happy"),[moodScore,setMoodScore]=useState("8"),[game,setGame]=useState(null),[turn,setTurn]=useState("X");
 const db=requireSupabase();
 async function load(){if(!coupleId)return;setLoading(true);const [{data,error},{data:diary,error:diaryError}]=await Promise.all([db.from("couple_hub_items").select("*").eq("couple_id",coupleId).order("created_at",{ascending:false}).limit(250),db.from("couple_private_diary").select("*").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100)]);if(error)setError(error.message);else setRows(data||[]);if(diaryError)setError(diaryError.message);else setDiaryRows(diary||[]);setLoading(false)}
 useEffect(()=>{load();if(!coupleId)return;const ch=db.channel("couple-suite-"+coupleId).on("postgres_changes",{event:"*",schema:"public",table:"couple_hub_items",filter:"couple_id=eq."+coupleId},load).subscribe();return()=>db.removeChannel(ch)},[coupleId]);
 const visible=useMemo(()=>rows.filter(x=>x.kind===kind),[rows,kind]);
 const memoriesFiltered=useMemo(()=>memories.filter(x=>!query||[x.title,x.note].join(" ").toLowerCase().includes(query.toLowerCase())),[memories,query]);
 const capsuleLocked=x=>x.kind==="capsule"&&x.event_at&&new Date(x.event_at)>new Date();
 async function save(k=kind,opts={}){const t=esc(opts.title??title),b=esc(opts.body??body);if(!t||!coupleId||busy)return;setBusy(true);setError("");setNotice("");try{if(k==="diary"){const {error}=await db.from("couple_private_diary").insert({couple_id:coupleId,user_id:user.id,title:t,body:b});if(error)throw error;}else{const {error}=await db.from("couple_hub_items").insert({couple_id:coupleId,created_by:user.id,kind:k,title:t,body:b,payload:opts.payload||{},event_at:opts.event_at||null});if(error)throw error;}setTitle("");setBody("");setDate("");setExtra("");setNotice(k==="diary"?"Saved in your private diary.":"Saved to your shared world.");await load()}catch(e){setError(e.message||"Could not save that yet.")}finally{setBusy(false)}}
 async function remove(item){const {error}=await db.from(item._private?"couple_private_diary":"couple_hub_items").delete().eq("id",item.id);if(error)setError(error.message);else load()}
 async function openLetter(item){const {error}=await db.from("couple_hub_items").update({payload:{...(item.payload||{}),opened:true,opened_by:user.id,opened_at:new Date().toISOString()}}).eq("id",item.id);if(error)setError(error.message);else load()}
 async function generateAI(){if(!aiPrompt.trim()||aiBusy)return;setAiBusy(true);setError("");setAiResult("");try{const {data,error}=await db.functions.invoke("gemini-love-assistant",{body:{prompt:aiPrompt.trim(),task:"relationship_support"}});if(error)throw error;setAiResult(data?.text||"No response received.");}catch(e){setError(e.message||"AI assistant is not configured yet. Add GEMINI_API_KEY to Supabase Edge Function secrets.");}finally{setAiBusy(false)}}
 async function sendCheckin(){await save("checkin",{title:mood,body:"Connection score: "+moodScore+"/10. "+body,payload:{score:Number(moodScore)}})}
 function randomDate(){const p=prompts.date[Math.floor(Math.random()*prompts.date.length)];setTitle(p);setKind("date_idea");}
 function randomTruth(){const p=prompts.truth[Math.floor(Math.random()*prompts.truth.length)];setTitle(p);setKind("truth");}
 async function saveGame(board){const existing=rows.find(x=>x.kind==="arcade"&&!x.completed_at);if(existing){const {error}=await db.from("couple_hub_items").update({payload:{board,turn:turn==="X"?"O":"X",updated_by:user.id}}).eq("id",existing.id);if(error)setError(error.message);else{setGame(board);setTurn(turn==="X"?"O":"X");load()}}else{setGame(board);await save("arcade",{title:"Tic-tac-toe",body:"Our shared game",payload:{board,turn:"O"}});setTurn("O")}}
 const activeGame=rows.find(x=>x.kind==="arcade"&&!x.completed_at);
 const gameResult=winnerOf(game);
 useEffect(()=>{if(activeGame?.payload?.board){setGame(activeGame.payload.board);setTurn(activeGame.payload.turn||"X")}},[activeGame?.id,activeGame?.updated_at,activeGame?.payload?.board,activeGame?.payload?.turn]);
 const cfg=config[kind];
 const tab=features.find(x=>x[0]===kind);
 return <main className="suite-page"><header className="suite-top"><Link to="/together"><ArrowLeft size={17}/> Our little world</Link><span>COUPFIE · THE TWO OF US</span></header>
 <section className="suite-hero"><span>✦ A LITTLE MORE US ✦</span><h1>Love, in all the <i>little things.</i></h1><p>Make plans, save dreams, write letters and keep choosing each other.</p><div className="suite-hero-links"><Link to="/moments">Important dates</Link><Link to="/memories">Memory Replay & photos</Link><Link to="/location">Location check-in</Link></div></section>
 <div className="suite-feature-grid">{features.map(([id,name,desc,emoji],i)=><button key={i} className={kind===id?"selected":""} onClick={()=>{setKind(id);setTitle("");setBody("");setDate("");setExtra("");setAiResult("");}}><span>{emoji}</span><b>{name}</b><small>{desc}</small></button>)}</div>
 {kind==="ai"&&<section className="suite-panel"><div className="suite-heading"><Sparkles/><div><h2>Gemini Love Assistant</h2><p>Thoughtful drafts and ideas, with your final say.</p></div></div><textarea value={aiPrompt} onChange={e=>setAiPrompt(e.target.value)} placeholder="e.g. Help me write a sincere apology because I was distant today…" maxLength={3000}/><button className="suite-primary" disabled={aiBusy||!aiPrompt.trim()} onClick={generateAI}>{aiBusy?"Thinking…":"Ask Gemini ✨"}</button>{aiResult&&<div className="suite-ai-result"><p>{aiResult}</p><button onClick={()=>navigator.clipboard?.writeText(aiResult)}>Copy response</button></div>}<small>AI suggestions are drafts, not relationship advice or a substitute for an honest conversation.</small></section>}
 {kind==="checkin"&&<section className="suite-panel"><div className="suite-heading"><Heart/><div><h2>Weekly connection check-in</h2><p>Share honestly, without judgement.</p></div></div><select value={mood} onChange={e=>setMood(e.target.value)}>{["😊 Happy","🥰 Loved","😌 Calm","🥺 Missing you","😔 Sad","😣 Stressed","😴 Tired"].map(x=><option key={x}>{x}</option>)}</select><label>How connected do you feel? {moodScore}/10</label><input type="range" min="1" max="10" value={moodScore} onChange={e=>setMoodScore(e.target.value)}/><textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="What would help you feel closer this week?"/><button className="suite-primary" onClick={sendCheckin}>Share check-in</button></section>}
 {kind==="arcade"&&<section className="suite-panel"><div className="suite-heading"><Gamepad2/><div><h2>Tic-tac-toe together</h2><p>Shared board · both partners see moves live.</p></div></div><p>{gameResult==="draw"?"It's a draw!":gameResult?gameResult+" wins!":"It's "+turn+"'s turn."}</p><div className="suite-board">{(game||Array(9).fill("")).map((v,i)=><button key={i} disabled={!!v||!!gameResult} onClick={()=>{const b=[...(game||Array(9).fill(""))];b[i]=turn;saveGame(b)}}>{v}</button>)}</div><button className="suite-secondary" onClick={async()=>{if(activeGame)await remove(activeGame);setGame(Array(9).fill(""));setTurn("X")}}>New game</button></section>}
 {kind==="date_idea"&&<section className="suite-panel"><div className="suite-heading"><CalendarHeart/><div><h2>Date Night Generator</h2><p>Pick a plan and make it yours.</p></div></div><button className="suite-secondary" onClick={randomDate}><RefreshCw size={15}/> Surprise us with an idea</button></section>}
 {kind==="scrapbook"&&<section className="suite-panel"><div className="suite-heading"><BookHeart/><div><h2>Our Scrapbook</h2><p>Your photos and videos already live in Memories.</p></div></div><p>{memories.length} saved memories. Keep adding photos, notes and videos to build your scrapbook.</p><Link className="suite-primary link-primary" to="/memories">Open our memories <ExternalLink size={15}/></Link></section>}
 {kind==="search"&&<section className="suite-panel"><div className="suite-heading"><Search/><div><h2>Search your memories</h2><p>Find saved memories by title or note.</p></div></div><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search a place, date or moment…"/>{memoriesFiltered.map(x=><div className="suite-item" key={x.id}><b>{x.title}</b><small>{x.at||stamp(x.created_at)}</small><p>{x.note}</p></div>)}</section>}
 {kind==="wrapped"&&<section className="suite-panel"><div className="suite-heading"><Sparkles/><div><h2>Your Relationship Wrapped</h2><p>A live recap from the memories you've saved in Coupfie.</p></div></div><div className="suite-stats"><div><b>{memories.length}</b><small>Memories</small></div><div><b>{rows.filter(x=>x.kind==="event").length}</b><small>Plans</small></div><div><b>{rows.filter(x=>x.kind==="love_note"||x.kind==="open_letter").length}</b><small>Love letters</small></div><div><b>{rows.filter(x=>x.kind==="bucket_item"&&!x.completed_at).length}</b><small>Dreams ahead</small></div></div><p>Save more moments throughout the year to make this recap richer. A downloadable video edition is a future enhancement.</p></section>}
 {kind==="map"&&<section className="suite-panel"><div className="suite-heading"><MapPin/><div><h2>Our Love Map</h2><p>Save places you love and places you want to explore.</p></div></div><Link className="suite-primary link-primary" to="/location">Open private location check-in <ExternalLink size={15}/></Link></section>}
 {kind==="distance"&&<section className="suite-panel"><div className="suite-heading"><Heart/><div><h2>Distance Mode</h2><p>Small rituals for days when you can't be together.</p></div></div><div className="suite-chips">{["Send a voice note before bed","Share one photo from your day","Plan your next visit","Watch the same film tonight","Ask today's couple question"].map(x=><button key={x} onClick={()=>{setTitle(x);setBody("A little long-distance ritual for us.");setKind("distance")}}>{x}</button>)}</div></section>}
 {cfg&&kind!=="checkin"&&kind!=="date_idea"&&<section className="suite-panel"><div className="suite-heading"><Heart/><div><h2>{tab?.[1]}</h2><p>{tab?.[2]}</p></div></div><input value={title} onChange={e=>setTitle(e.target.value)} placeholder={cfg[0]}/>{kind==="open_letter"&&<select value={extra} onChange={e=>setExtra(e.target.value)}><option value="">Choose an open-when moment</option>{["Open when you're sad","Open when you miss me","Open when you need confidence","Open when you can't sleep","Open on your birthday"].map(x=><option key={x}>{x}</option>)}</select>}{kind==="truth"&&<select value={extra} onChange={e=>setExtra(e.target.value)}><option value="">Truth or Dare?</option><option>Truth</option><option>Dare</option></select>}{(kind==="capsule"||kind==="surprise"||kind==="date_idea"||kind==="emergency"||kind==="goals")&&<><label>{cfg[1]}</label><input type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></>}{(kind==="watch"||kind==="playlist"||kind==="map")&&<input value={extra} onChange={e=>setExtra(e.target.value)} placeholder={cfg[1]}/>}<textarea value={body} onChange={e=>setBody(e.target.value)} placeholder={cfg[2]}/><button className="suite-primary" disabled={busy||!title.trim()} onClick={()=>save(kind,{payload:{tag:extra,link:["watch","playlist","map"].includes(kind)?extra:null},event_at:date?new Date(date).toISOString():null})}>{busy?"Saving…":"Save to our space"}</button></section>}
 {kind==="quiz"&&<section className="suite-panel"><h2>Who knows who better?</h2><p>Use the shared quiz prompts below, then compare answers in your own time.</p><button className="suite-secondary" onClick={randomTruth}>Generate a playful question</button></section>}
 {error&&<p className="suite-error">{error}</p>}{notice&&<p className="suite-notice">{notice}</p>}
 <section className="suite-panel"><div className="suite-heading"><LockKeyhole/><div><h2>{tab?.[1]||"Your shared space"}</h2><p>Saved in your private couple space.</p></div></div>{loading?<p>Loading…</p>:(kind==="diary"?diaryRows.map(x=>({...x,_private:true})):visible).length===0?<p>Nothing here yet. Start your first one above.</p>:(kind==="diary"?diaryRows.map(x=>({...x,_private:true})):visible).map(x=><article className="suite-item" key={x.id}><div><b>{capsuleLocked(x)?"🔒 "+x.title:x.title}</b><small>{stamp(x.event_at||x.created_at)}</small>{capsuleLocked(x)?<p>This time capsule unlocks on {stamp(x.event_at)}.</p>:<><p>{x.kind==="open_letter"&&!x.payload?.opened?(x.created_by===user.id?"Waiting for your partner to open this letter.":"Your partner left you a letter. 💗"):x.body}</p>{x.kind==="open_letter"&&!x.payload?.opened&&x.created_by!==user.id&&<button className="suite-secondary" onClick={()=>openLetter(x)}><MailOpen size={14}/> Open my letter</button>}{x.payload?.tag&&<small>{x.payload.tag}</small>}{x.payload?.link&&/^https?:\/\//i.test(x.payload.link)&&<a href={x.payload.link} target="_blank" rel="noreferrer">Open link ↗</a>}</>}</div>{!capsuleLocked(x)&&<button className="suite-delete" onClick={()=>remove(x)}>Delete</button>}</article>)}</section>
 <footer className="suite-foot">Private to your couple space · Share only what feels right.</footer></main>;
}