import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useImperativeHandle, useMemo } from "react";
import type { Ref } from "react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

type Props = {
  ref?: Ref<OrbitControls>;
  dampingFactor?: number;
  minDistance?: number;
  maxDistance?: number;
  maxPolarAngle?: number;
  target?: [number, number, number];
};

export default function SceneOrbitControls({
  ref,
  dampingFactor = 0.08,
  minDistance = 5,
  maxDistance = 14,
  maxPolarAngle = Math.PI,
  target,
}: Props) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl]);
  useImperativeHandle(ref, () => controls, [controls]);
  useEffect(() => {
    controls.enableDamping = true;
    controls.dampingFactor = dampingFactor;
    controls.minDistance = minDistance;
    controls.maxDistance = maxDistance;
    controls.maxPolarAngle = maxPolarAngle;
    if (target) {
      controls.target.set(...target);
      camera.lookAt(controls.target);
      controls.update();
    }
    return () => controls.dispose();
  }, [camera, controls, dampingFactor, maxDistance, maxPolarAngle, minDistance, target]);
  useFrame(() => controls.update());
  return null;
}
