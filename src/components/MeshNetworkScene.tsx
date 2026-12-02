import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Html, Lightformer, useProgress } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Group,
  PerspectiveCamera,
  PlaneGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  QuadraticBezierCurve3,
  TubeGeometry,
  Vector3,
  ACESFilmicToneMapping,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { useReducedMotion } from "framer-motion";
import type { EnvironmentId, NetworkStatus, NodeId } from "../simulation/meshSimulator";
import { getEnvironmentAdjustedQuality } from "../simulation/meshSimulator";
import DroneModel, { labelOffsets, preloadDroneModel } from "./DroneModel";
import SceneErrorBoundary from "./SceneErrorBoundary";
import SceneOrbitControls from "./SceneOrbitControls";
import supportsWebGL from "./supportsWebGL";

type Props = {
  className?: string;
  nodes?: Partial<Record<NodeId, boolean>>;
  route?: NodeId[];
  pendingRoute?: NodeId[];
  status?: NetworkStatus;
  environment?: EnvironmentId;
  obstaclesEnabled?: boolean;
  links?: Record<string, number>;
  selectedNode?: NodeId | null;
  onSelectNode?: (node: NodeId) => void;
  quality?: "low" | "medium" | "high";
};

const positions: Record<NodeId, [number, number, number]> = {
  D3: [-2, 1.1, 0.65],
  D2: [-0.6, 2.2, -0.9],
  D1: [0.8, 1.25, -1.1],
  GS: [2.3, 0, 0.1],
};

const nodeNames: Record<NodeId, string> = {
  D1: "Gateway",
  D2: "Relay",
  D3: "Remote node",
  GS: "Ground station",
};

const topologyLinks: [NodeId, NodeId][] = [
  ["D3", "D2"],
  ["D2", "D1"],
  ["D1", "GS"],
  ["D3", "D1"],
];
const sceneTarget: [number, number, number] = [0.1, 1.2, 0];
const DRONE_MODEL_SIZE = 2.2;

export default function MeshNetworkScene({
  className = "",
  nodes = {},
  route = ["D3", "D2", "D1", "GS"],
  pendingRoute = [],
  status = "Connected",
  environment = "open-field",
  obstaclesEnabled = true,
  links = { "D1-D2": 88, "D1-D3": 70, "D1-GS": 92, "D2-D3": 88 },
  selectedNode,
  onSelectNode,
  quality = "medium",
}: Props) {
  const reducedMotion = useReducedMotion();
  const unavailable = typeof window !== "undefined" && !supportsWebGL();
  const [inView, setInView] = useState(false);
  const [cameraVersion, setCameraVersion] = useState(0);
  const [localSelection, setLocalSelection] = useState<NodeId | null>(null);
  const selected = selectedNode === undefined ? localSelection : selectedNode;
  const controls = useRef<OrbitControls | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const handleSelectNode = (node: NodeId) => {
    setLocalSelection(node);
    onSelectNode?.(node);
  };
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? false), {
      rootMargin: "180px 0px",
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!unavailable && inView) preloadDroneModel();
  }, [inView, unavailable]);

  return (
    <div
      ref={container}
      className={`relative isolate overflow-hidden rounded-xl border border-[#243244] bg-[#080C12] ${className}`}
    >
      {unavailable ? (
        <NetworkFallback nodes={nodes} route={route} />
      ) : !inView ? (
        <NetworkScenePoster route={route} />
      ) : (
        <SceneErrorBoundary fallback={<NetworkFallback nodes={nodes} route={route} />}>
          <Canvas
            key={cameraVersion}
            camera={{ position: [2.5, 4.5, 8.2], fov: 43 }}
            dpr={quality === "low" ? [0.75, 1] : quality === "high" ? [1, 2] : [1, 1.35]}
            gl={{ antialias: true, alpha: false, powerPreference: "low-power" }}
            shadows={quality !== "low"}
            fallback={<NetworkFallback nodes={nodes} route={route} />}
            onCreated={({ gl }) => {
              gl.toneMapping = ACESFilmicToneMapping;
              gl.toneMappingExposure = quality === "high" ? 1.18 : 1.12;
            }}
          >
            <color attach="background" args={["#080C12"]} />
            <fog attach="fog" args={["#080C12", 13, 26]} />
            <hemisphereLight args={["#BFD8FF", "#111722", 1.3]} />
            <ambientLight intensity={0.56} />
            <directionalLight
              position={[-4, 9, 6]}
              intensity={3.1}
              castShadow
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
              shadow-camera-left={-8}
              shadow-camera-right={8}
              shadow-camera-top={8}
              shadow-camera-bottom={-8}
              shadow-bias={-0.00015}
            />
            <directionalLight position={[2, 6, 8]} intensity={1.25} color="#DCEBFF" />
            <directionalLight position={[5, 5, -6]} intensity={1.8} color="#75AFFF" />
            <Environment resolution={quality === "high" ? 96 : 64}>
              <Lightformer form="rect" intensity={2.2} position={[0, 7, -4]} scale={[9, 4, 1]} />
              <Lightformer form="rect" intensity={1.3} position={[-5, 3, 2]} scale={[5, 3, 1]} />
              <Lightformer form="rect" intensity={1.1} position={[5, 2, 4]} scale={[4, 2, 1]} />
            </Environment>
            <Suspense fallback={null}>
              <TerrainGrid />
              <EnvironmentGeometry environment={environment} obstaclesEnabled={obstaclesEnabled} />
              {quality !== "low" && (
                <ContactShadows
                  position={[0, 0.015, 0]}
                  opacity={0.38}
                  scale={9}
                  blur={2.4}
                  far={7}
                  resolution={quality === "high" ? 384 : 256}
                />
              )}
              {(["D3", "D2", "D1"] as const).map((id) => (
                <DroneModel
                  key={id}
                  node={id}
                  position={positions[id]}
                  size={DRONE_MODEL_SIZE}
                  online={nodes[id] ?? true}
                  selected={selected === id}
                  showLabel
                  onSelect={handleSelectNode}
                />
              ))}
              <GroundStation
                position={positions.GS}
                online={nodes.GS ?? true}
                selected={selected === "GS"}
                onSelect={handleSelectNode}
              />
              {topologyLinks.map(([from, to]) => (
                <CommunicationLink
                  key={`${from}-${to}`}
                  from={positions[from]}
                  to={positions[to]}
                  active={routeHasLink(route, from, to) && (nodes[from] ?? true) && (nodes[to] ?? true)}
                  recovered={status === "Communication recovered" && routeHasLink(route, from, to)}
                  quality={getEnvironmentAdjustedQuality(
                    environment,
                    obstaclesEnabled,
                    from,
                    to,
                    links[[from, to].sort().join("-")] ?? 0,
                  )}
                  establishing={
                    status === "Establishing connection" &&
                    routeHasLink(pendingRoute, from, to) &&
                    (nodes[from] ?? true) &&
                    (nodes[to] ?? true)
                  }
                  reducedMotion={Boolean(reducedMotion)}
                />
              ))}
              <SceneOrbitControls ref={controls} target={sceneTarget} maxDistance={18} maxPolarAngle={Math.PI / 2.02} />
              <CameraFocus selectedNode={selected} controls={controls} />
            </Suspense>
          </Canvas>
        </SceneErrorBoundary>
      )}
      <ModelLoadingIndicator />
      <div className="pointer-events-none absolute bottom-3 left-3 rounded border border-[#243244] bg-[#0B1119]/90 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.13em] text-[#94A3B8]">
        Conceptual aircraft · local CC0 model · animated telemetry path
      </div>
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none absolute bottom-12 right-3 rounded border border-[#243244] bg-[#0B1119]/95 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
          status === "Connected" || status === "Communication recovered"
            ? "text-emerald-300"
            : status === "Network partitioned"
              ? "text-amber-300"
              : "text-[#93C5FD]"
        }`}
      >
        Simulated network · {status}
      </div>
      <div className="absolute right-3 top-3 flex items-center gap-2">
        <span className="rounded border border-[#243244] bg-[#0B1119]/90 px-2.5 py-1.5 font-mono text-[9px] uppercase text-[#94A3B8]">
          Drag orbit · right-drag pan · scroll zoom
        </span>
        <button
          className="rounded border border-[#243244] bg-[#0B1119]/95 px-2.5 py-1.5 font-mono text-[9px] uppercase text-[#CBD5E1] hover:border-[#60A5FA]/60"
          onClick={() => setCameraVersion((version) => version + 1)}
        >
          Reset view
        </button>
      </div>
    </div>
  );
}

function NetworkScenePoster({ route }: Pick<Props, "route">) {
  return (
    <div className="grid h-full min-h-[280px] place-items-center bg-[radial-gradient(ellipse_at_center,#152235_0%,#080C12_72%)] p-6">
      <div className="text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#60A5FA]">Simulated mesh network</p>
        <p className="mt-3 text-lg font-medium text-[#E2E8F0]">
          {route?.length ? route.join(" → ") : "No available route"}
        </p>
        <p className="mt-2 text-xs text-[#94A3B8]">Interactive visualization loads when it enters view.</p>
      </div>
    </div>
  );
}

function routeHasLink(route: NodeId[], from: NodeId, to: NodeId) {
  return route.some(
    (node, index) => (node === from && route[index + 1] === to) || (node === to && route[index + 1] === from),
  );
}

function NetworkFallback({ nodes, route }: Pick<Props, "nodes" | "route">) {
  const labels = route?.length ? route.join(" → ") : "No available route";
  return (
    <div className="grid min-h-[280px] place-items-center p-6">
      <div className="w-full max-w-xl">
        <p className="mb-5 text-center text-xs text-[#94A3B8]">
          Interactive 3D is unavailable on this device. Network state remains available below.
        </p>
        <div className="flex items-center justify-between gap-2" role="img" aria-label={`Network route: ${labels}`}>
          {(["D3", "D2", "D1", "GS"] as NodeId[]).map((id, index) => {
            const online = nodes?.[id] ?? true;
            return (
              <div key={id} className="flex min-w-0 flex-1 items-center gap-2">
                <div
                  className={`rounded border px-3 py-2 text-center font-mono text-xs ${online ? "border-[#60A5FA]/40 text-[#F1F5F9]" : "border-[#F59E0B]/50 text-[#F59E0B]"}`}
                >
                  <div>{id}</div>
                  <div className="mt-1 text-[9px] text-[#94A3B8]">{nodeNames[id]}</div>
                </div>
                {index < 3 && (
                  <span
                    aria-hidden="true"
                    className={index === 0 && labels.includes("D3 → D1") ? "text-slate-600" : "text-[#60A5FA]"}
                  >
                    · · ·
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-5 text-center font-mono text-xs text-[#60A5FA]">{labels}</p>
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

function TerrainGrid() {
  const plane = useMemo(() => new PlaneGeometry(10, 10), []);
  const floor = useMemo(
    () => new Mesh(plane, new MeshStandardMaterial({ color: "#0A1018", roughness: 0.76 })),
    [plane],
  );
  return (
    <group position={[0, -0.025, 0]}>
      <primitive object={floor} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
      <gridHelper args={[9, 18, "#27374A", "#172331"]} position={[0, 0.004, 0]} />
    </group>
  );
}

function EnvironmentGeometry({
  environment,
  obstaclesEnabled,
}: {
  environment: EnvironmentId;
  obstaclesEnabled: boolean;
}) {
  if (!obstaclesEnabled || environment === "open-field") return null;
  if (environment === "urban") {
    return (
      <group>
        <Building position={[0.35, 1.5, -0.48]} size={[0.75, 3, 0.65]} tone="#263442" />
        <Building position={[1.72, 1.25, 1.2]} size={[0.75, 2.5, 0.72]} tone="#1D2A36" />
        <Building position={[-0.1, 0.82, -2.35]} size={[0.7, 1.64, 0.65]} tone="#202D39" />
      </group>
    );
  }
  return <MountainLandscape />;
}

function MountainLandscape() {
  return (
    <group>
      <Ridge position={[0, 0, -1.35]} scale={[1.15, 1.1, 1]} tone="#34404A" />
      <Ridge position={[1.8, 0, 1.1]} scale={[0.95, 0.84, 0.82]} tone="#27333D" />
      <Ridge position={[-2.4, 0, -1.6]} scale={[0.72, 0.62, 0.7]} tone="#202C36" />
      <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9, 9]} />
        <meshStandardMaterial color="#17251F" roughness={1} />
      </mesh>
    </group>
  );
}

function Ridge({
  position,
  scale,
  tone,
}: {
  position: [number, number, number];
  scale: [number, number, number];
  tone: string;
}) {
  const geometry = useMemo(() => {
    const profile = [-1, -0.76, -0.48, -0.18, 0.08, 0.28, 0.55, 0.82, 1];
    const heights = [0.12, 0.35, 0.58, 0.92, 1.28, 0.78, 1.05, 0.42, 0.16];
    const vertices: number[] = [];
    const indices: number[] = [];
    profile.forEach((x, index) => {
      const y = heights[index]!;
      vertices.push(x, 0, -0.45, x * 0.86, y, 0, x, 0, 0.45);
      const base = index * 9;
      if (index > 0) {
        const previous = base - 9;
        indices.push(previous, previous + 1, base + 1, previous, base + 1, base);
        indices.push(previous + 1, previous + 2, base + 2, previous + 1, base + 2, base + 1);
      }
    });
    const result = new BufferGeometry();
    result.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    result.setIndex(indices);
    result.computeVertexNormals();
    return result;
  }, []);
  return (
    <mesh position={position} scale={scale} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={tone} roughness={0.94} metalness={0.04} flatShading />
    </mesh>
  );
}

function Building({
  position,
  size,
  tone,
}: {
  position: [number, number, number];
  size: [number, number, number];
  tone: string;
}) {
  const [width, height, depth] = size;
  return (
    <group position={position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={tone} metalness={0.35} roughness={0.72} />
      </mesh>
      <mesh position={[0, height / 2 + 0.025, 0]} castShadow>
        <boxGeometry args={[width * 0.88, 0.05, depth * 0.88]} />
        <meshStandardMaterial color="#455564" metalness={0.46} roughness={0.58} />
      </mesh>
      {[-1, 0, 1].map((row) =>
        [-1, 1].map((side) => (
          <mesh key={`${row}-${side}`} position={[side * width * 0.24, row * 0.42, depth / 2 + 0.006]}>
            <planeGeometry args={[width * 0.22, 0.17]} />
            <meshStandardMaterial
              color="#183149"
              emissive="#0C2942"
              emissiveIntensity={0.45}
              metalness={0.38}
              roughness={0.24}
            />
          </mesh>
        )),
      )}
    </group>
  );
}

function GroundStation({
  position,
  online,
  selected,
  onSelect,
}: {
  position: [number, number, number];
  online: boolean;
  selected: boolean;
  onSelect?: (node: NodeId) => void;
}) {
  return (
    <group
      position={position}
      onClick={(event) => {
        event.stopPropagation();
        onSelect?.("GS");
      }}
    >
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.25, 0.62]} />
        <meshStandardMaterial color="#202A35" metalness={0.55} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.48, -0.13]} rotation={[-0.2, 0, 0]} castShadow>
        <boxGeometry args={[0.78, 0.46, 0.055]} />
        <meshStandardMaterial color="#384757" metalness={0.58} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.48, -0.095]} rotation={[-0.2, 0, 0]}>
        <planeGeometry args={[0.68, 0.36]} />
        <meshStandardMaterial
          color={online ? "#10283A" : "#291B0B"}
          emissive={online ? "#0B4770" : "#7C3A06"}
          emissiveIntensity={0.55}
          roughness={0.24}
        />
      </mesh>
      <mesh position={[0.69, 0.18, 0.06]} castShadow>
        <boxGeometry args={[0.48, 0.32, 0.4]} />
        <meshStandardMaterial color="#303B46" metalness={0.68} roughness={0.34} />
      </mesh>
      <mesh position={[0.69, 0.35, 0.06]}>
        <boxGeometry args={[0.27, 0.015, 0.2]} />
        <meshBasicMaterial color="#60A5FA" />
      </mesh>
      {selected && (
        <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.72, 0.012, 5, 48]} />
          <meshBasicMaterial color="#60A5FA" transparent opacity={0.78} />
        </mesh>
      )}
      {[-0.3, 0.76].map((x) => (
        <mesh key={x} position={[x, 0.54, 0.22]} castShadow>
          <cylinderGeometry args={[0.009, 0.009, 0.65, 8]} />
          <meshStandardMaterial color="#BBC7D4" metalness={0.75} roughness={0.28} />
        </mesh>
      ))}
      <Html position={[-0.45, 1.38, 0]} center distanceFactor={12}>
        <div className="whitespace-nowrap rounded border border-[#243244] bg-[#0B1119]/95 px-1.5 py-0.5 font-mono text-[9px] text-[#E2E8F0]">
          <span className={online ? "text-emerald-400" : "text-amber-400"}>●</span> GS · Ground station
        </div>
      </Html>
    </group>
  );
}

function CommunicationLink({
  from,
  to,
  active,
  recovered,
  quality,
  establishing,
  reducedMotion,
}: {
  from: [number, number, number];
  to: [number, number, number];
  active: boolean;
  recovered: boolean;
  quality: number;
  establishing: boolean;
  reducedMotion: boolean;
}) {
  const packet = useRef<Group>(null);
  const curve = useMemo(() => {
    const start = new Vector3(from[0], from[1] + (from[1] === 0 ? 0.65 : 0.42), from[2]);
    const end = new Vector3(to[0], to[1] + (to[1] === 0 ? 0.65 : 0.42), to[2]);
    const control = start
      .clone()
      .lerp(end, 0.5)
      .add(new Vector3(0, 0.4, 0));
    return new QuadraticBezierCurve3(start, control, end);
  }, [from, to]);
  const geometry = useMemo(
    () => new TubeGeometry(curve, 28, active ? 0.012 : establishing ? 0.009 : 0.005, 5, false),
    [active, curve, establishing],
  );
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color:
          establishing || quality < 55
            ? "#FBBF24"
            : recovered
              ? "#34D399"
              : active
                ? "#66B8FF"
                : quality >= 15
                  ? "#617286"
                  : "#465260",
        transparent: true,
        opacity: active ? 0.88 : establishing ? 0.78 : quality >= 15 ? 0.32 : 0.16,
        toneMapped: false,
      }),
    [active, establishing, quality, recovered],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ clock }) => {
    if (!packet.current || reducedMotion || (!active && !establishing)) return;
    packet.current.position.copy(curve.getPointAt((clock.elapsedTime * 0.34) % 1));
  });
  return (
    <group>
      <mesh geometry={geometry} material={material} />
      {(active || establishing) && !reducedMotion && (
        <group ref={packet}>
          <mesh>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshBasicMaterial color={active ? "#A8DDFF" : "#FDE68A"} toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function CameraFocus({
  selectedNode,
  controls,
}: {
  selectedNode: NodeId | null;
  controls: React.RefObject<OrbitControls | null>;
}) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const target = useMemo(() => new Vector3(...sceneTarget), []);
  const previousSelection = useRef(selectedNode);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const viewDirection = new Vector3(0.26, 0.36, 1).normalize();
    const right = new Vector3(viewDirection.z, 0, -viewDirection.x).normalize();
    const up = new Vector3().crossVectors(viewDirection, right).normalize();
    let minHorizontal = Infinity;
    let maxHorizontal = -Infinity;
    let minVertical = Infinity;
    let maxVertical = -Infinity;
    const include = (point: Vector3, horizontalRadius: number, verticalRadius: number) => {
      const relative = point.clone().sub(target);
      const horizontal = relative.dot(right);
      const vertical = relative.dot(up);
      minHorizontal = Math.min(minHorizontal, horizontal - horizontalRadius);
      maxHorizontal = Math.max(maxHorizontal, horizontal + horizontalRadius);
      minVertical = Math.min(minVertical, vertical - verticalRadius);
      maxVertical = Math.max(maxVertical, vertical + verticalRadius);
    };
    for (const [node, position] of Object.entries(positions) as [NodeId, [number, number, number]][]) {
      const center = new Vector3(...position);
      include(center, node === "GS" ? 0.72 : 1.2, node === "GS" ? 0.85 : 0.78);
      if (node !== "GS") {
        const labelOffset = labelOffsets[node];
        include(
          center.clone().add(new Vector3(labelOffset[0], DRONE_MODEL_SIZE * 0.38 + labelOffset[1], labelOffset[2])),
          0.78,
          0.2,
        );
      }
    }
    include(new Vector3(positions.GS[0] - 0.45, 1.38, positions.GS[2]), 1.1, 0.2);
    const aspect = size.width / Math.max(size.height, 1);
    const halfWidth = (maxHorizontal - minHorizontal) / 2;
    const halfHeight = (maxVertical - minVertical) / 2;
    const halfFov = (camera.fov * Math.PI) / 360;
    const distance = Math.max(5.8, (Math.max(halfHeight, halfWidth / aspect) / Math.tan(halfFov)) * 1.12);
    camera.position.copy(target).addScaledVector(viewDirection, distance);
    camera.lookAt(target);
    controls.current?.target.copy(target);
    controls.current?.update();
  }, [camera, controls, size.height, size.width, target]);
  useEffect(() => {
    if (previousSelection.current !== selectedNode) {
      target.set(...(selectedNode ? positions[selectedNode] : sceneTarget));
      previousSelection.current = selectedNode;
    }
  }, [selectedNode, target]);
  useFrame((_, delta) => {
    if (controls.current) {
      const ease = 1 - Math.exp(-delta * 1.45);
      const currentTarget = controls.current.target.clone();
      controls.current.target.lerp(target, ease);
      camera.position.add(controls.current.target.clone().sub(currentTarget));
      controls.current.update();
    } else {
      camera.lookAt(target);
    }
  });
  return null;
}
