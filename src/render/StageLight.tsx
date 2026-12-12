import { useMemo } from 'react'
import { AdditiveBlending, Color } from 'three'
import type { VisualTheme } from '../domain/visual'

// One camera-facing quad per note. The matrix scale still encodes the musical lifecycle.
const vertex = `
  varying vec2 local;
  varying vec3 tint;
  uniform vec3 lightColor;
  void main() {
    local = position.xy;
    #ifdef USE_INSTANCING
      vec4 center = modelViewMatrix * instanceMatrix[3];
      float radius = length(instanceMatrix[0].xyz) * length(modelViewMatrix[0].xyz);
      #ifdef USE_INSTANCING_COLOR
        tint = instanceColor;
      #else
        tint = lightColor;
      #endif
    #else
      vec4 center = modelViewMatrix[3];
      float radius = length(modelViewMatrix[0].xyz);
      tint = lightColor;
    #endif
    center.xy += local * radius;
    gl_Position = projectionMatrix * center;
  }
`

const fragment = `
  varying vec2 local;
  varying vec3 tint;
  uniform float halo;
  uniform float core;
  void main() {
    float r = length(local);
    float body = (1.0 - smoothstep(.74, 1.04, r)) * core;
    float flare = exp(-r * r * .22) * halo;
    vec3 light = mix(tint, vec3(max(tint.r, max(tint.g, tint.b))), .65 * exp(-3.0 * r * r));
    gl_FragColor = vec4(light, body + flare);
    #include <colorspace_fragment>
  }
`

export function StageLight({ color, halo = 0.22 }: { color?: string; halo?: number }) {
  const uniforms = useMemo(() => ({
    lightColor: { value: new Color(color ?? '#ffffff') },
    core: { value: color ? 0 : 1 }, halo: { value: halo },
  }), [color, halo])
  return <>
    <planeGeometry args={[10, 10]} />
    <shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment}
      transparent blending={AdditiveBlending} depthWrite={false} />
  </>
}

export function PerformerLight({ theme }: { theme: VisualTheme }) {
  const { performerStyle: style } = theme
  return <>
    <mesh scale={style.radius} renderOrder={10}>
      {style.shape === 'octahedron' ? <octahedronGeometry /> : <sphereGeometry args={[1, 16, 12]} />}
      <meshBasicMaterial color={theme.palette.performer} depthTest={false} depthWrite={false} />
    </mesh>
    <mesh scale={style.radius * style.haloScale}>
      <StageLight color={theme.palette.chord} halo={style.haloOpacity} />
    </mesh>
  </>
}
