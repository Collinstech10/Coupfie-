import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AuthGate from "./AuthGate";
import Layout from "./Layout";
import Welcome from "./Welcome";
import Onboarding from "./Onboarding";
import Invite from "./Invite";
import Home from "./Home";
import Chat from "./Chat";
import Call from "./Call";
import Games from "./Games";
import GamePlay from "./GamePlay";
import Memories from "./Memories";
import Location from "./Location";
import Settings from "./Settings";

export default function App() {
  return <AuthGate><BrowserRouter><Routes>
    <Route element={<Layout />}>
      <Route path="/" element={<Welcome />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/invite" element={<Invite />} />
      <Route path="/home" element={<Home />} />
      <Route path="/chat" element={<Chat />} />
      <Route path="/call" element={<Call />} />
      <Route path="/games" element={<Games />} />
      <Route path="/games/:id" element={<GamePlay />} />
      <Route path="/memories" element={<Memories />} />
      <Route path="/location" element={<Location />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/welcome" replace />} />
    </Route>
  </Routes></BrowserRouter></AuthGate>;
}
