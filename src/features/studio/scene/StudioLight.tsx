import { useMemo } from "react";
import { Color, Vector2 } from "three";
import type { PoseFrame, Side } from "../model/poseTypes";
import { ankleOffset, floorY, hipDepth, legLength } from "../model/stance";

// Screen-space studio sweep. Keeping the backdrop in WebGL makes the exported
// drawing and the comparison still match the artist's view.
const backgroundVertex = `
varying vec2 sheet;
void main(){
 sheet=position.xy;
 gl_Position=vec4(sheet,1.,1.);
}
`;
const backgroundFragment = `
varying vec2 sheet;
uniform vec3 lightTone;
uniform vec3 shadeTone;
void main(){
 vec2 where=sheet-vec2(-.16,.025);
 float light=exp(-dot(where*vec2(1.27,1.),where*vec2(1.27,1.))*1.43);
 gl_FragColor=vec4(mix(shadeTone,lightTone,light),1.);
 #include <colorspace_fragment>
}
`;

const floorVertex = `
varying vec2 ground;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  ground=p.xz;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`;
const floorFragment = `
varying vec2 ground;
uniform vec3 surface;
uniform vec3 ink;
uniform vec3 contact;
uniform bool grid;
uniform vec2 leftFoot;
uniform vec2 rightFoot;
uniform vec2 weights;
float jointShade(vec2 p){
 vec2 foot=p*vec2(4.4,2.55);
 return exp(-dot(foot,foot)*1.2);
}
float lines(vec2 coord){
 vec2 pixels=fwidth(coord);
 vec2 d=abs(fract(coord-.5)-.5)/max(pixels,vec2(.0001));
 float alpha=1.-min(min(d.x,d.y),1.);
 return alpha*(1.-smoothstep(.18,.75,max(pixels.x,pixels.y)));
}
void main(){
 float r=length(ground);
 float local=exp(-dot(ground,ground)*.83);
 float shadow=weights.x*jointShade(ground-leftFoot)+weights.y*jointShade(ground-rightFoot);
 float marks=grid ? (.21*lines(ground)+.085*lines(ground*2.))*(1.-smoothstep(2.,6.,r)):0.;
 vec3 color=mix(surface,ink,marks);
 color=mix(color,contact,clamp(.2*local+.72*shadow,0.,.81));
 float edge=1.-smoothstep(2.1,6.95,r);
 gl_FragColor=vec4(color,edge*.94);
 #include <colorspace_fragment>
}
`;
function foot(frame: PoseFrame, side: Side) {
  const offset = ankleOffset(frame, side);
  const angle = (frame.joints[`${side}Hip`][1] * Math.PI) / 180;
  const x =
    (side === "left" ? -0.169 : 0.169) +
    offset.x * Math.cos(angle) +
    (offset.z + 0.115) * Math.sin(angle);
  const z = hipDepth(frame) - offset.x * Math.sin(angle) + (offset.z + 0.115) * Math.cos(angle);
  return {
    point: new Vector2(x, z),
    weight: Math.exp(-Math.max(0, legLength + frame.rootHeight + offset.y) * 15),
  };
}

export function StudioLight({
  frame,
  paper,
  grid,
}: {
  frame: PoseFrame;
  paper: boolean;
  grid: boolean;
}) {
  const background = useMemo(
    () => ({
      lightTone: { value: new Color(paper ? "#f6f4ed" : "#47566b") },
      shadeTone: { value: new Color(paper ? "#cbc9c2" : "#19212e") },
    }),
    [paper],
  );
  const ground = useMemo(() => {
    const left = foot(frame, "left"),
      right = foot(frame, "right");
    return {
      grid: { value: grid },
      surface: { value: new Color(paper ? "#dedbd3" : "#384353") },
      ink: { value: new Color(paper ? "#837766" : "#9aabba") },
      contact: { value: new Color(paper ? "#716555" : "#020815") },
      leftFoot: { value: left.point },
      rightFoot: { value: right.point },
      weights: { value: new Vector2(left.weight, right.weight) },
    };
  }, [frame, paper, grid]);
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={backgroundVertex}
          fragmentShader={backgroundFragment}
          uniforms={background}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <hemisphereLight args={["#fff7eb", "#b5b9cb", 1.26]} />
      <directionalLight
        position={[-3.5, 6.5, 4.2]}
        color="#fff2dc"
        intensity={2.54}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.012}
        shadow-radius={3.5}
        shadow-camera-left={-3.1}
        shadow-camera-right={3.1}
        shadow-camera-top={3.35}
        shadow-camera-bottom={-2.8}
      />
      <directionalLight position={[2, 3, -4.5]} color="#ffeedc" intensity={2.5} />
      <directionalLight position={[4, 1, 2]} color="#b5d6ff" intensity={0.58} />
      <mesh position={[0, floorY, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-2}>
        <planeGeometry args={[15, 15]} />
        <shaderMaterial
          transparent
          uniforms={ground}
          vertexShader={floorVertex}
          fragmentShader={floorFragment}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh
        position={[0, floorY + 0.001, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        renderOrder={-1}
      >
        <planeGeometry args={[13, 13]} />
        <shadowMaterial
          transparent
          opacity={paper ? 0.15 : 0.22}
          color={paper ? "#634d3b" : "#0c131b"}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
