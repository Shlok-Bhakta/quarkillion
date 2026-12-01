import { Color, Group, PerspectiveCamera, Scene, Vector2, WebGLRenderer } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { buildDust, buildModels, type Model } from "./models.ts";

export type View = { level: number; lost: boolean };

const ZOOM = 12;
const FIELD_OF_VIEW = 38;
const MODEL_REACH = 1.45;
const FOLLOW = 5.5;
const MAX_PIXEL_RATIO = 1.75;
const SCANLINE_PX = 3;

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const frac = (x: number) => x - Math.floor(x);

const CRT = {
  uniforms: {
    tDiffuse: { value: null },
    uSize: { value: new Vector2(1, 1) },
    uLine: { value: SCANLINE_PX },
    uTime: { value: 0 },
    uStatic: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uSize;
    uniform float uLine;
    uniform float uTime;
    uniform float uStatic;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv * 2.0 - 1.0;
      vec2 bulge = centered * (1.0 + 0.045 * dot(centered.yx * centered.yx, vec2(1.0)) * vec2(0.55, 0.3));
      vec2 uv = bulge * 0.5 + 0.5;
      float row = floor(uv.y * 90.0);
      uv.x += uStatic * (hash(vec2(row, floor(uTime * 20.0))) - 0.5) * 0.09;
      float split = 0.0011 + uStatic * 0.006 + 0.0016 * dot(centered, centered);
      vec3 color = vec3(
        texture2D(tDiffuse, uv + vec2(split, 0.0)).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - vec2(split, 0.0)).b
      );
      float beam = 0.5 + 0.5 * cos(uv.y * uSize.y * 6.28318 / uLine);
      color *= 0.8 + 0.2 * beam;
      color *= 1.0 + 0.025 * sin(uTime * 7.0);
      color += (hash(uv * uSize + uTime * 61.0) - 0.5) * (0.035 + uStatic * 0.45);
      vec2 edge = uv * (1.0 - uv.yx);
      color *= pow(clamp(edge.x * edge.y * 18.0, 0.0, 1.0), 0.2);
      float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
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
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 400);
  private readonly world = new Group();
  private readonly models: Model[];
  private readonly dust: ReturnType<typeof buildDust>[];
  private readonly canvas: HTMLCanvasElement;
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
    this.renderer.setClearColor(cssColor("--void"));
    const palette = { tiers: [0, 1, 2, 3, 4, 5].map((i) => cssColor(`--t${i}`)), phosphor: cssColor("--phosphor") };
    this.models = buildModels(palette);
    for (const model of this.models) this.world.add(model.group);
    this.dust = [buildDust(palette.phosphor), buildDust(palette.phosphor)];
    for (const { points } of this.dust) this.world.add(points);
    this.scene.add(this.world);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.75, 0.5, 0.12);
    this.composer.addPass(this.bloom);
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
    if (this.still) this.level = view.level;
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
    this.level += (this.view.level - this.level) * (this.still ? 1 : ease);
    this.fuzz += ((this.view.lost ? 1 : 0) - this.fuzz) * (this.still ? 1 : ease);
    this.place(ease);

    for (const [i, model] of this.models.entries()) {
      const ahead = i - this.level;
      const alpha = (ahead >= 0 ? 1 - smooth(0.2, 1, ahead) : 1 - smooth(0, 0.5, -ahead)) * (1 - 0.7 * this.fuzz);
      model.group.visible = alpha > 0.004;
      if (!model.group.visible) continue;
      model.group.scale.setScalar(Math.pow(ZOOM, -ahead));
      for (const { material, opacity } of model.fades) material.opacity = opacity * alpha;
      model.update(this.clock);
    }
    for (const [i, { points, material }] of this.dust.entries()) {
      const phase = frac(this.level + i * 0.5);
      points.scale.setScalar(0.3 * Math.pow(ZOOM, phase));
      points.rotation.y = this.clock * 0.05 + i;
      material.opacity = 0.55 * Math.sin(phase * Math.PI) * (1 - this.fuzz);
    }
    this.crt.uniforms.uTime.value = this.clock;
    this.crt.uniforms.uStatic.value = this.fuzz;
    this.composer.render();
    this.frame = requestAnimationFrame(this.tick);
  };
}
