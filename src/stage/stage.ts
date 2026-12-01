import { Color, Group, PerspectiveCamera, Scene, Vector2, WebGLRenderer } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { buildDust, buildModels, ZOOMS, type Model } from "./models.ts";

export type View = { level: number; lost: boolean };

const BACKGROUNDS = ["#040b08", "#03100a", "#03110e", "#031115", "#040a1a", "#06071b", "#120708", "#0e0417", "#08030f"].map((hex) => new Color(hex));
const LOG_ZOOM = ZOOMS.reduce<number[]>((sums, zoom) => [...sums, sums[sums.length - 1] + Math.log(zoom)], [0]);
const TREE_MIDDLE = 0.45;
const FIELD_OF_VIEW = 38;
const MODEL_REACH = 1.12;
const FOLLOW = 5.5;
const MAX_PIXEL_RATIO = 1.5;
const BLOOM = { strength: 0.8, radius: 0.65, threshold: 0.38 };
const SCANLINE_PX = 3;

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const frac = (x: number) => x - Math.floor(x);

function logZoomAt(level: number): number {
  const at = Math.min(LOG_ZOOM.length - 1, Math.max(0, level));
  const from = Math.min(LOG_ZOOM.length - 2, Math.floor(at));
  return LOG_ZOOM[from] + (LOG_ZOOM[from + 1] - LOG_ZOOM[from]) * (at - from);
}

function alphaOf(ahead: number, scale: number): number {
  if (ahead < 0) return 1 - smooth(0.3, 1, -ahead);
  return (1 - smooth(0, 1.05, ahead)) * Math.pow(Math.min(1, scale), 0.75);
}

const NOISE = `
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }`;

const FLAT_VERTEX = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;

const PAINT = {
  uniforms: {
    tDiffuse: { value: null },
    uSize: { value: new Vector2(1, 1) },
    uTime: { value: 0 },
    uBrush: { value: 1.5 },
  },
  vertexShader: FLAT_VERTEX,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uSize;
    uniform float uTime;
    uniform float uBrush;
    varying vec2 vUv;
    ${NOISE}

    void main() {
      float frame = floor(uTime * 8.0);
      vec2 pixel = 1.0 / uSize;
      vec2 boil = vec2(noise(vUv * 9.0 + frame * 1.7), noise(vUv * 9.0 + 31.0 + frame * 2.3)) - 0.5;
      vec2 uv = vUv + boil * pixel * 2.6 * uBrush;
      float angle = noise(vUv * 2.6 + uTime * 0.03) * 6.2832 * 1.5;
      vec2 along = vec2(cos(angle), sin(angle));
      vec2 across = vec2(-along.y, along.x);
      vec3 smear = vec3(0.0);
      float total = 0.0;
      for (int i = -5; i <= 5; i++) {
        float w = 1.0 - abs(float(i)) / 6.0;
        smear += texture2D(tDiffuse, uv + along * pixel * float(i) * 1.3 * uBrush).rgb * w;
        total += w;
      }
      smear /= total;
      vec3 sharp = texture2D(tDiffuse, uv).rgb;
      vec3 side = max(texture2D(tDiffuse, uv + across * pixel * uBrush).rgb, texture2D(tDiffuse, uv - across * pixel * uBrush).rgb);
      vec3 stroke = max(max(sharp, side * 0.7), smear * 1.35);
      vec2 p = gl_FragCoord.xy / uBrush;
      float bristle = 0.7 + 0.6 * noise(vec2(dot(p, across) * 0.85, dot(p, along) * 0.04 + frame * 0.31));
      stroke *= bristle;
      float paper = 0.6 * noise(p * 0.45) + 0.4 * noise(p * 0.07 + 17.0);
      stroke *= 0.82 + 0.36 * paper;
      stroke += vec3(0.012, 0.011, 0.009) * paper;
      gl_FragColor = vec4(stroke, 1.0);
    }`,
};

const CRT = {
  uniforms: {
    tDiffuse: { value: null },
    uSize: { value: new Vector2(1, 1) },
    uLine: { value: SCANLINE_PX },
    uTime: { value: 0 },
    uStatic: { value: 0 },
  },
  vertexShader: FLAT_VERTEX,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uSize;
    uniform float uLine;
    uniform float uTime;
    uniform float uStatic;
    varying vec2 vUv;
    ${NOISE}

    void main() {
      vec2 centered = vUv * 2.0 - 1.0;
      float aspect = uSize.x / uSize.y;
      vec2 shaped = centered * vec2(aspect, 1.0);
      vec2 bulge = centered * (1.0 + 0.085 * dot(shaped, shaped) / max(1.0, aspect * aspect));
      vec2 uv = bulge * 0.5 + 0.5;
      float row = floor(uv.y * 90.0);
      uv.x += uStatic * (hash(vec2(row, floor(uTime * 20.0))) - 0.5) * 0.09;
      float split = 0.0013 + uStatic * 0.006 + 0.003 * dot(centered, centered);
      vec3 color = vec3(
        texture2D(tDiffuse, uv + vec2(split, 0.0)).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - vec2(split, 0.0)).b
      );
      float beam = 0.5 + 0.5 * cos(uv.y * uSize.y * 6.28318 / uLine);
      color *= 0.74 + 0.26 * beam;
      float column = mod(gl_FragCoord.x, 3.0);
      vec3 mask = vec3(column < 1.0 ? 1.0 : 0.82, column >= 1.0 && column < 2.0 ? 1.0 : 0.82, column >= 2.0 ? 1.0 : 0.82);
      color *= mask * 1.12;
      float roll = smoothstep(0.0, 0.06, abs(fract(uv.y * 0.6 - uTime * 0.07) - 0.5) - 0.44);
      color *= 1.0 + 0.06 * (1.0 - roll);
      color *= 1.0 + 0.025 * sin(uTime * 7.0);
      color += (hash(uv * uSize + uTime * 61.0) - 0.5) * (0.035 + uStatic * 0.45);
      vec2 box = abs(uv * 2.0 - 1.0) * vec2(aspect, 1.0);
      vec2 corner = box - vec2(aspect, 1.0) + 0.09;
      float edge = length(max(corner, 0.0)) - 0.09;
      float inside = 1.0 - smoothstep(-0.006, 0.0, edge);
      vec2 v = uv * (1.0 - uv);
      color *= pow(clamp(v.x * v.y * 16.0, 0.0, 1.0), 0.3);
      gl_FragColor = vec4(max(color, 0.0) * inside, 1.0);
    }`,
};

function cssColor(name: string): Color {
  return new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
}

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly crt: ShaderPass;
  private readonly paint: ShaderPass;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 400);
  private readonly world = new Group();
  private readonly models: Model[];
  private readonly dust: ReturnType<typeof buildDust>[];
  private readonly canvas: HTMLCanvasElement;
  private readonly background = new Color();
  private readonly still: boolean;
  private view: View = { level: 0, lost: false };
  private level = 0;
  private fuzz = 0;
  private centre = new Vector2(0.5, 0.6);
  private radius = 120;
  private placed = false;
  private frame = 0;
  private last = 0;
  private clock = 0;

  constructor(canvas: HTMLCanvasElement, still: boolean) {
    this.canvas = canvas;
    this.still = still;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    const palette = {
      phosphor: cssColor("--phosphor"),
      green: new Color("#3fe08c"),
      orange: cssColor("--t0"),
      amber: cssColor("--t1"),
      lime: cssColor("--t2"),
      teal: cssColor("--t3"),
      blue: cssColor("--t4"),
      violet: cssColor("--t5"),
    };
    this.models = buildModels(palette);
    for (const model of this.models) this.world.add(model.group);
    this.dust = [buildDust(palette.phosphor), buildDust(palette.phosphor)];
    for (const { points } of this.dust) this.world.add(points);
    this.scene.add(this.world);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const tune = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
    const [strength, reach, threshold] = (tune?.get("bloom") ?? "").split(",").map(Number);
    this.paint = new ShaderPass(PAINT);
    if (tune?.get("paint") !== "0") this.composer.addPass(this.paint);
    this.bloom = new UnrealBloomPass(new Vector2(256, 256), strength || BLOOM.strength, reach || BLOOM.radius, threshold || BLOOM.threshold);
    if (tune?.get("bloom") !== "0") this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.crt = new ShaderPass(CRT);
    this.composer.addPass(this.crt);

    this.resize();
    addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.wake);
    this.wake();
  }

  show(view: View) {
    this.view = view;
    this.level = view.level;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.wake);
    this.composer.dispose();
    this.renderer.dispose();
  }

  private readonly wake = () => {
    cancelAnimationFrame(this.frame);
    if (document.visibilityState !== "visible") return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  };

  private readonly resize = () => {
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.crt.uniforms.uSize.value.set(width * ratio, height * ratio);
    this.crt.uniforms.uLine.value = SCANLINE_PX * ratio;
    this.paint.uniforms.uSize.value.set(width * ratio, height * ratio);
    this.paint.uniforms.uBrush.value = ratio;
    this.camera.aspect = width / height;
    this.placed = false;
  };

  private place(ease: number) {
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    const slot = document.querySelector("[data-scope-slot]")?.getBoundingClientRect();
    const wantX = slot ? (slot.left + slot.width / 2) / width : 0.5;
    const wantY = slot ? (slot.top + slot.height / 2) / height : 0.6;
    const wantRadius = slot ? Math.min(slot.width, slot.height) / 2 : Math.min(width, height) * 0.3;
    const blend = this.placed && !this.still ? ease : 1;
    this.centre.x += (wantX - this.centre.x) * blend;
    this.centre.y += (wantY - this.centre.y) * blend;
    this.radius += (wantRadius - this.radius) * blend;
    this.placed = true;
    const visible = (height / Math.max(1, this.radius)) * MODEL_REACH;
    this.camera.position.z = visible / (2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360));
    this.camera.setViewOffset(width, height, (0.5 - this.centre.x) * width, (0.5 - this.centre.y) * height, width, height);
    this.camera.updateProjectionMatrix();
  }

  private readonly tick = (now: number) => {
    const elapsed = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.still) this.clock += elapsed;
    const ease = 1 - Math.exp(-elapsed * FOLLOW);
    this.fuzz += ((this.view.lost ? 1 : 0) - this.fuzz) * (this.still ? 1 : ease);
    this.place(ease);

    const zoom = logZoomAt(this.level);
    const towardLeaf = smooth(0, 1, this.level);
    this.world.position.set(0, TREE_MIDDLE * Math.exp(zoom) * (1 - towardLeaf), 0);
    this.world.rotation.set(Math.sin(this.clock * 0.1) * 0.08, Math.sin(this.clock * 0.13) * 0.3, 0);
    const from = Math.min(BACKGROUNDS.length - 2, Math.floor(this.level));
    this.background.lerpColors(BACKGROUNDS[from], BACKGROUNDS[from + 1], Math.min(1, this.level - from));
    this.renderer.setClearColor(this.background);

    for (const [i, model] of this.models.entries()) {
      const scale = Math.exp(zoom - LOG_ZOOM[i]);
      const alpha = alphaOf(i - this.level, scale) * (1 - 0.7 * this.fuzz);
      model.group.visible = alpha > 0.004;
      if (!model.group.visible) continue;
      model.group.scale.setScalar(scale);
      for (const { material, size } of model.sizes) material.size = size * scale;
      for (const { material, opacity } of model.fades) material.opacity = opacity * alpha;
      model.update(this.clock);
    }
    for (const [i, { points, material }] of this.dust.entries()) {
      const phase = frac(this.level + i * 0.5);
      points.scale.setScalar(0.3 * Math.pow(12, phase));
      points.rotation.y = this.clock * 0.05 + i;
      material.opacity = 0.55 * Math.sin(phase * Math.PI) * (1 - this.fuzz);
    }
    this.crt.uniforms.uTime.value = this.clock;
    this.paint.uniforms.uTime.value = this.clock;
    this.crt.uniforms.uStatic.value = this.fuzz;
    this.composer.render();
    this.frame = requestAnimationFrame(this.tick);
  };
}
