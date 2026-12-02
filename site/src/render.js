import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// Цветокор в духе учебника: тени уходят в сине-оливковый, света — в кремовый
const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVig: { value: 0.34 },
    uGrain: { value: 0.022 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.80, 0.90, 0.98);
      vec3 highTint = vec3(1.045, 1.0, 0.89);
      col = mix(col, col * shadowTint + vec3(0.004, 0.010, 0.016), (1.0 - smoothstep(0.0, 0.5, l)) * 0.55);
      col = mix(col, col * highTint, smoothstep(0.3, 1.0, l) * 0.6);
      col = mix(vec3(l), col, 0.93);
      vec2 p = vUv - 0.5;
      float v = smoothstep(0.95, 0.25, length(p * vec2(1.0, 1.1)));
      col *= mix(1.0 - uVig, 1.0, v);
      col += (hash(vUv * 1024.0 + uTime) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.8
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 3000)

  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.4

  const size = new THREE.Vector2()
  renderer.getSize(size)
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.2, 0.55, 1.0)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const grade = new ShaderPass(GRADE)
  composer.addPass(grade)

  const api = {
    renderer, scene, camera, composer, bloom, grade,
    view: { shiftX: 0, shiftY: 0 },
    budget: 3.0e6,
    dpr() {
      const w = window.innerWidth, h = window.innerHeight
      return Math.max(0.6, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(api.budget / (w * h))))
    },
    setBudget(b) {
      api.budget = b
      api.resize()
    },
    resize() {
      const w = window.innerWidth, h = window.innerHeight
      const dpr = api.dpr()
      renderer.setPixelRatio(dpr)
      renderer.setSize(w, h, false)
      composer.setPixelRatio(dpr)
      composer.setSize(w, h)
      camera.aspect = w / h
      api.applyView()
    },
    applyView() {
      const w = window.innerWidth, h = window.innerHeight
      const { shiftX, shiftY } = api.view
      if (shiftX || shiftY) camera.setViewOffset(w, h, -w * shiftX, h * shiftY, w, h)
      else camera.clearViewOffset()
      camera.updateProjectionMatrix()
    },
    render(t) {
      grade.uniforms.uTime.value = t % 100
      composer.render()
    },
  }
  window.addEventListener('resize', api.resize)
  api.resize()
  return api
}
