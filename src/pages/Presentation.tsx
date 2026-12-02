import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Maximize, RotateCcw, Timer } from "lucide-react";
import MeshNetworkScene from "../components/MeshNetworkScene";
import {
  advanceSimulation,
  createSimulation,
  HEARTBEAT_TIMEOUT_SECONDS,
  setEnvironment,
  setNodeConnection,
  setRunning,
  type MeshSimulation,
  type NodeId,
} from "../simulation/meshSimulator";
import { useSimulation } from "../simulation/SimulationContext";

const stages = [
  {
    title: "Project introduction",
    eyebrow: "01 / 08",
    copy: "ANDY-8 is a Kennesaw State University senior capstone exploring resilient telemetry handoff across a small airborne mesh.",
    label: "Distributed Mesh Telemetry & Node Handoff",
  },
  {
    title: "The problem",
    eyebrow: "02 / 08",
    copy: "A telemetry path that depends on one relay can stop delivering when that relay goes silent. The ground station needs to distinguish a delayed heartbeat from a usable route.",
    label: "Single-path dependencies create a failure point.",
  },
  {
    title: "Our solution",
    eyebrow: "03 / 08",
    copy: "Three aircraft nodes and a ground station form a distributed telemetry network. Nodes track neighbor heartbeats and route availability.",
    label: "D3 remote node · D2 relay · D1 gateway · GS ground station",
  },
  {
    title: "Normal operation",
    eyebrow: "04 / 08",
    copy: "The modeled primary path carries packets from D3 through relay D2 and gateway D1 to the ground station.",
    label: "Primary path: D3 → D2 → D1 → GS",
  },
  {
    title: "Environmental obstruction",
    eyebrow: "05 / 08",
    copy: "Terrain and structures can weaken a direct path. The browser model applies illustrative distance and line-of-sight attenuation to the same scene used for the network view.",
    label: "Illustrative propagation model · not validated LoRa RF measurements",
  },
  {
    title: "Relay failure",
    eyebrow: "06 / 08",
    copy: "D2 stops sending heartbeats. The network retains its current route until the documented five-second heartbeat timeout expires.",
    label: "Heartbeat interruption · route awaiting failure detection",
  },
  {
    title: "Node handoff",
    eyebrow: "07 / 08",
    copy: "After D2 is declared unavailable, the browser model discovers the available direct D3–D1 link and resumes packet forwarding over the alternate path.",
    label: "Alternate path: D3 → D1 → GS",
  },
  {
    title: "Engineering validation",
    eyebrow: "08 / 08",
    copy: "Repository evidence describes software simulation and a stationary ESP32-S3/SX1262 radio bench test. Full physical three-drone validation remains incomplete. The historical four-second reroute statement and five-second timeout use different definitions and are not combined here.",
    label: "Software and bench evidence are distinct from pending physical flight validation.",
  },
];

export default function Presentation() {
  const [stage, setStage] = useState(0);
  const { simulation, setSimulation } = useSimulation();
  const [auto, setAuto] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const active = stages[stage]!;

  const goTo = useCallback((next: number, stopAuto = true) => {
    const bounded = Math.max(0, Math.min(stages.length - 1, next));
    setStage(bounded);
    if (stopAuto || bounded === stages.length - 1) setAuto(false);
    setSimulation(buildStageSimulation(bounded));
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") goTo(stage + 1);
      if (event.key === "ArrowLeft") goTo(stage - 1);
      if (event.key === "Escape") setAuto(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goTo, stage]);

  useEffect(() => {
    if (!auto || stage === stages.length - 1) return;
    const timer = window.setTimeout(() => goTo(stage + 1, false), 20_000);
    return () => window.clearTimeout(timer);
  }, [auto, goTo, stage]);

  const goFullScreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setFullscreenError("");
    } catch (error) {
      setFullscreenError(error instanceof Error ? error.message : "Full-screen mode is unavailable.");
    }
  };
  const nodeStatus = useMemo(
    () =>
      Object.fromEntries(
        (Object.keys(simulation.nodes) as NodeId[]).map((id) => [
          id,
          simulation.nodes[id].connected && simulation.nodes[id].detected,
        ]),
      ),
    [simulation.nodes],
  );
  const packets = simulation.generated;

  return (
    <main
      className="min-h-screen bg-[#080C12] px-4 py-6 text-[#F1F5F9] sm:px-7 lg:px-10 lg:py-8"
      aria-label="C-Day presentation mode"
    >
      <div className="mx-auto max-w-[1480px]">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#243244] pb-4">
          <div>
            <Link
              to="/"
              className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#60A5FA] hover:text-[#93C5FD]"
            >
              Kennesaw State University · ANDY-8
            </Link>
            <p className="mt-1 text-[10px] text-[#94A3B8]">C-Day 2026 · guided engineering presentation</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="console-button" onClick={() => goTo(0)}>
              <RotateCcw size={13} /> Restart
            </button>
            <button className="console-button" onClick={() => setAuto((value) => !value)}>
              <Timer size={13} /> {auto ? "Stop auto" : "Auto · 2 min"}
            </button>
            <button className="console-button" onClick={() => void goFullScreen()}>
              <Maximize size={13} /> Full screen
            </button>
          </div>
        </header>
        {fullscreenError && (
          <p role="alert" className="mb-4 text-xs text-[#F59E0B]">
            {fullscreenError}
          </p>
        )}

        <div className="grid gap-7 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,.7fr)]">
          <div>
            <MeshNetworkScene
              className="h-[360px] sm:h-[480px] lg:h-[min(60vh,620px)]"
              nodes={nodeStatus}
              route={simulation.route}
              pendingRoute={simulation.pendingRoute}
              status={simulation.networkStatus}
              environment={simulation.environment}
              obstaclesEnabled={simulation.obstaclesEnabled}
              links={simulation.links}
            />
            <div className="mt-3 flex items-center justify-between gap-3 font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
              <span>Conceptual 3D scene · interactive with mouse or touch</span>
              <span>{simulation.elapsedSeconds}s simulated</span>
            </div>
          </div>
          <section className="flex flex-col justify-center" aria-live="polite">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#60A5FA]">
              {active.eyebrow} · C-DAY BRIEFING
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{active.title}</h1>
            <p className="mt-5 text-base leading-7 text-[#CBD5E1]">{active.copy}</p>
            <p className="mt-6 border-l-2 border-[#60A5FA] pl-4 text-sm font-medium text-[#F1F5F9]">{active.label}</p>
            {stage === 3 || stage === 6 ? (
              <p className="mt-4 font-mono text-xs text-[#94A3B8]">
                Simulated packets generated: {packets} · Route:{" "}
                {simulation.route.length ? simulation.route.join(" → ") : "No available route"}
              </p>
            ) : null}
          </section>
        </div>

        <footer className="mt-8 border-t border-[#243244] pt-5">
          <div className="mb-5 flex items-center gap-2" aria-label={`Stage ${stage + 1} of ${stages.length}`}>
            {stages.map((item, index) => (
              <button
                key={item.eyebrow}
                className={`h-1.5 flex-1 rounded-full transition-colors ${index <= stage ? "bg-[#60A5FA]" : "bg-[#243244]"}`}
                onClick={() => goTo(index)}
                aria-label={`Go to stage ${index + 1}: ${item.title}`}
                aria-current={index === stage ? "step" : undefined}
              />
            ))}
          </div>
          <div className="flex items-center justify-between gap-4">
            <button className="button-secondary" disabled={stage === 0} onClick={() => goTo(stage - 1)}>
              <ArrowLeft size={15} /> Previous
            </button>
            <span className="font-mono text-[10px] text-[#64748B]">
              Use ← → keys · Stage {stage + 1} / {stages.length}
            </span>
            <button className="button-primary" disabled={stage === stages.length - 1} onClick={() => goTo(stage + 1)}>
              Next <ArrowRight size={15} />
            </button>
          </div>
        </footer>
      </div>
    </main>
  );
}

function buildStageSimulation(stage: number): MeshSimulation {
  if (stage < 3) return createSimulation();
  const running = setRunning(createSimulation(), true);
  if (stage === 3) return advanceSimulation(running, 3);
  if (stage === 4) return advanceSimulation(setEnvironment(running, "mountainous"), 3);
  const disconnected = setNodeConnection(running, "D2", false);
  if (stage === 5) return advanceSimulation(disconnected, 1);
  const recovered = advanceSimulation(disconnected, HEARTBEAT_TIMEOUT_SECONDS + 4);
  return stage === 6 ? recovered : setRunning(recovered, false);
}
