import { Html, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Box3, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from "three";
import { clone as cloneScene } from "three/addons/utils/SkeletonUtils.js";
import type { NodeId } from "../simulation/meshSimulator";

const MODEL_URL = `${import.meta.env.BASE_URL}models/quadcopter.glb`;

export type DroneComponent = "frame" | "motors" | "controller" | "battery" | "comms" | "radio" | "gps";

type Props = {
  node?: NodeId;
  position?: [number, number, number];
  size?: number;
  online?: boolean;
  selected?: boolean;
  hover?: boolean;
  showLabel?: boolean;
  highlightedComponent?: DroneComponent;
  isolateComponent?: boolean;
  explosion?: number;
  onSelect?: (node: NodeId) => void;
  onSelectComponent?: (component: DroneComponent) => void;
};

type PreparedModel = {
  root: Group;
  rotors: Group[];
  explodableParts: { object: Object3D; origin: Vector3; direction: Vector3 }[];
};

export function preloadDroneModel() {
  useGLTF.preload(MODEL_URL);
}

export default function DroneModel({
  node,
  position = [0, 0, 0],
  size = 1.65,
  online = true,
  selected = false,
  hover = true,
  showLabel = false,
  highlightedComponent,
  isolateComponent = false,
  explosion = 0,
  onSelect,
  onSelectComponent,
}: Props) {
  const { scene } = useGLTF(MODEL_URL);
  const prepared = useMemo(() => prepareModel(scene, size), [scene, size]);
  const floatingRoot = useRef<Group>(null);

  useEffect(() => {
    prepared.root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const selectedPart = highlightedComponent && matchesComponent(object, highlightedComponent);
      const baseMaterials = (object.userData.baseMaterials ?? []) as MeshStandardMaterial[];
      for (const material of baseMaterials) {
        material.color.copy(material.userData.baseColor as Color);
        material.emissive.copy(material.userData.baseEmissive as Color);
        material.emissiveIntensity = material.userData.baseEmissiveIntensity as number;
        material.opacity = material.userData.baseOpacity as number;
        material.transparent = material.userData.baseTransparent as boolean;
        material.depthWrite = material.userData.baseDepthWrite as boolean;

        if (isolateComponent && !selectedPart) {
          material.color.multiplyScalar(0.13);
          material.transparent = true;
          material.opacity = 0.2;
          material.depthWrite = false;
        } else if (selectedPart && material.emissive) {
          material.emissive.set("#60A5FA");
          material.emissiveIntensity = 0.65;
        }

        if (!online) {
          material.color.multiplyScalar(0.35);
          material.emissive.set("#4A2A08");
          material.emissiveIntensity = 0.08;
        }
      }
    });
  }, [highlightedComponent, isolateComponent, online, prepared]);

  useFrame(({ clock }, delta) => {
    if (floatingRoot.current) {
      floatingRoot.current.position.set(
        position[0],
        position[1] + (hover ? Math.sin(clock.elapsedTime * 1.05) * 0.035 : 0),
        position[2],
      );
    }
    for (const rotor of prepared.rotors) {
      if (online) rotor.rotation.y += delta * (rotor.userData.direction === -1 ? -19 : 19);
    }
    for (const part of prepared.explodableParts) {
      part.object.position.copy(part.origin).addScaledVector(part.direction, explosion * 0.025);
    }
  });

  return (
    <group
      ref={floatingRoot}
      position={position}
      onClick={(event) => {
        if (!node || !onSelect) return;
        event.stopPropagation();
        onSelect(node);
      }}
    >
      <primitive
        object={prepared.root}
        onClick={(event: { object: Object3D; stopPropagation: () => void }) => {
          if (!onSelectComponent) return;
          const component = componentForObject(event.object);
          if (!component) return;
          event.stopPropagation();
          onSelectComponent(component);
        }}
      />
      {selected && (
        <mesh position={[0, -size * 0.23, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[size * 0.53, 0.009, 5, 64]} />
          <meshBasicMaterial color="#60A5FA" transparent opacity={0.75} />
        </mesh>
      )}
      {!online && (
        <mesh position={[0, size * 0.28, 0]}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshBasicMaterial color="#F59E0B" />
        </mesh>
      )}
      {showLabel && node && (
        <Html
          position={[labelOffsets[node][0], size * 0.38 + labelOffsets[node][1], labelOffsets[node][2]]}
          center
          distanceFactor={12}
          zIndexRange={[8, 0]}
        >
          <div className="whitespace-nowrap rounded border border-[#243244] bg-[#0B1119]/95 px-1.5 py-0.5 text-center font-mono text-[9px] text-[#E2E8F0] shadow-lg">
            <span className={online ? "text-emerald-400" : "text-amber-400"}>●</span> {node} ·{" "}
            {node === "GS" ? "Ground station" : droneNames[node]}
          </div>
        </Html>
      )}
    </group>
  );
}

const droneNames: Record<NodeId, string> = {
  D1: "Gateway",
  D2: "Relay",
  D3: "Remote node",
  GS: "Ground station",
};

export const labelOffsets: Record<NodeId, [number, number, number]> = {
  D1: [0.58, 0.55, 0],
  D2: [-0.5, 0.78, 0],
  D3: [0.55, 0.78, 0],
  GS: [0.6, 0.9, 0],
};

function prepareModel(source: Group, size: number): PreparedModel {
  const modelScene = cloneScene(source);
  const root = new Group();
  root.add(modelScene);
  if (!root.getObjectByName("GPS module")) modelScene.add(createGpsModule());

  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    const materials = (Array.isArray(object.material) ? object.material : [object.material]).map((material) => {
      const copy = material.clone();
      if (copy instanceof MeshStandardMaterial) {
        refineEngineeringFinish(copy);
        copy.userData.baseColor = copy.color.clone();
        copy.userData.baseEmissive = copy.emissive.clone();
        copy.userData.baseEmissiveIntensity = copy.emissiveIntensity;
        copy.userData.baseOpacity = copy.opacity;
        copy.userData.baseTransparent = copy.transparent;
        copy.userData.baseDepthWrite = copy.depthWrite;
      }
      return copy;
    });
    object.material = Array.isArray(object.material) ? materials : materials[0]!;
    object.userData.baseMaterials = materials.filter(
      (material): material is MeshStandardMaterial => material instanceof MeshStandardMaterial,
    );
  });

  root.updateMatrixWorld(true);
  const rotors = preparePropellers(root);
  const bounds = new Box3().setFromObject(root);
  const center = bounds.getCenter(new Vector3());
  const dimensions = bounds.getSize(new Vector3());
  const scale = size / Math.max(dimensions.x, dimensions.z);
  const explodableParts = modelScene.children.map((part) => {
    const direction = explosionDirection(part);
    return { object: part, origin: part.position.clone(), direction };
  });
  root.scale.setScalar(scale);
  root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  root.updateMatrixWorld(true);
  return { root, rotors, explodableParts };
}

function refineEngineeringFinish(material: MeshStandardMaterial) {
  const name = material.name.toLowerCase();
  const finishes: Record<string, { color: string; metalness: number; roughness: number }> = {
    "carbon frame": { color: "#1769AA", metalness: 0.28, roughness: 0.42 },
    "carbon fiber frame": { color: "#1769AA", metalness: 0.28, roughness: 0.42 },
    "carbon fibre plate, black": { color: "#0F5F9E", metalness: 0.3, roughness: 0.38 },
    "propeller, orange polycarbonate": { color: "#151A20", metalness: 0.08, roughness: 0.46 },
    "motor bell, purple anodised aluminium": { color: "#26333D", metalness: 0.86, roughness: 0.27 },
    "aluminium standoffs and brackets, red anodised": { color: "#1769AA", metalness: 0.78, roughness: 0.29 },
    "soft-mount grommets, purple silicone": { color: "#30353C", metalness: 0.02, roughness: 0.74 },
    "tpu printed mount, orange": { color: "#292F36", metalness: 0.02, roughness: 0.68 },
    "antenna housing, translucent red": { color: "#1B2732", metalness: 0.12, roughness: 0.3 },
    "motor base, black anodised aluminium": { color: "#202A33", metalness: 0.84, roughness: 0.3 },
  };
  const finish = finishes[name];
  if (!finish) return;
  material.map = null;
  material.color.set(finish.color);
  material.metalness = finish.metalness;
  material.roughness = finish.roughness;
}

function explosionDirection(part: Object3D) {
  const name = part.name.toLowerCase();
  if (name.includes("battery")) return new Vector3(0, 1, 0);
  if (name.includes("camera")) return new Vector3(1, 0.2, 0.4).normalize();
  if (name.includes("carbon frame")) return new Vector3(0, -0.5, 0);
  if (name.includes("landing")) return new Vector3(0, -1, 0);
  if (name.includes("motor") || name.includes("propeller")) {
    return new Vector3(part.position.x || 0.1, 0.5, part.position.z || 0.1).normalize();
  }
  if (name.includes("gps")) return new Vector3(0, 1, -0.2).normalize();
  if (name.includes("antenna")) return new Vector3(0, 1, 0);
  if (name.includes("stack") || name.includes("standoff")) return new Vector3(0, 1, 0);
  return new Vector3();
}

function createGpsModule() {
  const gps = new Group();
  gps.name = "GPS module";
  gps.position.set(0, 0.062, -0.025);
  const puck = new Mesh(
    new CylinderGeometry(0.022, 0.026, 0.012, 20),
    new MeshStandardMaterial({ color: "#93C5FD", metalness: 0.34, roughness: 0.42 }),
  );
  puck.name = "GPS receiver puck";
  puck.castShadow = true;
  puck.receiveShadow = true;
  gps.add(puck);

  const antenna = new Mesh(
    new CylinderGeometry(0.0025, 0.0025, 0.045, 8),
    new MeshStandardMaterial({ color: "#CBD5E1", metalness: 0.65, roughness: 0.3 }),
  );
  antenna.position.y = 0.027;
  antenna.name = "GPS antenna";
  gps.add(antenna);
  return gps;
}

function preparePropellers(root: Group) {
  const propellers: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh && object.name.toLowerCase().includes("propeller")) propellers.push(object);
  });

  return propellers.flatMap((propeller, index) => {
    const parent = propeller.parent;
    if (!parent) return [];
    propeller.geometry.computeBoundingBox();
    const center = propeller.geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
    const worldCenter = center.applyMatrix4(propeller.matrixWorld);
    const pivot = new Group();
    pivot.name = `Propeller rotor ${index + 1}`;
    pivot.position.copy(parent.worldToLocal(worldCenter));
    const direction = propeller.name.includes("CCW")
      ? -1
      : propeller.name.includes("CW")
        ? 1
        : index % 2 === 0
          ? 1
          : -1;
    pivot.userData.direction = direction;
    parent.add(pivot);
    pivot.attach(propeller);
    return [pivot];
  });
}

function matchesComponent(mesh: Object3D, component: DroneComponent) {
  const name = mesh.name.toLowerCase();
  const patterns: Record<DroneComponent, RegExp> = {
    frame: /frame|landing|standoff|screw|plate/,
    motors: /motor|propeller/,
    controller: /stack|esc|flight controller|capacitor|battery lead/,
    battery: /battery/,
    comms: /vtx|receiver|coax|radio/,
    radio: /antenna|vtx|receiver/,
    gps: /gps/,
  };
  return patterns[component].test(name);
}

function componentForObject(object: Object3D): DroneComponent | null {
  const name = object.name.toLowerCase();
  if (name.includes("gps")) return "gps";
  if (/motor|propeller/.test(name)) return "motors";
  if (/frame|landing|standoff|screw|plate/.test(name)) return "frame";
  if (/battery/.test(name)) return "battery";
  if (/antenna|vtx|receiver|coax/.test(name)) return "radio";
  if (/stack|esc|flight controller|capacitor/.test(name)) return "controller";
  if (/wire|lead/.test(name)) return "comms";
  return null;
}
