import { HashRouter, Routes, Route, useLocation, Link } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SimulationProvider } from "./simulation/SimulationContext";
import Nav from "./components/Nav";
import Footer from "./components/Footer";
import Home from "./pages/Home";
const Architecture = lazy(() => import("./pages/Architecture"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Development = lazy(() => import("./pages/Development"));
const Testing = lazy(() => import("./pages/Testing"));
const TeamPage = lazy(() => import("./pages/Team"));
const Documentation = lazy(() => import("./pages/Documentation"));
const Hardware = lazy(() => import("./pages/Hardware"));
const Presentation = lazy(() => import("./pages/Presentation"));
const ProjectOverview = lazy(() => import("./pages/ProjectOverview"));

const pageTitles: Record<string, string> = {
  "/": "Distributed Mesh Telemetry & Node Handoff | Kennesaw State University",
  "/overview": "Project Overview | Distributed Mesh Telemetry",
  "/architecture": "System Architecture | Distributed Mesh Telemetry",
  "/hardware": "Hardware Explorer | Distributed Mesh Telemetry",
  "/demo": "Interactive 3D Demo | Distributed Mesh Telemetry",
  "/dashboard": "Simulated Telemetry | Distributed Mesh Telemetry",
  "/presentation": "C-Day Presentation | Team RED",
  "/development": "Development | Distributed Mesh Telemetry",
  "/testing": "Testing & Validation | Distributed Mesh Telemetry",
  "/team": "Team RED | Distributed Mesh Telemetry",
  "/documentation": "Documentation | Distributed Mesh Telemetry",
};

function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = pageTitles[pathname] ?? "Page Not Found | Distributed Mesh Telemetry";
    window.requestAnimationFrame(() => document.getElementById("main-content")?.focus());
  }, [pathname]);
  return null;
}

// Nav height: 56px (mobile) or 56+32=88px (desktop, incl. announcement bar)
// Pages need appropriate top padding to clear the fixed nav
const NAV_OFFSET = "pt-14 lg:pt-[88px]";

function AppShell() {
  const { pathname } = useLocation();
  const isFullScreenExperience = ["/dashboard", "/demo", "/presentation"].includes(pathname);
  const hideNavigation = pathname === "/presentation";

  return (
    <div className="flex min-h-screen flex-col bg-[#080C12]">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-[100] -translate-y-20 focus:translate-y-0 rounded bg-[#F8FAFC] px-4 py-2 text-sm font-semibold text-[#061426] transition-transform"
      >
        Skip to main content
      </a>
      <RouteEffects />
      {!hideNavigation && <Nav />}
      <main id="main-content" className="flex-1 flex flex-col" tabIndex={-1}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={pathname}
            className="flex-1 flex flex-col"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Suspense fallback={<PageFallback />}>
              <Routes location={pathname}>
                <Route path="/" element={<Home navOffset={NAV_OFFSET} />} />
                <Route path="/overview" element={<ProjectOverview navOffset={NAV_OFFSET} />} />
                <Route path="/architecture" element={<Architecture navOffset={NAV_OFFSET} />} />
                <Route path="/hardware" element={<Hardware />} />
                <Route path="/dashboard" element={<Dashboard navOffset={NAV_OFFSET} />} />
                <Route path="/demo" element={<Dashboard navOffset={NAV_OFFSET} />} />
                <Route path="/presentation" element={<Presentation />} />
                <Route path="/development" element={<Development navOffset={NAV_OFFSET} />} />
                <Route path="/testing" element={<Testing navOffset={NAV_OFFSET} />} />
                <Route path="/team" element={<TeamPage navOffset={NAV_OFFSET} />} />
                <Route path="/documentation" element={<Documentation navOffset={NAV_OFFSET} />} />
                <Route path="*" element={<NotFound navOffset={NAV_OFFSET} />} />
              </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      {!isFullScreenExperience && <Footer />}
    </div>
  );
}

function PageFallback() {
  return (
    <div className={`flex-1 grid place-items-center ${NAV_OFFSET}`} role="status">
      <span className="text-sm font-mono text-[#70B7FF] animate-pulse">Loading system view…</span>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <SimulationProvider>
        <AppShell />
      </SimulationProvider>
    </HashRouter>
  );
}

function NotFound({ navOffset }: { navOffset: string }) {
  return (
    <div className={`flex-1 flex flex-col items-center justify-center py-32 px-4 ${navOffset}`}>
      <p className="text-xs font-mono uppercase tracking-widest mb-4" style={{ color: "#70B7FF" }}>
        404
      </p>
      <h1 className="text-3xl font-bold mb-3" style={{ color: "#F8FAFC" }}>
        Page Not Found
      </h1>
      <p className="text-sm mb-8" style={{ color: "#A9B8CA" }}>
        The route you requested does not exist.
      </p>
      <Link
        to="/"
        className="px-4 py-2 rounded text-sm font-medium"
        style={{ backgroundColor: "#2491FF", color: "#061426" }}
      >
        Return Home
      </Link>
    </div>
  );
}
