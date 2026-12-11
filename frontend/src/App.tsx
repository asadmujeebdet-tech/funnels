import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { Landing } from "./components/Landing";
import { api, services } from "./services/api";
import { WorkspaceProvider } from "./state/WorkspaceContext";
import type { Profile } from "./types";

const OverviewPage = lazy(() => import("./pages/ProductPages").then((module) => ({ default: module.OverviewPage })));
const FunnelsPage = lazy(() => import("./pages/ProductPages").then((module) => ({ default: module.FunnelsPage })));
const ManageAppsPage = lazy(() => import("./pages/ProductPages").then((module) => ({ default: module.ManageAppsPage })));
type WorkspaceProps = { profile: Profile; googleConnected: boolean; onLogout: () => void };

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    services.me().then((session) => {
      setProfile(session.profile);
      setGoogleConnected(session.googleConnected);
    }).catch(() => {
      setProfile(null);
      setGoogleConnected(false);
    }).finally(() => setReady(true));
  }, []);

  async function logout() {
    await api.post("/auth/logout");
    setProfile(null);
    setGoogleConnected(false);
    navigate("/");
  }

  if (!ready) return <Splash />;

  return (
    <WorkspaceProvider>
      {!profile ? <AppShell profile={null} onLogout={() => void logout()}><Landing /></AppShell> : <AuthenticatedRoutes profile={profile} googleConnected={googleConnected} onLogout={() => void logout()} />}
    </WorkspaceProvider>
  );
}

function AuthenticatedRoutes(props: WorkspaceProps) {
  return (
    <Suspense fallback={<AppShell profile={props.profile} googleConnected={props.googleConnected} onLogout={props.onLogout}><PageSkeleton /></AppShell>}>
      <Routes>
        <Route path="/" element={<Navigate to="/overview" replace />} />
        <Route path="/overview" element={<OverviewPage {...props} />} />
        <Route path="/funnels" element={<FunnelsPage {...props} />} />
        <Route path="/apps" element={<ManageAppsPage {...props} />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Routes>
    </Suspense>
  );
}

function PageSkeleton() {
  return <div aria-busy="true" aria-label="Loading"><div className="skeleton h-9 w-48" /><div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-28" />)}</div><div className="mt-6 space-y-3"><div className="skeleton h-16" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div></div>;
}

/** Shown while the session is checked. Mirrors the splash in index.html so there is no blank flash. */
function Splash() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setSlow(true), 4000); return () => window.clearTimeout(t); }, []);
  return (
    <div className="splash" role="status" aria-live="polite">
      <div className="splash-logo"><span /></div>
      <p className="splash-title">Journey Analytics</p>
      <div className="splash-bar"><span /></div>
      <p className="splash-note">{slow ? "Waking up the server… this can take a few seconds." : "Loading your workspace…"}</p>
    </div>
  );
}
