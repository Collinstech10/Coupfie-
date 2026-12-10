import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import Welcome from "./screens/Welcome";
import Onboarding from "./screens/Onboarding";
import Invite from "./screens/Invite";
import Home from "./screens/Home";
import Chat from "./screens/Chat";
import Call from "./screens/Call";
import Games from "./screens/Games";
import GamePlay from "./screens/GamePlay";
import Memories from "./screens/Memories";
import Location from "./screens/Location";
import Settings from "./screens/Settings";
import { useStore } from "./store/useStore";

function Start(){const onboarded=useStore(s=>s.onboarded);return <Navigate to={onboarded?"/home":"/welcome"} replace/>}
export default function App(){return <BrowserRouter><Routes><Route element={<Layout/>}><Route path="/" element={<Start/>}/><Route path="/welcome" element={<Welcome/>}/><Route path="/onboarding" element={<Onboarding/>}/><Route path="/invite" element={<Invite/>}/><Route path="/home" element={<Home/>}/><Route path="/chat" element={<Chat/>}/><Route path="/call" element={<Call/>}/><Route path="/games" element={<Games/>}/><Route path="/games/:id" element={<GamePlay/>}/><Route path="/memories" element={<Memories/>}/><Route path="/location" element={<Location/>}/><Route path="/settings" element={<Settings/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Route></Routes></BrowserRouter>}
