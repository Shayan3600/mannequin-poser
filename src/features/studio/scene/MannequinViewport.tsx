import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";

function Limb({
  position,
  rotation = [0, 0, 0],
  length,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  length: number;
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow>
      <cylinderGeometry args={[0.1, 0.13, length, 20]} />
      <meshStandardMaterial color="#d9a184" roughness={0.72} />
    </mesh>
  );
}

function PrototypeMannequin() {
  return (
    <group position={[0, -0.1, 0]}>
      <mesh position={[0, 2.15, 0]} castShadow>
        <sphereGeometry args={[0.31, 32, 32]} />
        <meshStandardMaterial color="#e3ad91" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.38, 0]} castShadow>
        <capsuleGeometry args={[0.33, 0.7, 8, 20]} />
        <meshStandardMaterial color="#c9765c" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.82, 0]} castShadow>
        <sphereGeometry args={[0.27, 24, 24]} />
        <meshStandardMaterial color="#b96754" roughness={0.75} />
      </mesh>
      <Limb position={[-0.48, 1.45, 0]} rotation={[0, 0, -0.55]} length={0.78} />
      <Limb position={[0.48, 1.45, 0]} rotation={[0, 0, 0.55]} length={0.78} />
      <Limb position={[-0.22, 0.15, 0]} rotation={[0, 0, 0.12]} length={1.15} />
      <Limb position={[0.22, 0.15, 0]} rotation={[0, 0, -0.12]} length={1.15} />
      <mesh position={[0, -0.48, 0]} receiveShadow>
        <boxGeometry args={[1.35, 0.04, 0.65]} />
        <meshStandardMaterial color="#504b49" roughness={1} />
      </mesh>
    </group>
  );
}

export function MannequinViewport() {
  return (
    <div
      className="viewport"
      role="img"
      aria-label="Interactive 3D mannequin preview. Drag to orbit and scroll to zoom."
    >
      <Canvas camera={{ position: [4, 2.8, 5.5], fov: 38 }} shadows="basic" dpr={[1, 1.5]}>
        <color attach="background" args={["#242120"]} />
        <ambientLight intensity={1.4} />
        <directionalLight position={[3, 5, 4]} intensity={3.2} castShadow />
        <PrototypeMannequin />
        <gridHelper args={[10, 10, "#5c5551", "#373231"]} position={[0, -0.58, 0]} />
        <OrbitControls makeDefault target={[0, 0.85, 0]} enableDamping />
      </Canvas>
      <div className="viewport-hint" aria-hidden="true">
        Drag to orbit · Scroll to zoom
      </div>
    </div>
  );
}
