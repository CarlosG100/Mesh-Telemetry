import { Canvas } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, useProgress } from "@react-three/drei";
import { Suspense, useEffect, useState } from "react";
import { ACESFilmicToneMapping } from "three";
import type { DroneComponent } from "./DroneModel";
import DroneModel, { preloadDroneModel } from "./DroneModel";
import SceneErrorBoundary from "./SceneErrorBoundary";
import supportsWebGL from "./supportsWebGL";

type Part = { id: DroneComponent; name: string; function: string; interface: string; color: string };

const parts: Part[] = [
  {
    id: "frame",
    name: "Quadcopter frame",
    function: "Supports the aircraft components and motor arms.",
    interface: "Mechanical structure; exact mounting geometry is conceptual.",
    color: "#64748B",
  },
  {
    id: "motors",
    name: "Motors & propellers",
    function: "Provide aircraft lift and motion under flight-controller commands.",
    interface: "Motor-to-flight-controller electrical interface; configuration not shown.",
    color: "#94A3B8",
  },
  {
    id: "controller",
    name: "MicroAir743v2 · PX4",
    function: "Flight controller running PX4 and producing vehicle telemetry.",
    interface: "MAVLink telemetry link to the communications node.",
    color: "#60A5FA",
  },
  {
    id: "battery",
    name: "Flight battery",
    function: "Aircraft energy source shown as a conceptual component.",
    interface: "Power distribution and exact battery specification are not depicted.",
    color: "#F59E0B",
  },
  {
    id: "comms",
    name: "ESP32-S3",
    function: "Communications processor running the mesh-node software.",
    interface: "Receives MAVLink telemetry and handles mesh packet processing.",
    color: "#38BDF8",
  },
  {
    id: "radio",
    name: "SX1262 LoRa",
    function: "Radio transceiver for inter-node mesh communication.",
    interface: "Connected to the communications processor; antenna/wiring layout is not to scale.",
    color: "#34D399",
  },
  {
    id: "gps",
    name: "GPS module",
    function: "Position source documented as part of the flight system.",
    interface: "Connected through the flight-control stack; exact model is not specified here.",
    color: "#A78BFA",
  },
];

export default function HardwareExplorer() {
  const [selected, setSelected] = useState<DroneComponent>("controller");
  const [explosion, setExplosion] = useState(0.7);
  const [isolated, setIsolated] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const active = parts.find((part) => part.id === selected)!;

  return (
    <main className="min-h-screen bg-[#080C12] px-4 py-10 text-[#F1F5F9] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1480px]">
        <header className="max-w-3xl">
          <p className="eyebrow">Conceptual hardware explorer</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Inside a mesh-enabled aircraft</h1>
          <p className="mt-4 text-sm leading-6 text-[#94A3B8]">
            Inspect a detailed conceptual quadcopter model and the documented system stack. This is not a measured CAD
            model: dimensions, mounting, wiring, and exact component placement are not represented.
          </p>
        </header>

        <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
          <section aria-label="Interactive conceptual 3D hardware model">
            <HardwareScene
              selected={selected}
              explosion={explosion}
              isolated={isolated}
              resetKey={resetKey}
              onSelect={setSelected}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex min-w-[240px] flex-1 items-center gap-3 text-xs text-[#94A3B8]">
                Component separation
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={explosion}
                  onChange={(event) => setExplosion(Number(event.target.value))}
                  className="flex-1 accent-[#60A5FA]"
                  aria-label="Component separation"
                />
              </label>
              <button className="console-button" onClick={() => setExplosion(explosion ? 0 : 0.7)}>
                {explosion ? "Assembled view" : "Exploded view"}
              </button>
              <button className="console-button" onClick={() => setResetKey((key) => key + 1)}>
                Reset camera
              </button>
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded border border-[#243244] bg-[#0F1720] p-4" aria-live="polite">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#60A5FA]">Selected component</p>
                  <h2 className="mt-2 text-lg font-semibold">{active.name}</h2>
                </div>
                <button className="console-button" onClick={() => setIsolated((value) => !value)}>
                  {isolated ? "Show all" : "Isolate"}
                </button>
              </div>
              <p className="mt-4 text-sm leading-6 text-[#CBD5E1]">{active.function}</p>
              <p className="mt-3 border-t border-[#243244] pt-3 text-xs leading-5 text-[#94A3B8]">{active.interface}</p>
            </section>

            <section className="rounded border border-[#243244] bg-[#0F1720] p-4">
              <h2 className="mb-3 text-sm font-semibold">Documented component stack</h2>
              <div className="space-y-1">
                {parts.map((part) => (
                  <button
                    key={part.id}
                    className={`w-full rounded border px-3 py-2.5 text-left text-xs transition-colors ${selected === part.id ? "border-[#60A5FA]/50 bg-[#60A5FA]/10 text-[#F1F5F9]" : "border-transparent text-[#94A3B8] hover:bg-[#141C26]"}`}
                    onClick={() => setSelected(part.id)}
                    aria-pressed={selected === part.id}
                  >
                    <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: part.color }} />
                    {part.name}
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded border border-[#243244] bg-[#0F1720] p-4">
              <h2 className="text-sm font-semibold">Telemetry data path</h2>
              <ol className="mt-3 space-y-2 font-mono text-[10px] text-[#94A3B8]">
                {[
                  "PX4 flight controller",
                  "MAVLink telemetry interface",
                  "ESP32-S3 mesh node",
                  "SX1262 LoRa radio",
                  "Mesh relay → gateway → ground station",
                ].map((item, index) => (
                  <li key={item} className="flex gap-3">
                    <span className="text-[#60A5FA]">0{index + 1}</span>
                    {item}
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
        <p className="mt-6 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-[#64748B]">
          Conceptual visual representation · not an exact reproduction of the project prototypes
        </p>
      </div>
    </main>
  );
}

function HardwareScene({
  selected,
  explosion,
  isolated,
  resetKey,
  onSelect,
}: {
  selected: DroneComponent;
  explosion: number;
  isolated: boolean;
  resetKey: number;
  onSelect: (part: DroneComponent) => void;
}) {
  const webglUnavailable = typeof window !== "undefined" && !supportsWebGL();
  useEffect(() => {
    if (!webglUnavailable) preloadDroneModel();
  }, [webglUnavailable]);

  return (
    <div className="relative h-[420px] overflow-hidden rounded-xl border border-[#243244] bg-[#080C12] sm:h-[560px]">
      {webglUnavailable ? (
        <HardwareFallback selected={selected} />
      ) : (
        <SceneErrorBoundary fallback={<HardwareFallback selected={selected} />}>
          <Canvas
            key={resetKey}
            camera={{ position: [3.4, 2.8, 4.8], fov: 40 }}
            dpr={[1, 1.5]}
            gl={{ antialias: true, powerPreference: "low-power" }}
            fallback={<HardwareFallback selected={selected} />}
            shadows
            onCreated={({ gl }) => {
              gl.toneMapping = ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.12;
            }}
          >
            <color attach="background" args={["#080C12"]} />
            <fog attach="fog" args={["#080C12", 8, 18]} />
            <hemisphereLight args={["#BFD8FF", "#111722", 1.1]} />
            <ambientLight intensity={0.45} />
            <directionalLight position={[-4, 8, 5]} intensity={3} castShadow />
            <directionalLight position={[4, 4, -5]} intensity={1.6} color="#75AFFF" />
            <Environment resolution={64}>
              <Lightformer form="rect" intensity={2} position={[0, 6, -3]} scale={[7, 3, 1]} />
              <Lightformer form="rect" intensity={1.2} position={[-4, 2, 3]} scale={[4, 3, 1]} />
            </Environment>
            <Suspense fallback={<SceneLoading />}>
              <mesh position={[0, -0.78, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <planeGeometry args={[9, 9]} />
                <meshStandardMaterial color="#0A1018" roughness={0.78} />
              </mesh>
              <gridHelper args={[7, 14, "#243244", "#17212D"]} position={[0, -0.775, 0]} />
              <ContactShadows position={[0, -0.77, 0]} opacity={0.42} scale={5} blur={2.2} far={2.5} resolution={256} />
              <DroneModel
                size={2.45}
                hover={false}
                highlightedComponent={selected}
                isolateComponent={isolated}
                explosion={explosion}
                onSelectComponent={onSelect}
              />
              <OrbitControls
                makeDefault
                enableDamping
                dampingFactor={0.08}
                target={[0, 0, 0]}
                minDistance={3.5}
                maxDistance={10}
              />
            </Suspense>
          </Canvas>
        </SceneErrorBoundary>
      )}
      {!webglUnavailable && <ModelLoadingIndicator />}
      <div className="pointer-events-none absolute left-3 top-3 rounded border border-[#243244] bg-[#0F1720]/90 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
        Conceptual geometry · select components · drag to orbit · scroll to zoom
      </div>
    </div>
  );
}

function HardwareFallback({ selected }: { selected: DroneComponent }) {
  const name = parts.find((part) => part.id === selected)?.name ?? "Aircraft components";
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#60A5FA]">Accessible hardware schematic</p>
        <svg
          viewBox="0 0 280 150"
          className="mx-auto mt-5 w-full max-w-sm"
          role="img"
          aria-label={`Conceptual quadcopter schematic highlighting ${name}`}
        >
          <g stroke="#64748B" strokeWidth="7" strokeLinecap="round">
            <path d="m96 64-47-26M184 64l47-26M96 86l-47 26m135-48 47-26M184 86l47 26" />
          </g>
          <g fill="#0F1720" stroke="#60A5FA" strokeWidth="3">
            <circle cx="45" cy="35" r="13" />
            <circle cx="235" cy="35" r="13" />
            <circle cx="45" cy="115" r="13" />
            <circle cx="235" cy="115" r="13" />
            <rect x="95" y="58" width="90" height="38" rx="8" />
          </g>
          <text x="140" y="82" fill="#F1F5F9" fontFamily="monospace" fontSize="10" textAnchor="middle">
            {selected.toUpperCase()}
          </text>
        </svg>
        <p className="mt-4 text-xs leading-relaxed text-[#94A3B8]">
          WebGL is unavailable. The schematic is conceptual; component descriptions and data flow remain available.
        </p>
      </div>
    </div>
  );
}

function SceneLoading() {
  const { progress } = useProgress();
  return (
    <div className="grid h-full place-items-center">
      <div
        role="status"
        className="rounded border border-[#243244] bg-[#0B1119]/95 px-4 py-3 text-center font-mono text-[10px] text-[#CBD5E1]"
      >
        Loading aircraft model {Math.round(progress)}%
      </div>
    </div>
  );
}

function ModelLoadingIndicator() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute bottom-3 right-3 rounded border border-[#243244] bg-[#0B1119]/95 px-2.5 py-1.5 font-mono text-[9px] text-[#CBD5E1]"
    >
      Loading local aircraft · {Math.round(progress)}%
    </div>
  );
}
