import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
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
  Vector3,
  WireframeGeometry,
  type Material,
  type Object3D,
} from "three";

export type Palette = { tiers: Color[]; phosphor: Color };

export type Model = {
  group: Group;
  fades: { material: Material; opacity: number }[];
  update: (seconds: number) => void;
};

type Paint = { color: Color; opacity: number };

function builder() {
  const group = new Group();
  const fades: Model["fades"] = [];
  const keep = <T extends Material>(material: T, opacity: number): T => {
    fades.push({ material, opacity });
    return material;
  };
  const glow = { transparent: true, blending: AdditiveBlending, depthWrite: false } as const;
  const line = ({ color, opacity }: Paint) => keep(new LineBasicMaterial({ color, opacity, ...glow }), opacity);
  const fill = ({ color, opacity }: Paint) => keep(new MeshBasicMaterial({ color, opacity, side: DoubleSide, ...glow }), opacity);
  const dots = ({ color, opacity }: Paint, size: number) => keep(new PointsMaterial({ color, opacity, size, sizeAttenuation: true, ...glow }), opacity);
  const add = <T extends Object3D>(object: T, parent: Object3D = group): T => {
    parent.add(object);
    return object;
  };
  const path = (points: Vector3[]) => new BufferGeometry().setFromPoints(points);
  const cloud = (count: number, place: (i: number) => [number, number, number]) => {
    const positions: number[] = [];
    for (let i = 0; i < count; i++) positions.push(...place(i));
    return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(positions, 3));
  };
  const wireBall = (radius: number, detail: number, paint: Paint) =>
    new LineSegments(new WireframeGeometry(new IcosahedronGeometry(radius, detail)), line(paint));
  const ball = (radius: number, paint: Paint) => new Mesh(new SphereGeometry(radius, 20, 14), fill(paint));
  return { group, fades, line, fill, dots, add, path, cloud, wireBall, ball };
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

function leaf({ tiers, phosphor }: Palette): Model {
  const b = builder();
  const tint = tiers[0];
  const curl = (x: number, y: number) => 0.38 * x * x + 0.07 * Math.sin(y * 2.4);
  const halfWidth = (y: number) => 0.66 * Math.pow(Math.max(0, 1 - y * y), 0.7) * (1 - 0.18 * y);
  const blade = new Shape();
  blade.moveTo(0, -1);
  blade.bezierCurveTo(0.86, -0.62, 0.8, 0.42, 0, 1.08);
  blade.bezierCurveTo(-0.8, 0.42, -0.86, -0.62, 0, -1);
  const surface = new ShapeGeometry(blade, 28);
  const flat = surface.getAttribute("position");
  for (let i = 0; i < flat.count; i++) flat.setZ(i, curl(flat.getX(i), flat.getY(i)));
  b.add(new Mesh(surface, b.fill({ color: tint, opacity: 0.16 })));
  b.add(new LineLoop(b.path(blade.getPoints(40).map((p) => new Vector3(p.x, p.y, curl(p.x, p.y)))), b.line({ color: tint, opacity: 0.95 })));
  const veins: Vector3[] = [];
  const vein = (x1: number, y1: number, x2: number, y2: number) => veins.push(new Vector3(x1, y1, curl(x1, y1)), new Vector3(x2, y2, curl(x2, y2)));
  for (let i = 0; i < 12; i++) vein(0, -1.32 + i * 0.2, 0, -1.12 + i * 0.2);
  for (let i = 0; i < 8; i++) {
    const y = -0.72 + i * 0.2;
    for (const side of [-1, 1]) {
      const reach = halfWidth(y + 0.26) * 0.9;
      vein(0, y, side * reach * 0.55, y + 0.17);
      vein(side * reach * 0.55, y + 0.17, side * reach, y + 0.27);
      vein(side * reach * 0.55, y + 0.17, side * reach * 0.8, y + 0.07);
    }
  }
  b.add(new LineSegments(b.path(veins), b.line({ color: phosphor, opacity: 0.7 })));
  b.add(
    new Points(
      b.cloud(260, (i) => {
        const y = scatter(i, 5) * 1.9 - 0.95;
        const x = (scatter(i, 6) * 2 - 1) * halfWidth(y) * 0.9;
        return [x, y, curl(x, y) + 0.01];
      }),
      b.dots({ color: tint, opacity: 0.8 }, 0.022),
    ),
  );
  b.group.rotation.set(-0.35, 0, 0.2);
  return { group: b.group, fades: b.fades, update: (t) => b.group.rotation.set(-0.35 + Math.sin(t * 0.5) * 0.08, t * 0.3, 0.2) };
}

function cell({ tiers, phosphor }: Palette): Model {
  const b = builder();
  const tint = tiers[1];
  b.add(b.wireBall(1, 3, { color: phosphor, opacity: 0.16 }));
  b.add(b.ball(0.97, { color: tint, opacity: 0.05 }));
  const nucleus = b.add(new Group());
  nucleus.position.set(-0.24, 0.12, 0.05);
  b.add(b.ball(0.33, { color: tint, opacity: 0.3 }), nucleus);
  b.add(b.wireBall(0.34, 2, { color: tint, opacity: 0.8 }), nucleus);
  b.add(b.ball(0.1, { color: phosphor, opacity: 0.85 }), nucleus).position.set(0.08, -0.06, 0.1);
  for (let i = 0; i < 9; i++) {
    const [x, y, z] = inBall(i + 40, 0.72);
    const organelle = b.add(b.wireBall(0.17, 1, { color: i % 3 ? tint : phosphor, opacity: 0.6 }));
    organelle.position.set(x + 0.18, y - 0.08, z);
    organelle.scale.set(1, 0.48, 0.48);
    organelle.rotation.set(scatter(i, 7) * 3, scatter(i, 8) * 3, scatter(i, 9) * 3);
  }
  b.add(new Points(b.cloud(340, (i) => inBall(i, 0.94)), b.dots({ color: phosphor, opacity: 0.55 }, 0.02)));
  return { group: b.group, fades: b.fades, update: (t) => b.group.rotation.set(Math.sin(t * 0.3) * 0.25, t * 0.22, 0) };
}

function dna({ tiers, phosphor }: Palette): Model {
  const b = builder();
  const tint = tiers[2];
  const turns = 2.4;
  const radius = 0.42;
  const height = 2.5;
  const at = (s: number, phase: number) => {
    const angle = s * turns * Math.PI * 2 + phase;
    return new Vector3(Math.cos(angle) * radius, (s - 0.5) * height, Math.sin(angle) * radius);
  };
  const steps = 150;
  const strand = (phase: number) => Array.from({ length: steps + 1 }, (_, i) => at(i / steps, phase));
  const helix = b.add(new Group());
  b.add(new Line(b.path(strand(0)), b.line({ color: tint, opacity: 1 })), helix);
  b.add(new Line(b.path(strand(Math.PI)), b.line({ color: phosphor, opacity: 0.9 })), helix);
  const rungs: Vector3[] = [];
  const joints: Vector3[] = [];
  for (let i = 2; i < 46; i++) {
    const a = at(i / 48, 0);
    const z = at(i / 48, Math.PI);
    rungs.push(a, z);
    joints.push(a, z, a.clone().lerp(z, 0.5));
  }
  b.add(new LineSegments(b.path(rungs), b.line({ color: tint, opacity: 0.4 })), helix);
  b.add(new Points(b.path(joints), b.dots({ color: phosphor, opacity: 0.95 }, 0.045)), helix);
  b.group.rotation.z = 0.5;
  return { group: b.group, fades: b.fades, update: (t) => (helix.rotation.y = t * 0.7) };
}

function atom({ tiers, phosphor }: Palette): Model {
  const b = builder();
  const tint = tiers[3];
  const ring = Array.from({ length: 96 }, (_, i) => new Vector3(Math.cos((i / 96) * Math.PI * 2), 0, Math.sin((i / 96) * Math.PI * 2)));
  const electrons: { orbit: Group; electron: Mesh; speed: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const orbit = b.add(new Group());
    orbit.rotation.set(1.25, 0, (i * Math.PI) / 3);
    b.add(new LineLoop(b.path(ring), b.line({ color: phosphor, opacity: 0.5 })), orbit);
    const electron = b.add(b.ball(0.055, { color: tint, opacity: 1 }), orbit);
    electrons.push({ orbit, electron, speed: 1.6 + i * 0.45 });
  }
  for (let i = 0; i < 6; i++) {
    const [x, y, z] = inBall(i + 3, 0.1);
    b.add(b.ball(0.07, { color: i % 2 ? tint : phosphor, opacity: 0.8 })).position.set(x, y, z);
  }
  b.add(new Points(b.cloud(420, (i) => inBall(i + 90, 0.9)), b.dots({ color: tint, opacity: 0.22 }, 0.016)));
  return {
    group: b.group,
    fades: b.fades,
    update: (t) => {
      b.group.rotation.set(0.25, t * 0.25, 0);
      for (const [i, { electron, speed }] of electrons.entries()) {
        const angle = t * speed + i * 2.1;
        electron.position.set(Math.cos(angle), 0, Math.sin(angle));
      }
    },
  };
}

function nucleus({ tiers, phosphor }: Palette): Model {
  const b = builder();
  const tint = tiers[4];
  const seeds = new IcosahedronGeometry(0.52, 0).getAttribute("position");
  const spots: Vector3[] = [new Vector3(0, 0, 0)];
  for (let i = 0; i < seeds.count; i++) {
    const spot = new Vector3(seeds.getX(i), seeds.getY(i), seeds.getZ(i));
    if (!spots.some((seen) => seen.distanceTo(spot) < 0.01)) spots.push(spot);
  }
  const nucleons = spots.map((home, i) => {
    const proton = i % 2 === 0;
    const body = b.add(new Group());
    b.add(b.ball(0.27, { color: proton ? tint : phosphor, opacity: proton ? 0.42 : 0.16 }), body);
    b.add(b.wireBall(0.275, 1, { color: proton ? tint : phosphor, opacity: proton ? 0.7 : 0.4 }), body);
    return { body, home };
  });
  return {
    group: b.group,
    fades: b.fades,
    update: (t) => {
      b.group.rotation.set(t * 0.17, t * 0.31, 0);
      for (const [i, { body, home }] of nucleons.entries()) {
        const wobble = 1 + 0.06 * Math.sin(t * 2.3 + i * 1.7);
        body.position.copy(home).multiplyScalar(wobble);
      }
    },
  };
}

function quark({ tiers, phosphor }: Palette): Model {
  const b = builder();
  const tint = tiers[5];
  b.add(b.wireBall(1, 2, { color: tint, opacity: 0.14 }));
  const charges = [tiers[0], tiers[2], tiers[4]];
  const quarks = charges.map((color) => {
    const body = b.add(new Group());
    b.add(b.ball(0.13, { color, opacity: 0.85 }), body);
    b.add(b.wireBall(0.2, 1, { color, opacity: 0.45 }), body);
    return body;
  });
  const segments = 36;
  const tubes = quarks.map(() => b.add(new Line(b.path(Array.from({ length: segments + 1 }, () => new Vector3())), b.line({ color: phosphor, opacity: 0.85 }))));
  b.add(new Points(b.cloud(200, (i) => inBall(i + 7, 0.95)), b.dots({ color: tint, opacity: 0.4 }, 0.018)));
  const across = new Vector3();
  const side = new Vector3();
  const up = new Vector3(0, 0, 1);
  return {
    group: b.group,
    fades: b.fades,
    update: (t) => {
      b.group.rotation.set(Math.sin(t * 0.4) * 0.5, t * 0.35, 0);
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

export function buildModels(palette: Palette): Model[] {
  return [leaf, cell, dna, atom, nucleus, quark].map((build) => build(palette));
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
