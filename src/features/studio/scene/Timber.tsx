import type { MeshStandardMaterial } from "three";

// A lathed blank cut slightly off the growth axis. Object coordinates keep the
// grain attached to each part as it turns. Filter small bands at thumbnail size.
type MaterialShader = Parameters<MeshStandardMaterial["onBeforeCompile"]>[0];
function addTimber(shader: MaterialShader) {
  shader.vertexShader =
    "varying vec3 woodPoint;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
    #include <begin_vertex>
    woodPoint=position;
  `,
    );
  shader.fragmentShader =
    "varying vec3 woodPoint;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
    #include <color_fragment>
    vec3 p = woodPoint;
    float lean = p.y * .052 + sin(p.y * 4.3 + .4) * .011;
    vec2 rings = p.xz - vec2(.034 + lean, -.19 + sin(p.y * 6. + p.x * 9.) * .008);
    float radial = length(rings) + .004 * sin(53. * p.x + p.y * 6.) + .0025 * sin(p.x * 83. + p.y * 11.);
    float phase = 194. * radial + sin(67. * radial) * 1.1;
    float relief = 1. - smoothstep(1.4, 3.7, fwidth(phase));
    float band = .5 + .5 * cos(phase);
    float growth = relief * (.05 * sin(phase) - .13 * pow(band, 5.));
    float year = .046 * sin(58. * radial + p.y * .7);
    float fibrePhase = (p.x - lean) * 715. + 36. * p.z + sin(p.y * 7. + p.x * 33.);
    float fibre = .042 * sin(fibrePhase) * (1. - smoothstep(.8, 3.8, fwidth(fibrePhase)));
    diffuseColor.rgb *= 1. + (growth + year + fibre) * vec3(.79, 1.04, 1.43);
  `,
    );
}

export function Timber({
  color = "#deaf79",
  roughness = 0.55,
}: {
  color?: string;
  roughness?: number;
}) {
  return <meshStandardMaterial color={color} roughness={roughness} onBeforeCompile={addTimber} />;
}

// A dark bearing and a flush brass cap. The pivot stays at the actual IK joint.
export function Bearing({
  radius,
  side,
  axis = "x",
}: {
  radius: number;
  side: "left" | "right";
  axis?: "x" | "z";
}) {
  const sign = side === "left" ? -1 : 1;
  return (
    <group scale={radius}>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[1, 36, 26]} />
        <meshStandardMaterial color="#955d38" roughness={0.48} />
      </mesh>
      <group rotation={axis === "x" ? [0, 0, (-sign * Math.PI) / 2] : [Math.PI / 2, 0, 0]}>
        <mesh position={[0, 0.916, 0]}>
          <cylinderGeometry args={[0.38, 0.45, 0.064, 32]} />
          <meshStandardMaterial color="#4b3425" roughness={0.56} />
        </mesh>
        <mesh position={[0, 0.967, 0]}>
          <cylinderGeometry args={[0.295, 0.32, 0.068, 32]} />
          <meshStandardMaterial color="#d0a569" metalness={0.36} roughness={0.42} />
        </mesh>
        <mesh position={[0, 1.002, 0]}>
          <cylinderGeometry args={[0.095, 0.1, 0.01, 6]} />
          <meshStandardMaterial color="#533b26" roughness={0.71} />
        </mesh>
      </group>
    </group>
  );
}
