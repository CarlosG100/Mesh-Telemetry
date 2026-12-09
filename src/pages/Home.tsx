import { lazy, Suspense, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight } from "lucide-react";
import HowItWorks from "../components/HowItWorks";
import PacketExplorer from "../components/PacketExplorer";
import ProblemToProof from "../components/ProblemToProof";
import PrototypeEvidence from "../components/PrototypeEvidence";
import ApplicationContext from "../components/ApplicationContext";
import DroneHero from "../components/DroneHero";
import type { NodeId } from "../simulation/meshSimulator";
import { useSimulation } from "../simulation/SimulationContext";

const MeshNetworkScene = lazy(() => import("../components/MeshNetworkScene"));

function scrollToSection(event: MouseEvent<HTMLAnchorElement>, sectionId: string) {
  event.preventDefault();
  document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function Home({ navOffset }: { navOffset: string }) {
  const [selectedNode, setSelectedNode] = useState<NodeId>("D2");
  const { simulation } = useSimulation();
  const nodeStatus = Object.fromEntries(
    (Object.keys(simulation.nodes) as NodeId[]).map((id) => [
      id,
      simulation.nodes[id].connected && simulation.nodes[id].detected,
    ]),
  );
  return (
    <div className="min-h-screen bg-[#080C12] text-[#F1F5F9]">
      <section
        className={`relative isolate min-h-[calc(100svh-3.5rem)] overflow-hidden ${navOffset}`}
        aria-labelledby="hero-title"
      >
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-50" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-40 top-12 h-[38rem] w-[38rem] rounded-full bg-[#1D4ED8]/10 blur-[120px]" />
        <div className="relative mx-auto grid min-h-[calc(100svh-3.5rem)] max-w-[1600px] items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[.8fr_1.2fr] lg:px-12 lg:py-14">
          <div className="relative z-10 max-w-2xl">
            <p className="mb-6 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#94A3B8] sm:text-xs">
              <span className="h-px w-8 bg-[#60A5FA]" />
              Kennesaw State University
              <span className="hidden text-[#64748B] sm:inline">Computer Science Senior Capstone · C-Day 2026</span>
            </p>
            <h1
              id="hero-title"
              className="max-w-3xl text-4xl font-semibold leading-[1.02] tracking-[-0.05em] sm:text-6xl xl:text-7xl"
            >
              Distributed Mesh <span className="text-[#60A5FA]">Telemetry</span>
              <br />
              &amp; Node Handoff
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-[#94A3B8] sm:text-lg">
              A resilient multi-drone communication system designed to maintain telemetry connectivity when individual
              network nodes become unavailable.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/demo" className="button-primary">
                Launch Interactive Demo <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <a
                href="#technology"
                className="button-secondary"
                onClick={(event) => scrollToSection(event, "technology")}
              >
                Discover Our Technology
              </a>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-xs text-[#94A3B8]">
              <a
                className="inline-flex items-center gap-2 hover:text-[#F1F5F9]"
                href="https://cmt3.research.microsoft.com/api/CDAY2026/Files/435"
                target="_blank"
                rel="noreferrer"
              >
                View research poster <ArrowRight size={13} aria-hidden="true" />
              </a>
              <a
                className="inline-flex items-center gap-2 hover:text-[#F1F5F9]"
                href="https://github.com/CarlosG100/Mesh-Telemetry"
                target="_blank"
                rel="noreferrer"
              >
                Explore GitHub <ArrowRight size={13} aria-hidden="true" />
              </a>
              <a
                className="inline-flex items-center gap-2 hover:text-[#F1F5F9]"
                href={`${import.meta.env.BASE_URL}documents/ANDY8-RED-MeshTelemetry-FinalReport.pdf`}
                target="_blank"
                rel="noreferrer"
              >
                Read final report <ArrowRight size={13} aria-hidden="true" />
              </a>
              <a
                className="inline-flex items-center gap-2 hover:text-[#F1F5F9]"
                href="https://www.youtube.com/watch?v=gzxkJG0dh1k"
                target="_blank"
                rel="noreferrer"
              >
                Watch presentation video <ArrowRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="relative min-w-0">
            <DroneHero />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-[#64748B]">
              <span>Conceptual 3D representation · not a physical aircraft CAD model</span>
              <span>Drag to orbit · scroll to zoom</span>
            </div>
          </div>
          <a
            href="#project-overview"
            className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-[#64748B] hover:text-[#94A3B8] lg:flex"
            onClick={(event) => scrollToSection(event, "project-overview")}
          >
            Discover the project <ArrowDown size={13} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section id="project-overview" className="border-y border-[#243244] bg-[#0F1720]">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[.7fr_1.3fr] lg:py-20">
          <div>
            <p className="eyebrow">01 · The engineering challenge</p>
            <h2 className="mt-4 max-w-md text-3xl font-semibold tracking-tight sm:text-4xl">
              A broken relay should not end the conversation.
            </h2>
          </div>
          <div className="max-w-3xl self-end">
            <p className="text-base leading-7 text-[#94A3B8]">
              A conventional chain relies on every intermediate node. The project explores how distributed
              communications nodes can discover neighbors, monitor heartbeats, invalidate stale paths, and select an
              alternate route when one becomes unavailable.
            </p>
            <div className="mt-6 flex flex-wrap gap-5">
              <Link
                to="/architecture"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#60A5FA] hover:text-[#93C5FD]"
              >
                Inspect the architecture <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                to="/testing"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#60A5FA] hover:text-[#93C5FD]"
              >
                Review validation status <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <HowItWorks />
      <section className="mx-auto grid max-w-[1440px] gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:items-center lg:py-20">
        <div>
          <p className="eyebrow">03 · Resilient by design</p>
          <h2 className="mt-4 max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
            When a relay drops, the route can change.
          </h2>
          <p className="mt-5 max-w-xl text-sm leading-7 text-[#94A3B8]">
            In the browser model, nodes monitor simulated heartbeats, remove unavailable links, and search the remaining
            graph for a path to the ground station. This is an illustrative network simulation, not physical flight
            telemetry.
          </p>
          <Link to="/demo" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-[#60A5FA]">
            Run the relay-failure scenario <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <Suspense
          fallback={
            <div className="grid h-[380px] place-items-center rounded-xl border border-[#243244] bg-[#0F1720] font-mono text-xs text-[#94A3B8]">
              Loading mesh visualization…
            </div>
          }
        >
          <MeshNetworkScene
            className="h-[340px] sm:h-[430px]"
            nodes={nodeStatus}
            route={simulation.route}
            pendingRoute={simulation.pendingRoute}
            status={simulation.networkStatus}
            environment={simulation.environment}
            obstaclesEnabled={simulation.obstaclesEnabled}
            links={simulation.links}
            selectedNode={selectedNode}
            onSelectNode={setSelectedNode}
          />
        </Suspense>
      </section>
      <PacketExplorer />
      <ProblemToProof />

      <section
        id="technology"
        className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:py-24"
        aria-labelledby="technology-title"
      >
        <p className="eyebrow">02 · System elements</p>
        <h2 id="technology-title" className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Flight control stays separate. Telemetry moves across the mesh.
        </h2>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-[#94A3B8]">
          The documented stack pairs PX4 flight control and MAVLink telemetry with ESP32-S3 mesh nodes and SX1262 LoRa
          radios. Physical component placement and wiring should be checked against the built aircraft.
        </p>
        <div className="mt-8 grid gap-px border border-[#243244] bg-[#243244] sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["FLIGHT CONTROL", "MicroAir743v2 · PX4"],
            ["TELEMETRY INTERFACE", "MAVLink over UART"],
            ["MESH PROCESSOR", "ESP32-S3"],
            ["RADIO", "SX1262 · LoRa"],
          ].map(([label, title]) => (
            <div key={label} className="bg-[#0F1720] p-5">
              <p className="font-mono text-[9px] tracking-[0.15em] text-[#60A5FA]">{label}</p>
              <p className="mt-2 text-sm font-medium">{title}</p>
            </div>
          ))}
        </div>
      </section>

      <PrototypeEvidence />
      <ApplicationContext />

      <section className="border-y border-[#243244] bg-[#0F1720]">
        <div className="mx-auto grid max-w-[1440px] items-center gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1fr_auto] lg:py-20">
          <div>
            <p className="eyebrow">C-Day 2026 · ANDY-8</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">See the handoff, step by step.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#94A3B8]">
              Run the browser-based simulator or launch the guided presentation. Both work without physical drone
              hardware and label their telemetry as simulated.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/presentation" className="button-primary">
              Launch C-Day mode <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link to="/team" className="button-secondary">
              Meet the ANDY-8 Team
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
