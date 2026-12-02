import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, useProgress } from "@react-three/drei";
import { Suspense, useEffect, useRef } from "react";
import { ACESFilmicToneMapping, Group } from "three";
import type { ReactNode } from "react";
import DroneModel, { preloadDroneModel } from "./DroneModel";
import SceneErrorBoundary from "./SceneErrorBoundary";
import supportsWebGL from "./supportsWebGL";

export default function DroneHero() {
  const unavailable = typeof window !== "undefined" && !supportsWebGL();

  useEffect(() => {
    if (!unavailable) preloadDroneModel();
  }, [unavailable]);

  if (unavailable) return <HeroFallback />;

  return (
    <div className="relative isolate h-[380px] overflow-hidden rounded-xl border border-[#243244] bg-[#080C12] sm:h-[500px] lg:h-[660px]">
      <SceneErrorBoundary fallback={<HeroFallback />}>
        <Canvas
          camera={{ position: [3.3, 2.8, 5.2], fov: 36 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: false, powerPreference: "low-power" }}
          shadows
          onCreated={({ gl }) => {
            gl.toneMapping = ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.12;
          }}
        >
          <color attach="background" args={["#080C12"]} />
          <fog attach="fog" args={["#080C12", 8, 17]} />
          <hemisphereLight args={["#DCEBFF", "#111722", 1.45]} />
          <ambientLight intensity={0.78} />
          <directionalLight
            position={[-4, 8, 5]}
            intensity={4.2}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          <directionalLight position={[4, 4, 6]} intensity={2.2} color="#E5F0FF" />
          <directionalLight position={[4, 4, -5]} intensity={1.8} color="#7CB9FF" />
          <Environment resolution={96}>
            <Lightformer form="rect" intensity={2.2} position={[0, 6, -3]} scale={[8, 3, 1]} />
            <Lightformer form="rect" intensity={1.6} position={[-4, 2, 3]} scale={[4, 3, 1]} />
            <Lightformer form="rect" intensity={1.1} position={[5, 2, 2]} scale={[4, 2, 1]} />
          </Environment>
          <Suspense fallback={null}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.65, 0]} receiveShadow>
              <planeGeometry args={[20, 20]} />
              <meshStandardMaterial color="#151B24" roughness={0.5} metalness={0.18} />
            </mesh>
            <ContactShadows position={[0, -0.62, 0]} opacity={0.48} scale={7} blur={2.4} far={5} resolution={256} />
            <SlowTurn>
              <DroneModel size={3.75} hover showLabel={false} />
            </SlowTurn>
            <OrbitControls
              makeDefault
              enablePan={false}
              minDistance={3.6}
              maxDistance={8}
              minPolarAngle={Math.PI * 0.26}
              maxPolarAngle={Math.PI * 0.7}
              target={[0, 0, 0]}
              enableDamping
              dampingFactor={0.06}
            />
          </Suspense>
        </Canvas>
      </SceneErrorBoundary>
      <HeroLoadingIndicator />
      <div className="pointer-events-none absolute bottom-3 left-3 rounded border border-[#243244] bg-[#0B1119]/90 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.13em] text-[#94A3B8]">
        Conceptual aircraft · local model · drag to inspect
      </div>
      <div className="pointer-events-none absolute right-3 top-3 rounded border border-[#243244] bg-[#0B1119]/90 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.13em] text-[#94A3B8]">
        Product visualization
      </div>
    </div>
  );
}

function SlowTurn({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y += delta * 0.11;
  });
  return <group ref={group}>{children}</group>;
}

function HeroLoadingIndicator() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div
      role="status"
      className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded border border-[#243244] bg-[#0B1119]/95 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]"
    >
      Loading local aircraft · {Math.round(progress)}%
    </div>
  );
}

function HeroFallback() {
  return (
    <div className="grid h-full min-h-[300px] place-items-center rounded-xl border border-[#243244] bg-[#0F1720] p-8 text-center">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#60A5FA]">Local 3D preview unavailable</p>
        <p className="mt-3 max-w-sm text-sm leading-6 text-[#94A3B8]">
          The interactive demo and project information remain available on this device.
        </p>
      </div>
    </div>
  );
}
