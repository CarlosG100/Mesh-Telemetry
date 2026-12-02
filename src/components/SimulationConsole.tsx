import { useEffect, useMemo, useRef, useState } from "react";
import {
  createSimulation,
  exportSimulationCsv,
  getAvailableLinks,
  setLinkQuality,
  setNodeConnection,
  setPacketLoss,
  setPacketRate,
  setRunning,
  type NodeId,
} from "../simulation/meshSimulator";
import { useSimulation } from "../simulation/SimulationContext";
import MeshNetworkScene from "./MeshNetworkScene";

const colors = {
  INFO: "#60A5FA",
  WARNING: "#F59E0B",
  FAILURE: "#F59E0B",
  RECOVERY: "#34D399",
  PACKET: "#38BDF8",
};

export default function SimulationConsole() {
  const { simulation, setSimulation, speed, setSpeed } = useSimulation();
  const [selectedNode, setSelectedNode] = useState<NodeId>("D3");
  const [expanded, setExpanded] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const syncFullscreen = () => setExpanded(document.fullscreenElement === panel.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const packetEvents = useMemo(
    () =>
      simulation.events
        .filter((event) => event.message.startsWith("Packet ") && / delivered | dropped /.test(event.message))
        .slice(0, 30)
        .reverse(),
    [simulation.events],
  );
  const deliveryRatio = simulation.sent === 0 ? null : Math.round((simulation.delivered / simulation.sent) * 1000) / 10;
  const meanLatency = simulation.delivered === 0 ? null : simulation.latencyTotalMs / simulation.delivered;
  const packetLoss = simulation.sent === 0 ? null : (simulation.dropped / simulation.sent) * 100;
  const activeNodes = Object.values(simulation.nodes).filter((node) => node.connected && node.detected).length;
  const availableLinks = getAvailableLinks(simulation).length;
  const signalQuality =
    simulation.route.length < 2
      ? null
      : Math.min(
          ...simulation.route.slice(0, -1).map((node, index) => {
            const next = simulation.route[index + 1]!;
            return simulation.links[[node, next].sort().join("-")] ?? 0;
          }),
        );

  const reset = () => setSimulation(createSimulation());
  const exportCsv = () => {
    const blob = new Blob([exportSimulationCsv(simulation)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `cday-simulated-telemetry-${simulation.elapsedSeconds}s.csv`;
      anchor.click();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  };
  const toggleFullscreen = async () => {
    if (!panel.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await panel.current.requestFullscreen();
      }
      setFullscreenError("");
    } catch (error) {
      setFullscreenError(error instanceof Error ? error.message : "Full-screen mode is unavailable.");
    }
  };

  return (
    <section
      ref={panel}
      className={`min-h-[calc(100vh-7rem)] bg-[#080C12] px-4 py-8 text-[#F1F5F9] sm:px-6 lg:px-8 ${expanded ? "fixed inset-0 z-[70] overflow-auto" : ""}`}
      aria-label="Interactive simulated telemetry console"
    >
      <div className="mx-auto max-w-[1480px]">
        <header className="mb-6 flex flex-col justify-between gap-5 border-b border-[#243244] pb-5 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#60A5FA]">
              Demonstration environment · Not physical aircraft telemetry
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Telemetry simulator</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#94A3B8]">
              Browser-side network model for the documented D3 → D2 → D1 → GS topology. Controls affect the shared
              simulation state; packet and route metrics are calculated from generated events.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="console-button" onClick={() => setSimulation((state) => setRunning(state, true))}>
              {simulation.running ? "Running" : simulation.elapsedSeconds > 0 ? "Resume" : "Start"}
            </button>
            <button className="console-button" onClick={() => setSimulation((state) => setRunning(state, false))}>
              Pause
            </button>
            <button className="console-button" onClick={reset}>
              Reset
            </button>
            <button className="console-button" onClick={exportCsv}>
              Export CSV
            </button>
            <button
              className="console-button"
              onClick={() => void toggleFullscreen()}
              aria-label={expanded ? "Exit full screen" : "Enter full screen"}
            >
              {expanded ? "Exit full screen" : "Full screen"}
            </button>
          </div>
        </header>
        {fullscreenError && (
          <p className="mb-4 text-xs text-[#F59E0B]" role="alert">
            {fullscreenError}
          </p>
        )}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,.75fr)]">
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Metric label="Network status" value={simulation.networkStatus} />
              <Metric
                label="Active route"
                value={simulation.route.length ? simulation.route.join(" → ") : "Partitioned"}
              />
              <Metric label="Active nodes / links" value={`${activeNodes} / ${availableLinks}`} />
              <Metric label="Packet delivery" value={deliveryRatio === null ? "—" : `${deliveryRatio}%`} />
              <Metric label="Handoffs" value={String(simulation.handoffCount)} />
              <Metric
                label="Recovery time"
                value={simulation.recoveryTimeSeconds === null ? "—" : `${simulation.recoveryTimeSeconds}s`}
              />
              <Metric label="Packet loss" value={packetLoss === null ? "—" : `${packetLoss.toFixed(1)}%`} />
              <Metric
                label="Mean modeled latency"
                value={meanLatency === null ? "—" : `${meanLatency.toFixed(1)} ms`}
              />
              <Metric label="Packets sent" value={String(simulation.sent)} />
            </div>

            <MeshNetworkScene
              className="h-[390px] sm:h-[480px]"
              nodes={Object.fromEntries(
                (Object.keys(simulation.nodes) as NodeId[]).map((id) => [
                  id,
                  simulation.nodes[id].connected && simulation.nodes[id].detected,
                ]),
              )}
              route={simulation.route}
              pendingRoute={simulation.pendingRoute}
              status={simulation.networkStatus}
              onSelectNode={setSelectedNode}
            />
            <p className="mt-2 text-right font-mono text-[10px] text-[#64748B]">Selected node: {selectedNode}</p>

            <section className="rounded border border-[#243244] bg-[#0F1720] p-4">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-sm font-semibold">Generated packet outcomes</h2>
                <p className="font-mono text-[10px] text-[#94A3B8]">
                  {packetEvents.length
                    ? `Latest ${packetEvents.length} packets · ${simulation.elapsedSeconds}s simulated`
                    : "Start the simulation to generate packets"}
                </p>
              </div>
              <div
                className="flex h-24 items-end gap-1 border-b border-l border-[#243244] px-2"
                role="img"
                aria-label={`Packet outcomes: ${simulation.delivered} delivered, ${simulation.dropped} dropped out of ${simulation.sent} generated`}
              >
                {packetEvents.length ? (
                  packetEvents.map((event) => {
                    const delivered = event.message.includes(" delivered ");
                    return (
                      <span
                        key={event.id}
                        className={`min-w-1 flex-1 rounded-t-sm ${delivered ? "bg-[#34D399]/70" : "bg-[#F59E0B]/80"}`}
                        style={{ height: delivered ? `${35 + ((event.id * 17) % 65)}%` : "18%" }}
                        title={`${event.elapsedSeconds}s — ${event.message}`}
                      />
                    );
                  })
                ) : (
                  <p className="mb-3 w-full text-center text-xs text-[#64748B]">No packets generated yet</p>
                )}
              </div>
              <p className="sr-only">
                Simulated packet delivery ratio is {deliveryRatio === null ? "not yet available" : `${deliveryRatio}%`}.
              </p>
              <div className="mt-3 flex gap-4 text-[10px] text-[#94A3B8]">
                <span>
                  <i className="mr-1 inline-block h-2 w-2 bg-[#34D399]" />
                  Delivered
                </span>
                <span>
                  <i className="mr-1 inline-block h-2 w-2 bg-[#F59E0B]" />
                  Dropped
                </span>
              </div>
            </section>
          </div>

          <aside className="space-y-5">
            <section className="rounded border border-[#243244] bg-[#0F1720] p-4">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 className="text-sm font-semibold">Node health</h2>
                <span className="font-mono text-[10px] text-[#94A3B8]">{simulation.elapsedSeconds}s</span>
              </div>
              <div className="space-y-2">
                {(["D1", "D2", "D3"] as const).map((id) => {
                  const node = simulation.nodes[id];
                  const available = node.connected && node.detected;
                  return (
                    <div
                      key={id}
                      className={`flex items-center justify-between gap-3 rounded border p-3 ${selectedNode === id ? "border-[#60A5FA]/50" : "border-[#243244]"}`}
                    >
                      <button className="min-w-0 text-left" onClick={() => setSelectedNode(id)}>
                        <span className="block font-mono text-xs text-[#F1F5F9]">
                          {id} · {node.label}
                        </span>
                        <span
                          className={`mt-1 block font-mono text-[9px] ${available ? "text-[#34D399]" : "text-[#F59E0B]"}`}
                        >
                          {node.connected ? "HEARTBEAT OK" : node.detected ? "HEARTBEAT TIMEOUT PENDING" : "OFFLINE"}
                        </span>
                      </button>
                      <button
                        className="console-button shrink-0"
                        onClick={() =>
                          setSimulation((state) => setNodeConnection(state, id, !state.nodes[id].connected))
                        }
                        aria-label={`${node.connected ? "Disconnect" : "Restore"} ${id}`}
                      >
                        {node.connected ? "Disconnect" : "Restore"}
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-[#94A3B8]">
                Heartbeat loss is detected after five simulated seconds.{" "}
                {!simulation.nodes.D2.connected && simulation.nodes.D2.detected
                  ? "Failure detection pending; the current primary route is not yet considered recovered."
                  : signalQuality === null
                    ? "No route currently reaches the ground station."
                    : `Weakest active route link: ${signalQuality}%.`}
              </p>
            </section>

            <section className="rounded border border-[#243244] bg-[#0F1720] p-4">
              <h2 className="mb-4 text-sm font-semibold">Simulation controls</h2>
              <Slider
                label="Signal strength"
                value={Math.min(...Object.values(simulation.links))}
                min={0}
                max={100}
                onChange={(value) => setSimulation((state) => setLinkQuality(state, value))}
              />
              <Slider
                label="Injected packet loss"
                value={simulation.packetLossPercent}
                min={0}
                max={100}
                onChange={(value) => setSimulation((state) => setPacketLoss(state, value))}
              />
              <Slider
                label="Packet generation rate"
                value={simulation.packetsPerSecond}
                min={1}
                max={10}
                onChange={(value) => setSimulation((state) => setPacketRate(state, value))}
                unit=" packets/s"
              />
              <label className="mt-4 flex items-center justify-between gap-3 text-xs text-[#94A3B8]">
                Simulation speed
                <select
                  className="rounded border border-[#243244] bg-[#080C12] px-2 py-1.5 text-xs text-[#F1F5F9]"
                  value={speed}
                  onChange={(event) => setSpeed(Number(event.target.value))}
                  aria-label="Simulation speed"
                >
                  {[0.5, 1, 2, 4].map((rate) => (
                    <option value={rate} key={rate}>
                      {rate}×
                    </option>
                  ))}
                </select>
              </label>
            </section>

            <section className="rounded border border-[#243244] bg-[#0F1720] p-4" aria-live="polite">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Network event log</h2>
                <span className="font-mono text-[9px] uppercase text-[#94A3B8]">simulated</span>
              </div>
              <ol className="max-h-64 space-y-3 overflow-auto">
                {simulation.events.slice(0, 12).map((event) => (
                  <li key={event.id} className="border-l pl-3" style={{ borderColor: colors[event.kind] }}>
                    <p className="font-mono text-[9px] text-[#64748B]">
                      T+{event.elapsedSeconds.toString().padStart(3, "0")}s · {event.node} · {event.kind}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#CBD5E1]">{event.message}</p>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded border border-[#243244] bg-[#0F1720] p-3">
      <p className="font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">{label}</p>
      <p className="mt-2 truncate font-mono text-sm font-semibold text-[#F1F5F9]" title={value}>
        {value}
      </p>
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  onChange,
  unit = "%",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  unit?: string;
}) {
  return (
    <label className="mb-4 block">
      <span className="mb-2 flex justify-between gap-2 text-xs text-[#94A3B8]">
        {label}
        <span className="font-mono text-[#F1F5F9]">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[#60A5FA]"
        aria-label={label}
      />
    </label>
  );
}
