import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AuthGate from "./AuthGate";
import Layout from "./Layout";
import LoadingScreen from "./LoadingScreen";
import Onboarding from "./Onboarding";
import Invite from "./Invite";
import Home from "./Home";
import Chat from "./Chat";
import Call from "./Call";
import CallErrorBoundary from "./CallErrorBoundary";
import Games from "./Games";
import GamePlay from "./GamePlay";
import Memories from "./Memories";
import Location from "./Location";
import Settings from "./Settings";
import Secrets from "./Secrets";
import Walking from "./Walking";
import { useStore } from "./useStore";
import ChristmasSeason from "./ChristmasSeason";
import NewYearExperience from "./NewYearExperience";
import Moments from "./Moments";
import Together from "./Together";
import CoupleSuite from "./CoupleSuite";
import "./couple-suite.css";
import "./together.css";

function EntryRedirect() {
  const session = useStore(s => s.session);
  const coupleId = useStore(s => s.coupleId);
  const syncReady = useStore(s => s.syncReady);

  if (!session) return <Navigate to="/welcome" replace />;
  if (!syncReady) return <LoadingScreen title="Opening your little world" detail="Finding your shared space…" />;
  return <Navigate to={coupleId ? "/home" : "/onboarding"} replace />;
}

export default function App() {
  return <AuthGate><BrowserRouter><ChristmasSeason /><NewYearExperience /><Routes>
    <Route element={<Layout />}>
      <Route path="/" element={<EntryRedirect />} />
      <Route path="/welcome" element={<EntryRedirect />} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/invite" element={<Invite />} />
      <Route path="/home" element={<Home />} />
      <Route path="/moments" element={<Moments />} />
      <Route path="/together" element={<Together />} />
      <Route path="/suite" element={<CoupleSuite />} />
      <Route path="/chat" element={<Chat />} />
      <Route path="/call" element={<CallErrorBoundary><Call /></CallErrorBoundary>} />
      <Route path="/games" element={<Games />} />
      <Route path="/games/:id" element={<GamePlay />} />
      <Route path="/memories" element={<Memories />} />
      <Route path="/secrets" element={<Secrets />} />
      <Route path="/location" element={<Location />} />
      <Route path="/walking" element={<Walking />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<EntryRedirect />} />
    </Route>
  </Routes></BrowserRouter></AuthGate>;
}
