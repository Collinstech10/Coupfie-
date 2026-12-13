import { useLocation } from "react-router-dom";

export default function ChristmasSeason() {
  const { pathname } = useLocation();
  if (["/call", "/welcome", "/onboarding", "/invite"].includes(pathname)) return null;
  return <>
    <div className="christmas-lights" aria-hidden="true">{Array.from({length:18},(_,i)=><i key={i} style={{animationDelay:`${i*.11}s`}} />)}</div>
    <div className="christmas-snow" aria-hidden="true">{Array.from({length:22},(_,i)=><i key={i} style={{"--x":`${(i*47)%100}%`,"--s":`${3+(i%4)}px`,"--o":.28+(i%5)*.1,"--d":`${8+(i%7)*2}s`,"--delay":`${-(i%9)*1.4}s`,"--drift":`${(i%2?1:-1)*(12+(i%5)*8)}px`}} />)}</div>
  </>;
}
