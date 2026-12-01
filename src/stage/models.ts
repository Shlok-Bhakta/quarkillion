import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
  WireframeGeometry,
  type BufferAttribute,
  type Material,
  type Object3D,
} from "three";

export type Palette = {
  phosphor: Color;
  green: Color;
  lime: Color;
  teal: Color;
  blue: Color;
  violet: Color;
  orange: Color;
  amber: Color;
};

export type Model = {
  group: Group;
  fades: { material: Material; opacity: number }[];
  sizes: { material: PointsMaterial; size: number }[];
  update: (seconds: number) => void;
};

export const NUCLEON_RADIUS = 0.27;
export const ZOOMS = [15, 12, 6, 12, 12, 12, 1 / NUCLEON_RADIUS, 12];

type Paint = { color: Color; opacity: number };

const LEAF_TURN = new Euler(-0.5, 0.15, 0.25);
const DNA_TILT = 0.5;
const STREAM = 0.12;
const CELL_HEX = 1;
const CHLOROPLASTS = Array.from({ length: 7 }, (_, i) => ({ angle: (i / 7) * Math.PI * 2 + 0.35 * Math.sin(i * 2.1), reach: 0.62 + 0.12 * Math.sin(i * 1.7) }));

function builder() {
  const group = new Group();
  const fades: Model["fades"] = [];
  const sizes: Model["sizes"] = [];
  const keep = <T extends Material>(material: T, opacity: number): T => {
    fades.push({ material, opacity });
    return material;
  };
  const glow = { transparent: true, blending: AdditiveBlending, depthWrite: false } as const;
  const line = ({ color, opacity }: Paint, vertexColors = false) => keep(new LineBasicMaterial({ color: vertexColors ? new Color(1, 1, 1) : color, opacity, vertexColors, ...glow }), opacity);
  const fill = ({ color, opacity }: Paint) => keep(new MeshBasicMaterial({ color, opacity, side: DoubleSide, ...glow }), opacity);
  const dots = ({ color, opacity }: Paint, size: number, vertexColors = false) => {
    const material = keep(new PointsMaterial({ color: vertexColors ? new Color(1, 1, 1) : color, opacity, size, sizeAttenuation: true, vertexColors, ...glow }), opacity);
    sizes.push({ material, size });
    return material;
  };
  const add = <T extends Object3D>(object: T, parent: Object3D = group): T => {
    parent.add(object);
    return object;
  };
  const path = (points: Vector3[]) => new BufferGeometry().setFromPoints(points);
  const tinted = (points: Vector3[], colors: number[]) => path(points).setAttribute("color", new Float32BufferAttribute(colors, 3));
  const cloud = (count: number, place: (i: number) => [number, number, number]) => {
    const positions: number[] = [];
    for (let i = 0; i < count; i++) positions.push(...place(i));
    return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(positions, 3));
  };
  const wireBall = (radius: number, detail: number, paint: Paint) => new LineSegments(new WireframeGeometry(new IcosahedronGeometry(radius, detail)), line(paint));
  const ball = (radius: number, paint: Paint) => new Mesh(new SphereGeometry(radius, 20, 14), fill(paint));
  return { group, fades, sizes, line, fill, dots, add, path, tinted, cloud, wireBall, ball };
}

function scatter(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function inBall(i: number, radius: number): [number, number, number] {
  const u = scatter(i, 1) * 2 - 1;
  const angle = scatter(i, 2) * Math.PI * 2;
  const r = radius * Math.cbrt(scatter(i, 3));
  const flat = Math.sqrt(1 - u * u);
  return [r * flat * Math.cos(angle), r * flat * Math.sin(angle), r * u];
}

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const leafCurl = (x: number, y: number) => 0.38 * x * x + 0.07 * Math.sin(y * 2.4);
const leafHalfWidth = (y: number) => 0.66 * Math.pow(Math.max(0, 1 - y * y), 0.7) * (1 - 0.18 * y);

function bladeShape(): Shape {
  const blade = new Shape();
  blade.moveTo(0, -1);
  blade.bezierCurveTo(0.86, -0.62, 0.8, 0.42, 0, 1.08);
  blade.bezierCurveTo(-0.8, 0.42, -0.86, -0.62, 0, -1);
  return blade;
}

const bladeOutline = (count: number) => bladeShape().getPoints(count).map((p) => new Vector3(p.x, p.y, leafCurl(p.x, p.y)));

function hexagon(cx: number, cy: number, radius: number, z = 0): Vector3[] {
  return Array.from({ length: 6 }, (_, k) => {
    const angle = Math.PI / 6 + (k * Math.PI) / 3;
    return new Vector3(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, z);
  });
}

function loopSegments(points: Vector3[], into: Vector3[]) {
  for (let k = 0; k < points.length; k++) into.push(points[k], points[(k + 1) % points.length]);
}

function nucleonSpots(): Vector3[] {
  const seeds = new IcosahedronGeometry(0.52, 0).getAttribute("position");
  const spots: Vector3[] = [new Vector3(0, 0, 0)];
  for (let i = 0; i < seeds.count; i++) {
    const spot = new Vector3(seeds.getX(i), seeds.getY(i), seeds.getZ(i));
    if (!spots.some((seen) => seen.distanceTo(spot) < 0.01)) spots.push(spot);
  }
  return spots;
}

const coreSpin = (core: Object3D, t: number) => core.rotation.set(t * 0.17, t * 0.31, 0);

function tree(c: Palette): Model {
  const b = builder();
  const wood: Vector3[] = [];
  const tips: { at: Vector3; angle: number }[] = [];
  const grow = (from: Vector3, angle: number, length: number, depth: number, seed: number) => {
    const to = new Vector3(from.x + Math.sin(angle) * length, from.y + Math.cos(angle) * length, from.z + (scatter(seed, 31) - 0.5) * length * 0.9);
    const strands = depth >= 7 ? 5 : depth >= 5 ? 3 : 1;
    const width = length * 0.05;
    for (let s = 0; s < strands; s++) {
      const offset = strands === 1 ? 0 : (s / (strands - 1) - 0.5) * width * 2;
      const nx = Math.cos(angle) * offset;
      const ny = -Math.sin(angle) * offset;
      wood.push(new Vector3(from.x + nx * 1.25, from.y + ny * 1.25, from.z), new Vector3(to.x + nx, to.y + ny, to.z));
    }
    if (depth === 0) {
      tips.push({ at: to, angle });
      return;
    }
    const spread = 0.34 + scatter(seed, 32) * 0.3;
    const shrink = 0.7 + scatter(seed, 34) * 0.1;
    grow(to, angle - spread + (scatter(seed, 33) - 0.5) * 0.25, length * shrink, depth - 1, seed * 3 + 1);
    grow(to, angle + spread + (scatter(seed, 35) - 0.5) * 0.25, length * shrink, depth - 1, seed * 3 + 2);
    if (depth >= 3 && depth <= 6 && scatter(seed, 36) > 0.45) grow(to, angle + (scatter(seed, 37) - 0.5) * 0.4, length * 0.62, depth - 2, seed * 3 + 3);
  };
  grow(new Vector3(0, -1.75, 0), 0, 0.6, 8, 1);
  b.add(new LineSegments(b.path(wood), b.line({ color: c.amber, opacity: 0.42 })));

  const glyph = bladeOutline(8);
  const leaves: Vector3[] = [];
  const leafColors: number[] = [];
  const centres: Vector3[] = [];
  for (const [i, { at, angle }] of tips.entries()) {
    for (let k = 0; k < 2; k++) {
      const turn = angle + (scatter(i * 3 + k, 41) - 0.5) * 2.4;
      const size = 0.035 + scatter(i * 3 + k, 42) * 0.03;
      const centre = at.clone().add(new Vector3((scatter(i * 3 + k, 43) - 0.5) * 0.12, (scatter(i * 3 + k, 44) - 0.5) * 0.12, (scatter(i * 3 + k, 45) - 0.5) * 0.12));
      if (centre.length() < 0.12) continue;
      centres.push(centre);
      const placed = glyph.map((p) => new Vector3(p.x * size, p.y * size, p.z * size).applyAxisAngle(new Vector3(0, 0, 1), -turn).add(centre));
      const shade = 0.55 + scatter(i * 3 + k, 46) * 0.45;
      const tone = new Color().lerpColors(c.green, c.lime, scatter(i * 3 + k, 47)).multiplyScalar(shade);
      for (let p = 0; p < placed.length; p++) {
        leaves.push(placed[p], placed[(p + 1) % placed.length]);
        leafColors.push(tone.r, tone.g, tone.b, tone.r, tone.g, tone.b);
      }
    }
  }
  b.add(new LineSegments(b.tinted(leaves, leafColors), b.line({ color: c.lime, opacity: 0.24 }, true)));
  b.add(new Points(b.path(centres), b.dots({ color: c.lime, opacity: 0.16 }, 0.03)));

  const fruit = Array.from({ length: 7 }, (_, i) => tips[Math.floor(((i + 0.5) / 7) * tips.length)].at);
  for (const at of fruit) {
    b.add(b.ball(0.032, { color: c.amber, opacity: 0.9 })).position.copy(at);
    b.add(b.wireBall(0.05, 1, { color: c.orange, opacity: 0.35 })).position.copy(at);
  }

  const chosen = b.add(new Group());
  chosen.rotation.copy(LEAF_TURN);
  chosen.scale.setScalar(1 / ZOOMS[0]);
  const blade = bladeOutline(40);
  b.add(new LineLoop(b.path(blade), b.line({ color: c.lime, opacity: 0.95 })), chosen);
  b.add(new Line(b.path([new Vector3(0, -1.32, 0), new Vector3(0, 1.0, leafCurl(0, 1))]), b.line({ color: c.phosphor, opacity: 0.6 })), chosen);
  const stalk = new Vector3(0, -1.32, 0).applyEuler(LEAF_TURN).multiplyScalar(1 / ZOOMS[0]);
  let nearest = wood[0];
  for (const point of wood) if (point.distanceTo(stalk) < nearest.distanceTo(stalk) && point.y < stalk.y) nearest = point;
  b.add(new Line(b.path([nearest, stalk]), b.line({ color: c.amber, opacity: 0.42 })));

  const ground = Array.from({ length: 80 }, (_, i) => new Vector3(Math.cos((i / 80) * Math.PI * 2) * 1.5, -1.75, Math.sin((i / 80) * Math.PI * 2) * 0.35));
  b.add(new LineLoop(b.path(ground), b.line({ color: c.green, opacity: 0.25 })));
  b.add(
    new Points(
      b.cloud(240, (i) => {
        const angle = scatter(i, 51) * Math.PI * 2;
        const r = Math.sqrt(scatter(i, 52));
        return [Math.cos(angle) * r * 1.5, -1.75 + scatter(i, 53) * 0.05, Math.sin(angle) * r * 0.35];
      }),
      b.dots({ color: c.green, opacity: 0.45 }, 0.022),
    ),
  );

  const motes = [0, 1].map((half) =>
    b.add(
      new Points(
        b.cloud(70, (i) => {
          const [x, y, z] = inBall(i * 2 + half + 700, 1.5);
          return [x, y * 0.8 - 0.1, z * 0.5];
        }),
        b.dots({ color: c.amber, opacity: 0.8 }, 0.03),
      ),
    ),
  );
  const moteMaterials = motes.map((m) => m.material as PointsMaterial);
  const moteFades = moteMaterials.map((material) => b.fades.find((f) => f.material === material)!);
  return {
    group: b.group,
    fades: b.fades,
    sizes: b.sizes,
    update: (t) => {
      for (const [i, fade] of moteFades.entries()) fade.opacity = 0.45 + 0.4 * Math.sin(t * 1.7 + i * Math.PI);
      for (const [i, m] of motes.entries()) m.position.y = Math.sin(t * 0.4 + i) * 0.04;
    },
  };
}

function leaf(c: Palette): Model {
  const b = builder();
  const body = b.add(new Group());
  body.rotation.copy(LEAF_TURN);
  const surface = new ShapeGeometry(bladeShape(), 28);
  const flat = surface.getAttribute("position");
  for (let i = 0; i < flat.count; i++) flat.setZ(i, leafCurl(flat.getX(i), flat.getY(i)));
  b.add(new Mesh(surface, b.fill({ color: c.green, opacity: 0.12 })), body);
  b.add(new LineLoop(b.path(bladeOutline(60)), b.line({ color: c.lime, opacity: 0.95 })), body);
  const veins: Vector3[] = [];
  const vein = (x1: number, y1: number, x2: number, y2: number) => veins.push(new Vector3(x1, y1, leafCurl(x1, y1)), new Vector3(x2, y2, leafCurl(x2, y2)));
  for (let i = 0; i < 12; i++) vein(0, -1.32 + i * 0.2, 0, -1.12 + i * 0.2);
  for (let i = 0; i < 8; i++) {
    const y = -0.72 + i * 0.2;
    for (const side of [-1, 1]) {
      const reach = leafHalfWidth(y + 0.26) * 0.9;
      vein(0, y, side * reach * 0.55, y + 0.17);
      vein(side * reach * 0.55, y + 0.17, side * reach, y + 0.27);
      vein(side * reach * 0.55, y + 0.17, side * reach * 0.8, y + 0.07);
      vein(side * reach * 0.3, y + 0.09, side * reach * 0.35, y - 0.03);
      vein(side * reach * 0.78, y + 0.22, side * reach * 0.85, y + 0.33);
    }
  }
  b.add(new LineSegments(b.path(veins), b.line({ color: c.phosphor, opacity: 0.55 })), body);
  b.add(
    new Points(
      b.cloud(420, (i) => {
        const y = scatter(i, 5) * 1.9 - 0.95;
        const x = (scatter(i, 6) * 2 - 1) * leafHalfWidth(y) * 0.9;
        return [x, y, leafCurl(x, y) + 0.01];
      }),
      b.dots({ color: c.lime, opacity: 0.7 }, 0.02),
    ),
    body,
  );
  const pollen = b.add(new Points(b.cloud(90, (i) => inBall(i + 300, 1.6)), b.dots({ color: c.amber, opacity: 0.6 }, 0.025)));
  return { group: b.group, fades: b.fades, sizes: b.sizes, update: (t) => pollen.rotation.set(t * 0.03, t * 0.05, 0) };
}

function tissue(c: Palette): Model {
  const b = builder();
  const body = b.add(new Group());
  body.rotation.copy(LEAF_TURN);
  const r = CELL_HEX / ZOOMS[2];
  const walls: Vector3[] = [];
  const wallColors: number[] = [];
  const nuclei: Vector3[] = [];
  const nucleusColors: number[] = [];
  const centres: { x: number; y: number; turn: number; fade: number }[] = [];
  const paint = (into: number[], color: Color, fade: number, count: number) => {
    for (let i = 0; i < count; i++) into.push(color.r * fade, color.g * fade, color.b * fade);
  };
  for (let row = -14; row <= 14; row++) {
    for (let q = -14; q <= 14; q++) {
      const x = r * Math.sqrt(3) * (q + row / 2);
      const y = r * 1.5 * row;
      const d = Math.hypot(x, y);
      if (d > 1.9) continue;
      const fade = 1 - smooth(0.7, 1.9, d);
      const centre = row === 0 && q === 0;
      centres.push({ x, y, turn: centre ? 0 : scatter(row * 31 + q, 61) * Math.PI * 2, fade });
      for (const [radius, tone] of [
        [r * 0.97, c.phosphor],
        [r * 0.9, c.lime],
      ] as const) {
        const ring = hexagon(x, y, radius);
        for (let k = 0; k < 6; k++) walls.push(ring[k], ring[(k + 1) % 6]);
        paint(wallColors, tone, fade * (radius > r * 0.95 ? 0.35 : 0.8), 12);
      }
      const core = Array.from({ length: 10 }, (_, k) => new Vector3(x + Math.cos((k / 10) * Math.PI * 2) * r * 0.26, y + Math.sin((k / 10) * Math.PI * 2) * r * 0.26, 0));
      loopSegments(core, nuclei);
      paint(nucleusColors, c.teal, fade, 20);
    }
  }
  b.add(new LineSegments(b.tinted(walls, wallColors), b.line({ color: c.lime, opacity: 0.85 }, true)), body);
  b.add(new LineSegments(b.tinted(nuclei, nucleusColors), b.line({ color: c.teal, opacity: 0.8 }, true)), body);
  const plastColors: number[] = [];
  for (const { fade } of centres) paint(plastColors, c.green, fade, CHLOROPLASTS.length);
  const plastGeometry = b.cloud(centres.length * CHLOROPLASTS.length, () => [0, 0, 0]).setAttribute("color", new Float32BufferAttribute(plastColors, 3));
  b.add(new Points(plastGeometry, b.dots({ color: c.green, opacity: 1 }, r * 0.28, true)), body);
  const positions = plastGeometry.getAttribute("position") as BufferAttribute;
  const place = (t: number) => {
    let n = 0;
    for (const { x, y, turn } of centres) {
      for (const { angle, reach } of CHLOROPLASTS) {
        const a = angle + turn + t * STREAM;
        positions.setXYZ(n++, x + Math.cos(a) * reach * r * 0.85, y + Math.sin(a) * reach * r * 0.85, 0);
      }
    }
    positions.needsUpdate = true;
  };
  place(0);
  return { group: b.group, fades: b.fades, sizes: b.sizes, update: place };
}

function cell(c: Palette): Model {
  const b = builder();
  const body = b.add(new Group());
  body.rotation.copy(LEAF_TURN);
  const prism: Vector3[] = [];
  const top = hexagon(0, 0, CELL_HEX * 0.97, 0.3);
  const bottom = hexagon(0, 0, CELL_HEX * 0.97, -0.3);
  loopSegments(top, prism);
  loopSegments(bottom, prism);
  for (let k = 0; k < 6; k++) prism.push(top[k], bottom[k]);
  b.add(new LineSegments(b.path(prism), b.line({ color: c.phosphor, opacity: 0.4 })), body);
  const membrane: Vector3[] = [];
  loopSegments(hexagon(0, 0, CELL_HEX * 0.9, 0.26), membrane);
  loopSegments(hexagon(0, 0, CELL_HEX * 0.9, -0.26), membrane);
  b.add(new LineSegments(b.path(membrane), b.line({ color: c.lime, opacity: 0.75 })), body);
  const floor = new Shape(hexagon(0, 0, CELL_HEX * 0.9).map((p) => new Vector2(p.x, p.y)));
  b.add(new Mesh(new ShapeGeometry(floor), b.fill({ color: c.teal, opacity: 0.05 })), body);

  b.add(b.ball(0.25, { color: c.teal, opacity: 0.06 }), body);
  b.add(b.wireBall(0.26, 2, { color: c.teal, opacity: 0.45 }), body);
  b.add(b.ball(0.06, { color: c.phosphor, opacity: 0.7 }), body).position.set(0.1, 0.08, 0.06);
  const chromatin: Vector3[] = [];
  for (let strand = 0; strand < 5; strand++) {
    let point = new Vector3(...inBall(strand + 900, 0.15));
    for (let step = 0; step < 40; step++) {
      const next = point.clone().add(new Vector3((scatter(strand * 50 + step, 71) - 0.5) * 0.06, (scatter(strand * 50 + step, 72) - 0.5) * 0.06, (scatter(strand * 50 + step, 73) - 0.5) * 0.06));
      if (next.length() > 0.21) next.multiplyScalar(0.8);
      chromatin.push(point, next);
      point = next;
    }
  }
  b.add(new LineSegments(b.path(chromatin), b.line({ color: c.blue, opacity: 0.55 })), body);
  const fiber = b.add(new Group());
  fiber.rotation.z = DNA_TILT;
  b.add(new Line(b.path([new Vector3(0, -0.2, 0), new Vector3(0, 0.2, 0)]), b.line({ color: c.blue, opacity: 0.7 })), fiber);

  const ring = (radius: number, wobble: number, seed: number) =>
    Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      const rr = radius + wobble * Math.sin(a * 5 + seed) + wobble * 0.5 * Math.sin(a * 9 + seed * 2);
      return new Vector3(Math.cos(a) * rr, Math.sin(a) * rr, 0.04 * Math.sin(a * 3 + seed));
    });
  const er = [ring(0.33, 0.02, 1), ring(0.39, 0.025, 2), ring(0.45, 0.03, 3)];
  for (const loop of er) b.add(new LineLoop(b.path(loop), b.line({ color: c.teal, opacity: 0.35 })), body);
  const studs = er.flatMap((loop) => loop.filter((_, i) => i % 3 === 0));
  b.add(new Points(b.path(studs), b.dots({ color: c.phosphor, opacity: 0.85 }, 0.016)), body);
  b.add(
    new Points(
      b.cloud(700, (i) => {
        const angle = scatter(i, 81) * Math.PI * 2;
        const reach = 0.3 + Math.sqrt(scatter(i, 82)) * 0.55;
        return [Math.cos(angle) * reach, Math.sin(angle) * reach, (scatter(i, 83) - 0.5) * 0.48];
      }),
      b.dots({ color: c.phosphor, opacity: 0.5 }, 0.012),
    ),
    body,
  );

  const stream = b.add(new Group(), body);
  for (const [i, { angle, reach }] of CHLOROPLASTS.entries()) {
    const plast = b.add(new Group(), stream);
    plast.position.set(Math.cos(angle) * reach * 0.85, Math.sin(angle) * reach * 0.85, (scatter(i, 84) - 0.5) * 0.2);
    plast.rotation.z = angle + Math.PI / 2;
    const shell = b.add(b.wireBall(0.13, 1, { color: c.green, opacity: 0.75 }), plast);
    shell.scale.set(1, 0.5, 0.5);
    b.add(b.ball(0.12, { color: c.green, opacity: 0.12 }), plast).scale.set(1, 0.48, 0.48);
    const grana: Vector3[] = [];
    for (let g = -1; g <= 1; g++) for (let s = -1; s <= 1; s++) grana.push(new Vector3(g * 0.045 - 0.015, s * 0.014, 0), new Vector3(g * 0.045 + 0.015, s * 0.014, 0));
    b.add(new LineSegments(b.path(grana), b.line({ color: c.lime, opacity: 0.9 })), plast);
  }
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 1.1;
    const mito = b.add(new Group(), stream);
    mito.position.set(Math.cos(angle) * 0.56, Math.sin(angle) * 0.56, 0.08);
    mito.rotation.z = angle;
    b.add(b.wireBall(0.08, 1, { color: c.orange, opacity: 0.7 }), mito).scale.set(1.7, 0.75, 0.75);
    const folds = Array.from({ length: 9 }, (_, k) => new Vector3(-0.1 + k * 0.025, k % 2 ? 0.035 : -0.035, 0));
    b.add(new Line(b.path(folds), b.line({ color: c.amber, opacity: 0.8 })), mito);
  }
  return { group: b.group, fades: b.fades, sizes: b.sizes, update: (t) => (stream.rotation.z = t * STREAM) };
}

function dna(c: Palette): Model {
  const b = builder();
  const turns = 2.4;
  const radius = 0.42;
  const height = 2.5;
  const at = (s: number, phase: number) => {
    const angle = s * turns * Math.PI * 2 + phase;
    return new Vector3(Math.cos(angle) * radius, (s - 0.5) * height, Math.sin(angle) * radius);
  };
  const steps = 160;
  const strand = (phase: number, shift = 0) => Array.from({ length: steps + 1 }, (_, i) => at(i / steps, phase).multiplyScalar(1 + shift));
  const tilt = b.add(new Group());
  tilt.rotation.z = DNA_TILT;
  const helix = b.add(new Group(), tilt);
  b.add(new Line(b.path(strand(0)), b.line({ color: c.blue, opacity: 1 })), helix);
  b.add(new Line(b.path(strand(0, 0.12)), b.line({ color: c.blue, opacity: 0.35 })), helix);
  b.add(new Line(b.path(strand(Math.PI)), b.line({ color: c.phosphor, opacity: 0.9 })), helix);
  b.add(new Line(b.path(strand(Math.PI, 0.12)), b.line({ color: c.phosphor, opacity: 0.3 })), helix);
  const rungs: Vector3[] = [];
  const rungColors: number[] = [];
  const atoms: Vector3[] = [];
  const bases = [c.orange, c.lime, c.amber, c.violet];
  for (let i = 2; i < 46; i++) {
    const a = at(i / 48, 0);
    const z = at(i / 48, Math.PI);
    const mid = a.clone().lerp(z, 0.5);
    const left = bases[Math.floor(scatter(i, 91) * 4)];
    const right = bases[3 - bases.indexOf(left)];
    rungs.push(a, mid, mid, z);
    rungColors.push(left.r, left.g, left.b, left.r, left.g, left.b, right.r, right.g, right.b, right.r, right.g, right.b);
    for (let k = 1; k <= 5; k++) if (k !== 3 || i !== 24) atoms.push(a.clone().lerp(z, k / 6));
  }
  b.add(new LineSegments(b.tinted(rungs, rungColors), b.line({ color: c.blue, opacity: 0.6 }, true)), helix);
  b.add(new Points(b.path(atoms), b.dots({ color: c.phosphor, opacity: 0.75 }, 0.03)), helix);
  b.add(new Points(b.path([at(0.5, 0).lerp(at(0.5, Math.PI), 0.5)]), b.dots({ color: c.teal, opacity: 1 }, 0.06)), helix);
  const water = b.add(new Points(b.cloud(260, (i) => inBall(i + 1200, 1.7)), b.dots({ color: c.teal, opacity: 0.35 }, 0.02)));
  return {
    group: b.group,
    fades: b.fades,
    sizes: b.sizes,
    update: (t) => {
      helix.rotation.y = t * 0.5;
      water.rotation.set(t * 0.02, t * 0.04, 0);
    },
  };
}

function atom(c: Palette): Model {
  const b = builder();
  const ring = Array.from({ length: 128 }, (_, i) => new Vector3(Math.cos((i / 128) * Math.PI * 2), 0, Math.sin((i / 128) * Math.PI * 2)));
  const electrons: { electron: Mesh; trail: Line; speed: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const orbit = b.add(new Group());
    orbit.rotation.set(1.25, 0, (i * Math.PI) / 3);
    b.add(new LineLoop(b.path(ring), b.line({ color: c.phosphor, opacity: 0.35 })), orbit);
    const electron = b.add(b.ball(0.05, { color: c.teal, opacity: 1 }), orbit);
    const trail = b.add(new Line(b.path(Array.from({ length: 24 }, () => new Vector3())), b.line({ color: c.teal, opacity: 0.8 })), orbit);
    electrons.push({ electron, trail, speed: 1.6 + i * 0.45 });
  }
  const core = b.add(new Group());
  core.scale.setScalar(1 / ZOOMS[5]);
  for (const [i, spot] of nucleonSpots().entries()) {
    const proton = i % 2 === 0;
    b.add(b.wireBall(NUCLEON_RADIUS, 1, { color: proton ? c.orange : c.phosphor, opacity: proton ? 0.5 : 0.28 }), core).position.copy(spot);
    b.add(b.ball(NUCLEON_RADIUS * 0.98, { color: proton ? c.orange : c.phosphor, opacity: proton ? 0.1 : 0.04 }), core).position.copy(spot);
  }
  b.add(new Points(b.cloud(900, (i) => inBall(i + 90, 1.05)), b.dots({ color: c.teal, opacity: 0.16 }, 0.014)));
  return {
    group: b.group,
    fades: b.fades,
    sizes: b.sizes,
    update: (t) => {
      coreSpin(core, t);
      for (const [i, { electron, trail, speed }] of electrons.entries()) {
        const angle = t * speed + i * 2.1;
        electron.position.set(Math.cos(angle), 0, Math.sin(angle));
        const positions = trail.geometry.getAttribute("position");
        for (let k = 0; k < positions.count; k++) {
          const back = angle - k * 0.035;
          positions.setXYZ(k, Math.cos(back), 0, Math.sin(back));
        }
        positions.needsUpdate = true;
      }
    },
  };
}

function nucleus(c: Palette): Model {
  const b = builder();
  const core = b.add(new Group());
  const nucleons = nucleonSpots().map((home, i) => {
    const proton = i % 2 === 0;
    const body = b.add(new Group(), core);
    b.add(b.ball(NUCLEON_RADIUS * 0.98, { color: proton ? c.orange : c.phosphor, opacity: proton ? 0.1 : 0.04 }), body);
    b.add(b.wireBall(NUCLEON_RADIUS, 1, { color: proton ? c.orange : c.phosphor, opacity: proton ? 0.5 : 0.28 }), body);
    for (let q = 0; q < 3; q++) b.add(b.ball(0.03, { color: [c.orange, c.lime, c.blue][q], opacity: 0.9 }), body).position.set(...inBall(i * 3 + q + 40, NUCLEON_RADIUS * 0.6));
    return { body, home };
  });
  const sparks = b.add(new Points(b.cloud(300, (i) => inBall(i + 1500, 1.5)), b.dots({ color: c.amber, opacity: 0.4 }, 0.02)));
  return {
    group: b.group,
    fades: b.fades,
    sizes: b.sizes,
    update: (t) => {
      coreSpin(core, t);
      for (const [i, { body, home }] of nucleons.entries()) body.position.copy(home).multiplyScalar(1 + 0.05 * Math.sin(t * 2.3 + i * 1.7));
      sparks.rotation.set(t * 0.05, -t * 0.08, 0);
    },
  };
}

function quark(c: Palette): Model {
  const b = builder();
  b.add(b.wireBall(1, 2, { color: c.orange, opacity: 0.22 }));
  b.add(b.ball(0.98, { color: c.orange, opacity: 0.025 }));
  const charges = [c.orange, c.lime, c.blue];
  const quarks = charges.map((color) => {
    const body = b.add(new Group());
    b.add(b.ball(0.12, { color, opacity: 0.9 }), body);
    b.add(b.wireBall(0.19, 1, { color, opacity: 0.45 }), body);
    return body;
  });
  const segments = 40;
  const tubes = quarks.map(() => b.add(new Line(b.path(Array.from({ length: segments + 1 }, () => new Vector3())), b.line({ color: c.phosphor, opacity: 0.85 }))));
  const sea = [0, 1].map((half) => b.add(new Points(b.cloud(160, (i) => inBall(i * 2 + half + 7, 0.95)), b.dots({ color: c.violet, opacity: 0.5 }, 0.02))));
  const seaFades = sea.map((points) => b.fades.find((f) => f.material === points.material)!);
  const across = new Vector3();
  const side = new Vector3();
  const up = new Vector3(0, 0, 1);
  return {
    group: b.group,
    fades: b.fades,
    sizes: b.sizes,
    update: (t) => {
      for (const [i, fade] of seaFades.entries()) fade.opacity = 0.3 + 0.3 * Math.sin(t * 5 + i * Math.PI);
      for (const [i, body] of quarks.entries()) {
        const angle = t * 0.9 + (i * Math.PI * 2) / 3;
        const reach = 0.5 + 0.06 * Math.sin(t * 3 + i * 2);
        body.position.set(Math.cos(angle) * reach, Math.sin(angle) * reach, Math.sin(t * 1.3 + i) * 0.12);
      }
      for (const [i, tube] of tubes.entries()) {
        const from = quarks[i].position;
        const to = quarks[(i + 1) % quarks.length].position;
        across.subVectors(to, from);
        side.crossVectors(across, up).normalize();
        const positions = tube.geometry.getAttribute("position");
        for (let s = 0; s <= segments; s++) {
          const along = s / segments;
          const swing = Math.sin(along * Math.PI) * 0.07 * Math.sin(along * 26 - t * 9 + i * 2);
          positions.setXYZ(s, from.x + across.x * along + side.x * swing, from.y + across.y * along + side.y * swing, from.z + across.z * along + swing * 0.6);
        }
        positions.needsUpdate = true;
      }
    },
  };
}

function planck(c: Palette): Model {
  const b = builder();
  const lines = 13;
  const steps = 48;
  const span = 1.6;
  const sheets = [-0.5, 0, 0.5].flatMap((z) =>
    [0, 1].flatMap((across) =>
      Array.from({ length: lines }, (_, i) => {
        const offset = (i / (lines - 1) - 0.5) * span * 2;
        const points = Array.from({ length: steps + 1 }, () => new Vector3());
        const paint = { color: z === 0 ? c.violet : c.blue, opacity: z === 0 ? 0.55 : 0.22 };
        return { line: b.add(new Line(b.path(points), b.line(paint))), offset, across, z };
      }),
    ),
  );
  const foam = (x: number, y: number, z: number, t: number) =>
    0.08 * Math.sin(x * 3.1 + t * 1.3) * Math.cos(y * 2.7 - t * 1.1) + 0.05 * Math.sin((x + y) * 6.3 + z * 4 + t * 2.4) + 0.03 * Math.sin(x * 11 - y * 9 + t * 3.7);
  const strings = Array.from({ length: 14 }, (_, i) => {
    const centre = new Vector3(...inBall(i + 2000, 1.1));
    const size = 0.05 + scatter(i, 101) * 0.09;
    const loop = b.add(new LineLoop(b.path(Array.from({ length: 40 }, () => new Vector3())), b.line({ color: i % 3 ? c.phosphor : c.amber, opacity: 0.9 })));
    loop.position.copy(centre);
    loop.rotation.set(scatter(i, 102) * 3, scatter(i, 103) * 3, 0);
    return { loop, size, mode: 2 + Math.floor(scatter(i, 104) * 4), speed: 3 + scatter(i, 105) * 4 };
  });
  b.add(b.ball(0.05, { color: c.phosphor, opacity: 0.9 }));
  const heart = b.add(new LineLoop(b.path(Array.from({ length: 48 }, () => new Vector3())), b.line({ color: c.phosphor, opacity: 1 })));
  b.add(new Points(b.cloud(400, (i) => inBall(i + 2100, 1.7)), b.dots({ color: c.violet, opacity: 0.4 }, 0.016)));
  const shape = (loop: LineLoop, size: number, mode: number, speed: number, t: number) => {
    const positions = loop.geometry.getAttribute("position");
    for (let k = 0; k < positions.count; k++) {
      const a = (k / positions.count) * Math.PI * 2;
      const r = size * (1 + 0.35 * Math.sin(a * mode + t * speed));
      positions.setXYZ(k, Math.cos(a) * r, Math.sin(a) * r, size * 0.4 * Math.sin(a * (mode + 1) - t * speed));
    }
    positions.needsUpdate = true;
  };
  return {
    group: b.group,
    fades: b.fades,
    sizes: b.sizes,
    update: (t) => {
      for (const { line, offset, across, z } of sheets) {
        const positions = line.geometry.getAttribute("position");
        for (let k = 0; k <= steps; k++) {
          const along = (k / steps - 0.5) * span * 2;
          const x = across ? offset : along;
          const y = across ? along : offset;
          const lift = foam(x, y, z, t);
          positions.setXYZ(k, x + lift * 0.6, y - lift * 0.4, z + lift * 2);
        }
        positions.needsUpdate = true;
      }
      for (const { loop, size, mode, speed } of strings) shape(loop, size, mode, speed, t);
      shape(heart, 0.16, 3, 5, t);
      heart.rotation.set(t * 0.4, t * 0.6, 0);
    },
  };
}

export function buildModels(palette: Palette): Model[] {
  return [tree, leaf, tissue, cell, dna, atom, nucleus, quark, planck].map((build) => build(palette));
}

export function buildDust(color: Color): { points: Points; material: PointsMaterial } {
  const positions: number[] = [];
  for (let i = 0; i < 420; i++) {
    const [x, y, z] = inBall(i + 500, 1);
    const length = Math.hypot(x, y, z) || 1;
    const radius = 0.5 + scatter(i, 11) * 2.6;
    positions.push((x / length) * radius, (y / length) * radius, (z / length) * radius);
  }
  const geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(positions, 3));
  const material = new PointsMaterial({ color, size: 0.02, sizeAttenuation: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  return { points: new Points(geometry, material), material };
}
