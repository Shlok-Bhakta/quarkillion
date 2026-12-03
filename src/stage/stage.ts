import {
  Color,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
} from "three";
import { buildDust, buildModels, ZOOMS, type Model } from "./models.ts";

export type View = { level: number; lost: boolean };

const BACKGROUNDS = ["#040b08", "#03100a", "#03110e", "#031115", "#040a1a", "#06071b", "#120708", "#0e0417", "#08030f"].map((hex) => new Color(hex));
const LOG_ZOOM = ZOOMS.reduce<number[]>((sums, zoom) => [...sums, sums[sums.length - 1] + Math.log(zoom)], [0]);
const TREE_MIDDLE = 0.45;
const FIELD_OF_VIEW = 38;
const MODEL_REACH = 1.12;
const FOLLOW = 5.5;
const QUALITY = [0.8, 0.66, 0.55, 0.45];
const FRAME_MS = 1000 / 30;
const FRAME_SLACK_MS = 4;
const JUDGE_EVERY_MS = 2000;
const JUDGE_AFTER_MS = 1500;
const SLOW_FPS = 24;
const BLOOM_SHRINK = 4;
const BLOOM = { strength: 1.1, threshold: 0.32, spread: [1.2, 2.6] };
const NOISE_SIZE = 128;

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

function noiseTexture(): DataTexture {
  const bytes = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  let seed = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    seed = (seed ^ (seed << 13)) >>> 0;
    seed = (seed ^ (seed >>> 17)) >>> 0;
    seed = (seed ^ (seed << 5)) >>> 0;
    bytes[i] = seed & 255;
  }
  const texture = new DataTexture(bytes, NOISE_SIZE, NOISE_SIZE);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const target = (width: number, height: number) => new WebGLRenderTarget(width, height, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });

const QUAD_VERTEX = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`;

const quadMaterial = (uniforms: Record<string, { value: unknown }>, fragmentShader: string) =>
  new ShaderMaterial({ uniforms, vertexShader: QUAD_VERTEX, fragmentShader, depthTest: false, depthWrite: false });

const BRIGHT = `
    uniform sampler2D tInput;
    uniform vec2 uTexel;
    uniform float uThreshold;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tInput, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
      c += texture2D(tInput, vUv + uTexel * vec2(1.0, -1.0)).rgb;
      c += texture2D(tInput, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
      c += texture2D(tInput, vUv + uTexel * vec2(1.0, 1.0)).rgb;
      c *= 0.25;
      float peak = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.12, peak), 1.0);
    }`;

const BLUR = `
    uniform sampler2D tInput;
    uniform vec2 uStep;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tInput, vUv).rgb * 0.227027;
      c += texture2D(tInput, vUv + uStep * 1.384615).rgb * 0.316216;
      c += texture2D(tInput, vUv - uStep * 1.384615).rgb * 0.316216;
      c += texture2D(tInput, vUv + uStep * 3.230769).rgb * 0.070270;
      c += texture2D(tInput, vUv - uStep * 3.230769).rgb * 0.070270;
      gl_FragColor = vec4(c, 1.0);
    }`;

const SCREEN = `
    uniform sampler2D tScene;
    uniform sampler2D tBloom;
    uniform sampler2D tNoise;
    uniform vec2 uSize;
    uniform float uCss;
    uniform float uTime;
    uniform float uStatic;
    uniform float uBloom;
    uniform vec3 uBackground;
    varying vec2 vUv;

    float noise(vec2 p) { return texture2D(tNoise, p / ${NOISE_SIZE}.0).r; }
    vec4 noise4(vec2 p) { return texture2D(tNoise, p / ${NOISE_SIZE}.0); }
    float grain(vec2 p) { return texture2D(tNoise, (floor(p) + 0.5) / ${NOISE_SIZE}.0).a; }
    vec3 encode(vec3 c) {
      c = clamp(c, 0.0, 1.0);
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }

    void main() {
      vec2 centered = vUv * 2.0 - 1.0;
      float aspect = uSize.x / uSize.y;
      vec2 shaped = centered * vec2(aspect, 1.0);
      vec2 uv = centered * (1.0 + 0.085 * dot(shaped, shaped) / max(1.0, aspect * aspect)) * 0.5 + 0.5;
      float row = floor(uv.y * 90.0);
      uv.x += uStatic * (grain(vec2(row, floor(uTime * 20.0))) - 0.5) * 0.09;

      float frame = floor(uTime * 8.0);
      vec2 css = uCss / uSize;
      vec2 boil = noise4(uv * 9.0 + frame * vec2(1.7, 2.3)).rg - 0.5;
      vec2 at = uv + boil * css * 2.6;
      float angle = noise4(uv * 2.6 + uTime * 0.03).b * 9.4248;
      vec2 along = vec2(cos(angle), sin(angle));
      vec2 across = vec2(-along.y, along.x);
      float split = 0.0013 + uStatic * 0.006 + 0.003 * dot(centered, centered);
      vec3 sharp = vec3(texture2D(tScene, at + vec2(split, 0.0)).r, texture2D(tScene, at).g, texture2D(tScene, at - vec2(split, 0.0)).b);
      vec3 smear = sharp;
      smear += texture2D(tScene, at + along * css * 2.6).rgb * 0.8;
      smear += texture2D(tScene, at - along * css * 2.6).rgb * 0.8;
      smear += texture2D(tScene, at + along * css * 5.2).rgb * 0.45;
      smear += texture2D(tScene, at - along * css * 5.2).rgb * 0.45;
      smear /= 3.5;
      vec3 stroke = max(sharp, smear * 1.35);
      vec2 p = gl_FragCoord.xy / uCss;
      float bristle = 0.7 + 0.6 * noise(vec2(dot(p, across) * 0.85, dot(p, along) * 0.04 + frame * 0.31));
      float paper = 0.6 * noise(p * 0.45) + 0.4 * noise(p * 0.07 + 17.0);
      stroke *= bristle * (0.82 + 0.36 * paper);
      stroke += texture2D(tBloom, uv).rgb * uBloom;
      stroke += uBackground + vec3(0.012, 0.011, 0.009) * paper;
      vec3 color = encode(stroke);

      float roll = smoothstep(0.0, 0.06, abs(fract(uv.y * 0.6 - uTime * 0.07) - 0.5) - 0.44);
      color *= (1.0 + 0.06 * (1.0 - roll)) * (1.0 + 0.025 * sin(uTime * 7.0));
      color += (grain(gl_FragCoord.xy + floor(uTime * 24.0) * vec2(37.0, 17.0)) - 0.5) * (0.035 + uStatic * 0.45);
      vec2 box = abs(uv * 2.0 - 1.0) * vec2(aspect, 1.0);
      vec2 corner = box - vec2(aspect, 1.0) + 0.09;
      float inside = 1.0 - smoothstep(-0.006, 0.0, length(max(corner, 0.0)) - 0.09);
      vec2 v = uv * (1.0 - uv);
      color *= pow(clamp(v.x * v.y * 16.0, 0.0, 1.0), 0.3);
      gl_FragColor = vec4(max(color, 0.0) * inside, 1.0);
    }`;

function cssColor(name: string): Color {
  return new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
}

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 400);
  private readonly world = new Group();
  private readonly models: Model[];
  private readonly dust: ReturnType<typeof buildDust>[];
  private readonly canvas: HTMLCanvasElement;
  private readonly background = new Color();
  private readonly still: boolean;
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly quadScene = new Scene();
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly noise = noiseTexture();
  private readonly bright = quadMaterial({ tInput: { value: null }, uTexel: { value: new Vector2() }, uThreshold: { value: BLOOM.threshold } }, BRIGHT);
  private readonly blur = quadMaterial({ tInput: { value: null }, uStep: { value: new Vector2() } }, BLUR);
  private readonly screen = quadMaterial(
    {
      tScene: { value: null },
      tBloom: { value: null },
      tNoise: { value: this.noise },
      uSize: { value: new Vector2(1, 1) },
      uCss: { value: 1 },
      uTime: { value: 0 },
      uStatic: { value: 0 },
      uBloom: { value: BLOOM.strength },
      uBackground: { value: new Vector3() },
    },
    SCREEN,
  );
  private readonly watcher: ResizeObserver;
  private sceneTarget = target(1, 1);
  private bloomTargets = [target(1, 1), target(1, 1)];
  private quality = 0;
  private view: View = { level: 0, lost: false };
  private level = 0;
  private fuzz = 0;
  private centre = new Vector2(0.5, 0.6);
  private radius = 120;
  private placed = false;
  private frame = 0;
  private last = 0;
  private clock = 0;
  private renders = 0;
  private judgedAt = 0;
  private resizePending = false;

  constructor(canvas: HTMLCanvasElement, still: boolean) {
    this.canvas = canvas;
    this.still = still;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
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
    this.quadScene.add(this.quad);
    this.quad.frustumCulled = false;
    if (import.meta.env.DEV) {
      const tune = new URLSearchParams(location.search);
      const quality = Number(tune.get("quality"));
      if (quality) QUALITY.splice(0, QUALITY.length, quality);
      Object.assign(window, { quarkStage: this });
    }

    this.resize();
    this.watcher = new ResizeObserver(this.queueResize);
    this.watcher.observe(canvas);
    document.addEventListener("visibilitychange", this.wake);
    this.wake();
  }

  show(view: View) {
    this.view = view;
    this.level = view.level;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.watcher.disconnect();
    document.removeEventListener("visibilitychange", this.wake);
    for (const each of [this.sceneTarget, ...this.bloomTargets]) each.dispose();
    for (const material of [this.bright, this.blur, this.screen]) material.dispose();
    this.noise.dispose();
    this.renderer.dispose();
  }

  private readonly wake = () => {
    cancelAnimationFrame(this.frame);
    if (document.visibilityState !== "visible") return;
    this.last = performance.now();
    this.judgedAt = this.last + JUDGE_AFTER_MS;
    this.renders = 0;
    this.frame = requestAnimationFrame(this.tick);
  };

  private readonly queueResize = () => {
    if (this.resizePending) return;
    this.resizePending = true;
    requestAnimationFrame(() => {
      this.resizePending = false;
      this.resize();
    });
  };

  private resize() {
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    const scale = Math.min(devicePixelRatio || 1, 1) * QUALITY[this.quality];
    const inner = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))] as const;
    this.renderer.setSize(inner[0], inner[1], false);
    this.sceneTarget.setSize(inner[0], inner[1]);
    const small = [Math.max(1, Math.ceil(inner[0] / BLOOM_SHRINK)), Math.max(1, Math.ceil(inner[1] / BLOOM_SHRINK))] as const;
    for (const each of this.bloomTargets) each.setSize(small[0], small[1]);
    this.bright.uniforms.uTexel.value.set(1 / inner[0], 1 / inner[1]);
    this.screen.uniforms.uSize.value.set(inner[0], inner[1]);
    this.screen.uniforms.uCss.value = inner[0] / width;
    this.camera.aspect = width / height;
    this.placed = false;
  }

  private judge(now: number) {
    if (now < this.judgedAt) this.renders = 0;
    if (now - this.judgedAt < JUDGE_EVERY_MS) return;
    const fps = (this.renders * 1000) / (now - this.judgedAt);
    this.judgedAt = now;
    this.renders = 0;
    if (fps >= SLOW_FPS || this.quality >= QUALITY.length - 1) return;
    this.quality++;
    this.resize();
  }

  private pass(material: ShaderMaterial, input: Texture | null, into: WebGLRenderTarget | null) {
    if (input) material.uniforms.tInput.value = input;
    this.quad.material = material;
    this.renderer.setRenderTarget(into);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private draw() {
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.scene, this.camera);
    const [a, b] = this.bloomTargets;
    this.pass(this.bright, this.sceneTarget.texture, a);
    for (const spread of BLOOM.spread) {
      this.blur.uniforms.uStep.value.set(spread / a.width, 0);
      this.pass(this.blur, a.texture, b);
      this.blur.uniforms.uStep.value.set(0, spread / a.height);
      this.pass(this.blur, b.texture, a);
    }
    this.screen.uniforms.tScene.value = this.sceneTarget.texture;
    this.screen.uniforms.tBloom.value = a.texture;
    this.pass(this.screen, null, null);
  }

  private place(ease: number) {
    const width = this.canvas.clientWidth || innerWidth;
    const height = this.canvas.clientHeight || innerHeight;
    const slot = document.querySelector("[data-scope-slot]")?.getBoundingClientRect();
    const origin = this.canvas.getBoundingClientRect();
    const wantX = slot ? (slot.left - origin.left + slot.width / 2) / width : 0.5;
    const wantY = slot ? (slot.top - origin.top + slot.height / 2) / height : 0.6;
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
    this.frame = requestAnimationFrame(this.tick);
    if (now - this.last < FRAME_MS - FRAME_SLACK_MS) return;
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
    this.screen.uniforms.uBackground.value.set(this.background.r, this.background.g, this.background.b);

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
    this.screen.uniforms.uTime.value = this.clock;
    this.screen.uniforms.uStatic.value = this.fuzz;
    this.draw();
    this.renders++;
    this.judge(now);
  };
}
