/**
 * Procedural 3D Visual Journey for the Bilayer Fluxonium Blog Essay.
 *
 * Dynamically imported ONLY by FluxoniumBlogJourney.astro so Three.js stays
 * out of other blog routes.
 *
 * Six scroll-coupled chapters (p: 0.00 -> 1.00):
 *   0.00 - 0.19  Classical tethered pendulum + torsion spring emerging
 *   0.19 - 0.36  Single fluxonium die (Chip B) + uniform vertical B-field
 *   0.36 - 0.52  Chip A flips 180 deg & rotates 180 deg onto bump bonds (J_cap, J_ind)
 *   0.52 - 0.70  Coupled twin pendulums: Common (phi_Sigma) -> Differential (phi_Delta)
 *   0.70 - 0.85  3D bilayer potential landscape + quantum tunneling doublet (|0_L>, |1_L>)
 *   0.85 - 1.00  Live drifting uniform field: differential axis rocks, doublet stays flat
 *
 * Note: src/scripts/webgl/three-shim.d.ts uses `declare module "three";` so we
 * intentionally avoid `THREE.*` TS type annotations to keep `astro check` clean.
 */
import * as THREE from "three";

export interface CalloutAnchor {
  id: string;
  label: string;
  detail: string;
  x: number;
  y: number;
  visible: boolean;
  opacity: number;
}

export interface BilayerSceneHandle {
  setSize: (width: number, height: number) => void;
  setProgress: (p: number) => void;
  setPointer: (x: number, y: number) => void;
  addOrbit: (dYaw: number, dPitch: number) => void;
  resetOrbit: () => void;
  isOrbitActive: () => boolean;
  render: (timeSec: number) => CalloutAnchor[];
  dispose: () => void;
  canvas: HTMLCanvasElement;
}

interface AnchorDef {
  id: string;
  label: string;
  detail: string;
  target: any;
  localOffset: any;
  start: number;
  end: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(out: any, a: any, b: any, t: number) {
  out.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
}

function bilayerPotentialRaw(u: number, v: number, f: number): number {
  // Exact bilayer Josephson + inductive Hamiltonian potential (GHz)
  // Verified against system/system.py (EJ=7.80, EL=0.88, Jind=-0.30) and analysis/potential.py
  const elSigma = 0.58; // EL + Jind
  const elDelta = 1.18; // EL - Jind
  const ej = 7.8;
  return (
    0.5 * elSigma * u * u +
    0.5 * elDelta * v * v -
    2 * ej * Math.cos(u / Math.SQRT2) * Math.cos(v / Math.SQRT2 - 2 * Math.PI * f)
  );
}

function potentialToY(valGHz: number): number {
  // Smooth soft saturation only above +20 GHz so the +15.6 GHz central barrier
  // and all four wells stay linear and unclipped with no flat plateau.
  let v = valGHz;
  if (v > 20.0) {
    v = 20.0 + 4.0 * Math.tanh((v - 20.0) / 4.0);
  }
  return (v + 10.3) * 0.046 - 0.55;
}

export function createBilayerFluxoniumScene(container: HTMLElement): BilayerSceneHandle {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  container.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.42;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x101216, 0.02);

  // ---------------------------------------------------------------------------
  // Studio softbox PMREM environment map (matching cryostatScene.ts)
  // ---------------------------------------------------------------------------
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1d2330);

  const softboxDefs = [
    { pos: [6, 7, 5], size: [8, 5, 0.4], color: 0xfff1d6, intensity: 4.5 },
    { pos: [-7, 4, 6], size: [7, 4, 0.4], color: 0xfbe6c4, intensity: 2.8 },
    { pos: [-6, 3, -7], size: [9, 3.5, 0.4], color: 0x9ce2ff, intensity: 3.6 },
    { pos: [8, 1.5, -2], size: [3, 9, 0.4], color: 0xffecd0, intensity: 3.2 },
    { pos: [0, 10, 0], size: [12, 0.4, 12], color: 0xdfe9f5, intensity: 2.2 },
    { pos: [0, -6, 3], size: [12, 0.4, 8], color: 0xd4a96a, intensity: 1.5 },
  ];
  for (const sb of softboxDefs) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(sb.color).multiplyScalar(sb.intensity),
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(sb.size[0], sb.size[1], sb.size[2]), mat);
    box.position.set(sb.pos[0], sb.pos[1], sb.pos[2]);
    box.lookAt(0, 0, 0);
    envScene.add(box);
  }
  const envTarget = pmrem.fromScene(envScene, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 1.25;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
  camera.position.set(3.2, 1.8, 6.2);

  // ---------------------------------------------------------------------------
  // Studio precision lighting
  // ---------------------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(0xfff5e4, 0x263246, 1.35));

  const keyLight = new THREE.DirectionalLight(0xfff0d4, 3.5);
  keyLight.position.set(6.5, 9.0, 6.0);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffe6c2, 1.8);
  fillLight.position.set(-5.0, 4.5, 5.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0x88d8f8, 2.7);
  rimLight.position.set(-6.0, 3.8, -5.0);
  scene.add(rimLight);

  const underLight = new THREE.PointLight(0x88d8f8, 2.2, 16);
  underLight.position.set(0.5, -1.6, 2.8);
  scene.add(underLight);

  const goldBounce = new THREE.PointLight(0xffd28a, 2.8, 16);
  goldBounce.position.set(3.0, 2.8, 2.2);
  scene.add(goldBounce);

  // ---------------------------------------------------------------------------
  // Shared PBR Materials
  // ---------------------------------------------------------------------------
  const sapphireMat = new THREE.MeshPhysicalMaterial({
    color: 0x26486e,
    emissive: 0x0d2138,
    emissiveIntensity: 0.48,
    metalness: 0.24,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 1.0,
    envMapIntensity: 1.45,
  });

  const sapphireMatA = sapphireMat.clone();
  sapphireMatA.color = new THREE.Color(0x2c5680);

  const niobiumMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecf2,
    metalness: 0.92,
    roughness: 0.18,
    envMapIntensity: 1.35,
  });

  const aluMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5df,
    metalness: 0.88,
    roughness: 0.24,
    envMapIntensity: 1.3,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0be68,
    emissive: 0x3b2404,
    emissiveIntensity: 0.18,
    metalness: 0.94,
    roughness: 0.17,
    envMapIntensity: 1.55,
  });

  const copperGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd4964c,
    emissive: 0x2e1804,
    emissiveIntensity: 0.16,
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 1.42,
  });

  const cryoGlowMat = new THREE.MeshStandardMaterial({
    color: 0x8ad8f5,
    emissive: 0x79c8e5,
    emissiveIntensity: 1.85,
    metalness: 0.1,
    roughness: 0.15,
    transparent: true,
    opacity: 0.95,
  });

  const goldGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd78c,
    emissive: 0xf0be68,
    emissiveIntensity: 1.55,
    metalness: 0.2,
    roughness: 0.18,
    transparent: true,
    opacity: 0.95,
  });

  const lineAluMat = new THREE.LineBasicMaterial({
    color: 0xa8b2bc,
    transparent: true,
    opacity: 0.24,
  });

  const lineGoldMat = new THREE.LineBasicMaterial({
    color: 0xc7a36a,
    transparent: true,
    opacity: 0.5,
  });

  const lineCryoMat = new THREE.LineBasicMaterial({
    color: 0x79c8e5,
    transparent: true,
    opacity: 0.58,
  });

  // Root assembly
  const root = new THREE.Group();
  scene.add(root);

  // Precision datum rings at base
  const datumGroup = new THREE.Group();
  root.add(datumGroup);
  for (const r of [2.5, 3.65]) {
    const pts = new THREE.EllipseCurve(0, 0, r, r, 0, Math.PI * 2, false, 0)
      .getPoints(96)
      .map((p: any) => new THREE.Vector3(p.x, -1.65, p.y));
    datumGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineAluMat));
  }
  const tickPts: any[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const inner = i % 6 === 0 ? 2.28 : 2.4;
    tickPts.push(
      new THREE.Vector3(Math.cos(a) * inner, -1.65, Math.sin(a) * inner),
      new THREE.Vector3(Math.cos(a) * 2.55, -1.65, Math.sin(a) * 2.55)
    );
  }
  datumGroup.add(
    new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), lineGoldMat)
  );

  // ---------------------------------------------------------------------------
  // 1. Classical Tethered Pendulum (Ch 0: p 0.00 -> 0.24)
  // ---------------------------------------------------------------------------
  const pendulumGroup = new THREE.Group();
  root.add(pendulumGroup);

  // Precision arch gantry
  const baseBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.5), aluMat);
  baseBar.position.set(0, -1.42, 0);
  const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.15, 16), aluMat);
  pillarL.position.set(-1.12, 0.14, 0);
  const pillarR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.15, 16), aluMat);
  pillarR.position.set(1.12, 0.14, 0);
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.12, 0.22), aluMat);
  crossBeam.position.set(0, 1.66, 0);
  pendulumGroup.add(baseBar, pillarL, pillarR, crossBeam);

  // Pivot axle & bearing collar
  const pivotY = 1.5;
  const pivotAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 24), goldMat);
  pivotAxle.rotation.x = Math.PI / 2;
  pivotAxle.position.set(0, pivotY, 0);
  pendulumGroup.add(pivotAxle);

  // Swinging arm & turned gold pendulum bob
  const pendArm = new THREE.Group();
  pendArm.position.set(0, pivotY, 0);
  pendulumGroup.add(pendArm);

  const rodLen = 2.05;
  const pendRod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, rodLen, 14), niobiumMat);
  pendRod.position.y = -rodLen * 0.5;
  pendArm.add(pendRod);

  const pendBob = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 36), goldMat);
  pendBob.rotation.x = Math.PI / 2;
  pendBob.position.y = -rodLen;
  const bobRing = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.018, 12, 48), cryoGlowMat);
  bobRing.position.y = -rodLen;
  pendArm.add(pendBob, bobRing);

  // Helical torsion spring around pivot hub (visible right from landing)
  const torsionPts: any[] = [];
  const tTurns = 3.6;
  const tSegs = 96;
  for (let i = 0; i <= tSegs; i++) {
    const u = i / tSegs;
    const ang = u * tTurns * Math.PI * 2;
    const rad = lerp(0.14, 0.44, u);
    torsionPts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0.24));
  }
  const torsionSpring = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(torsionPts), 96, 0.022, 8, false),
    goldGlowMat
  );
  torsionSpring.position.set(0, pivotY, 0);
  pendulumGroup.add(torsionSpring);

  // Subtle angle-gauge arc below bob
  const gaugePts: any[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = lerp(-0.92, 0.92, i / 48);
    gaugePts.push(new THREE.Vector3(Math.sin(a) * rodLen, pivotY - Math.cos(a) * rodLen, -0.02));
  }
  pendulumGroup.add(
    new THREE.Line(new THREE.BufferGeometry().setFromPoints(gaugePts), lineCryoMat)
  );

  // Translucent cosine + parabola trough curve showing the restoring valley
  const troughPts: any[] = [];
  for (let i = 0; i <= 64; i++) {
    const x = lerp(-1.45, 1.45, i / 64);
    const phi = x * 2.2;
    const y = -1.16 + 0.14 * phi * phi - 0.22 * Math.cos(phi);
    troughPts.push(new THREE.Vector3(x, y, -0.32));
  }
  const troughCurve = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(troughPts), 72, 0.016, 8, false),
    goldGlowMat
  );
  pendulumGroup.add(troughCurve);

  // Anchor dummy for spring
  const springAnchor = new THREE.Object3D();
  springAnchor.position.set(0.32, pivotY + 0.2, 0.22);
  pendulumGroup.add(springAnchor);

  // ---------------------------------------------------------------------------
  // 2. Bilayer Flip-Chip Fluxonium Assembly (Ch 1–2, subtle ref in Ch 5)
  // ---------------------------------------------------------------------------
  const bilayerGroup = new THREE.Group();
  root.add(bilayerGroup);

  function buildFluxoniumChip(opts: { edgeMat: any; padAccentMat: any; isTop: boolean }) {
    const g = new THREE.Group();
    const dieGeo = new THREE.BoxGeometry(2.4, 0.13, 1.65);
    const die = new THREE.Mesh(dieGeo, opts.isTop ? sapphireMatA : sapphireMat);
    g.add(die);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(dieGeo), opts.edgeMat));

    // Subtle recessed pocket outline on the +y circuit face
    const pocketPts = [
      new THREE.Vector3(-1.0, 0.068, -0.62),
      new THREE.Vector3(1.0, 0.068, -0.62),
      new THREE.Vector3(1.0, 0.068, 0.62),
      new THREE.Vector3(-1.0, 0.068, 0.62),
      new THREE.Vector3(-1.0, 0.068, -0.62),
    ];
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pocketPts), opts.edgeMat));

    // Two niobium capacitor pads (running along x at z = +/-0.34)
    const padGeo = new THREE.BoxGeometry(1.48, 0.024, 0.24);
    const padNorth = new THREE.Mesh(padGeo, niobiumMat);
    padNorth.position.set(0, 0.078, -0.34);
    const padSouth = new THREE.Mesh(padGeo, niobiumMat);
    padSouth.position.set(0, 0.078, 0.34);
    g.add(padNorth, padSouth);

    // Small Josephson junction on +x side (x = +0.62)
    const jjLeadGeo = new THREE.BoxGeometry(0.036, 0.018, 0.56);
    const jjLead = new THREE.Mesh(jjLeadGeo, niobiumMat);
    jjLead.position.set(0.62, 0.082, 0);
    const jjBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.044, 0.11), opts.padAccentMat);
    jjBox.position.set(0.62, 0.095, 0);
    g.add(jjLead, jjBox);

    // Superinductor 14-junction curved array on -x side (x ~ -0.62)
    const arrayGroup = new THREE.Group();
    const nSeg = 14;
    const islandGeo = new THREE.BoxGeometry(0.06, 0.022, 0.036);
    const oxGeo = new THREE.BoxGeometry(0.062, 0.024, 0.012);
    const oxMat = opts.isTop ? cryoGlowMat : goldGlowMat;
    const curvePts: any[] = [];
    for (let i = 0; i < nSeg; i++) {
      const t = i / (nSeg - 1);
      const ang = lerp(-Math.PI * 0.44, Math.PI * 0.44, t);
      const px = -0.58 - Math.cos(ang) * 0.24;
      const pz = Math.sin(ang) * 0.32;
      const seg = new THREE.Mesh(islandGeo, niobiumMat);
      seg.position.set(px, 0.084, pz);
      seg.rotation.y = ang;
      const ox = new THREE.Mesh(oxGeo, oxMat);
      ox.position.z = 0.018;
      seg.add(ox);
      arrayGroup.add(seg);
      curvePts.push(new THREE.Vector3(px, 0.08, pz));
    }
    const leadTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.03), niobiumMat);
    leadTop.position.set(-0.66, 0.082, -0.32);
    const leadBot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.03), niobiumMat);
    leadBot.position.set(-0.66, 0.082, 0.32);
    arrayGroup.add(leadTop, leadBot);
    arrayGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts), 32, 0.01, 8, false),
        niobiumMat
      )
    );
    g.add(arrayGroup);

    // Loop-normal flux sense arrow & curl on the outer face
    const senseGroup = new THREE.Group();
    const senseColor = opts.isTop ? cryoGlowMat : goldGlowMat;
    const curlPts = new THREE.EllipseCurve(0, 0, 0.28, 0.22, 0.2, Math.PI * 1.75, false, 0)
      .getPoints(36)
      .map((p: any) => new THREE.Vector3(p.x, 0.24, p.y));
    const curl = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curlPts), 36, 0.013, 8, false),
      senseColor
    );
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 10), senseColor);
    shaft.position.y = 0.32;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 14), senseColor);
    cone.position.y = 0.54;
    senseGroup.add(curl, shaft, cone);
    if (opts.isTop) {
      // Point outward when Chip A is flipped upside down (so arrow points +y upward = +f)
      senseGroup.position.y = -0.14;
      senseGroup.rotation.z = Math.PI;
    } else {
      // Chip B arrow points -y downward = -f
      senseGroup.position.y = -0.14;
      senseGroup.rotation.z = Math.PI;
    }
    g.add(senseGroup);

    return { group: g, jjBox, arrayGroup, senseGroup };
  }

  // Chip B (bottom base, circuit faces +y upward)
  const chipB = buildFluxoniumChip({
    edgeMat: lineGoldMat,
    padAccentMat: goldGlowMat,
    isTop: false,
  });
  chipB.group.position.set(0, -0.78, 0);
  bilayerGroup.add(chipB.group);

  // Chip A (top chip; rotates Rx=pi & Ry=pi so circuit faces down AND rotated 180 deg)
  const chipA = buildFluxoniumChip({
    edgeMat: lineCryoMat,
    padAccentMat: cryoGlowMat,
    isTop: true,
  });
  chipA.group.position.set(0, 2.35, 0);
  bilayerGroup.add(chipA.group);

  // 4 Corner superconducting bump bonds spanning Chip B (-0.78) to Chip A (+0.78)
  const bumpGroup = new THREE.Group();
  bilayerGroup.add(bumpGroup);
  const bumpHeight = 1.44;
  const bumpPositions: [number, number][] = [
    [-1.08, -0.71],
    [1.08, -0.71],
    [-1.08, 0.71],
    [1.08, 0.71],
  ];
  const bumpCols: any[] = [];
  for (const [bx, bz] of bumpPositions) {
    const col = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, bumpHeight, 14),
      aluMat
    );
    const ringTop = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 20), goldMat);
    ringTop.rotation.x = Math.PI / 2;
    ringTop.position.y = bumpHeight * 0.46;
    const ringBot = ringTop.clone();
    ringBot.position.y = -bumpHeight * 0.46;
    col.add(shaft, ringTop, ringBot);
    col.position.set(bx, 0, bz);
    bumpGroup.add(col);
    bumpCols.push(col);
  }

  // Inter-chip coupling visuals: dashed alignment, capacitive wisps, helical mutual L
  const couplingGroup = new THREE.Group();
  bilayerGroup.add(couplingGroup);

  const alignDashMat = new THREE.LineDashedMaterial({
    color: 0xa8b2bc,
    dashSize: 0.09,
    gapSize: 0.07,
    transparent: true,
    opacity: 0.55,
  });
  const alignLeftGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.62, -0.7, 0),
    new THREE.Vector3(-0.62, 0.7, 0),
  ]);
  const alignLeft = new THREE.Line(alignLeftGeo, alignDashMat);
  alignLeft.computeLineDistances();

  const alignRightGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0.62, -0.7, 0),
    new THREE.Vector3(0.62, 0.7, 0),
  ]);
  const alignRight = new THREE.Line(alignRightGeo, alignDashMat);
  alignRight.computeLineDistances();
  couplingGroup.add(alignLeft, alignRight);

  // Capacitive field lines (J_cap) between facing capacitor pads
  const capWispMat = new THREE.LineBasicMaterial({
    color: 0x79c8e5,
    transparent: true,
    opacity: 0.72,
  });
  const capPts: any[] = [];
  for (const cx of [-0.36, -0.18, 0.18, 0.36]) {
    for (const cz of [-0.34, 0.34]) {
      capPts.push(new THREE.Vector3(cx, -0.66, cz), new THREE.Vector3(cx, 0.66, cz));
    }
  }
  const capWisps = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(capPts), capWispMat);
  couplingGroup.add(capWisps);

  // Central helical mutual-inductance linkage (J_ind < 0)
  const indPts: any[] = [];
  const indTurns = 7.5;
  for (let i = 0; i <= 120; i++) {
    const u = i / 120;
    const a = u * indTurns * Math.PI * 2;
    indPts.push(new THREE.Vector3(Math.cos(a) * 0.12, lerp(-0.64, 0.64, u), Math.sin(a) * 0.12));
  }
  const indHelix = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(indPts), 120, 0.015, 8, false),
    goldGlowMat
  );
  couplingGroup.add(indHelix);

  const couplingAnchor = new THREE.Object3D();
  couplingAnchor.position.set(0.18, 0.05, 0.34);
  couplingGroup.add(couplingAnchor);

  // Uniform vertical magnetic field arrows (B || z_hat, shared between Ch 1, Ch 2 & Ch 5)
  const bFieldGroup = new THREE.Group();
  root.add(bFieldGroup);
  const bArrowMat = new THREE.MeshStandardMaterial({
    color: 0x9ce2ff,
    emissive: 0x4ca8cf,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.55,
    metalness: 0.2,
    roughness: 0.25,
  });
  const bArrows: any[] = [];
  const bCoords: [number, number][] = [
    [-1.55, -0.55],
    [-1.55, 0.55],
    [1.55, -0.55],
    [1.55, 0.55],
    [0.0, -1.18],
    [0.0, 1.18],
  ];
  for (const [bx, bz] of bCoords) {
    const ag = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3.0, 8), bArrowMat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 12), bArrowMat);
    head.position.y = 1.54;
    const midHead = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 12), bArrowMat);
    midHead.position.y = 0.05;
    ag.add(shaft, head, midHead);
    ag.position.set(bx, 0.05, bz);
    bFieldGroup.add(ag);
    bArrows.push(ag);
  }

  // ---------------------------------------------------------------------------
  // 3. Coupled Twin Pendulums (Ch 3: p 0.50 -> 0.72)
  // ---------------------------------------------------------------------------
  const coupledGroup = new THREE.Group();
  root.add(coupledGroup);

  const cCrossbar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.22), aluMat);
  cCrossbar.position.set(0, 1.58, 0);
  const cPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.0, 12), aluMat);
  cPostL.position.set(-1.42, 0.12, 0);
  const cPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.0, 12), aluMat);
  cPostR.position.set(1.42, 0.12, 0);
  const cBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.42), aluMat);
  cBase.position.set(0, -1.36, 0);
  coupledGroup.add(cCrossbar, cPostL, cPostR, cBase);

  const cPivotY = 1.44;
  const cOffsetX = 0.76;
  const cRodLen = 2.02;
  const cAttachY = -1.04;

  function makeCoupledPendulum(xPos: number, bobMat: any, ringMat: any) {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, cPivotY, 0);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 18), goldMat);
    axle.rotation.x = Math.PI / 2;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, cRodLen, 12), niobiumMat);
    rod.position.y = -cRodLen * 0.5;
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 32), bobMat);
    bob.rotation.x = Math.PI / 2;
    bob.position.y = -cRodLen;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.016, 10, 40), ringMat);
    ring.position.y = -cRodLen;
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.1, 14), aluMat);
    clamp.position.y = cAttachY;
    pivot.add(axle, rod, bob, ring, clamp);
    return { pivot, clamp };
  }

  const pendA = makeCoupledPendulum(-cOffsetX, goldMat, cryoGlowMat);
  const pendB = makeCoupledPendulum(cOffsetX, copperGoldMat, goldGlowMat);
  coupledGroup.add(pendA.pivot, pendB.pivot);

  // Deforming horizontal coupling spring built as a unit-length helix scaled & oriented live
  const springCoilPts: any[] = [];
  const cTurns = 9;
  for (let i = 0; i <= 140; i++) {
    const u = i / 140;
    const ang = u * cTurns * Math.PI * 2;
    const env = Math.min(1, Math.min(u, 1 - u) * 8);
    springCoilPts.push(
      new THREE.Vector3(u - 0.5, Math.sin(ang) * 0.085 * env, Math.cos(ang) * 0.085 * env)
    );
  }
  const cSpringMat = new THREE.MeshStandardMaterial({
    color: 0xf0be68,
    emissive: 0xc7a36a,
    emissiveIntensity: 0.7,
    metalness: 0.8,
    roughness: 0.2,
  });
  const cSpringMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springCoilPts), 140, 0.015, 8, false),
    cSpringMat
  );
  coupledGroup.add(cSpringMesh);

  // Opposing horizontal magnetic push arrows (f_A = +f pushes right, f_B = -f pushes left)
  function makePushArrow(dirX: number, mat: any) {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 10), mat);
    shaft.rotation.z = Math.PI / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 14), mat);
    cone.rotation.z = dirX > 0 ? -Math.PI / 2 : Math.PI / 2;
    cone.position.x = dirX * 0.24;
    g.add(shaft, cone);
    return g;
  }
  const pushArrowA = makePushArrow(1, cryoGlowMat);
  const pushArrowB = makePushArrow(-1, goldGlowMat);
  coupledGroup.add(pushArrowA, pushArrowB);

  const modeAnchorSigma = new THREE.Object3D();
  modeAnchorSigma.position.set(0, 0.56, 0.2);
  const modeAnchorDelta = new THREE.Object3D();
  modeAnchorDelta.position.set(0.76, -0.72, 0.2);
  coupledGroup.add(modeAnchorSigma, modeAnchorDelta);

  // ---------------------------------------------------------------------------
  // 4. Exact 3D Bilayer Potential Bowl + Draped Mode Cuts + Bound Doublet (Ch 4–5)
  // ---------------------------------------------------------------------------
  const landscapeGroup = new THREE.Group();
  landscapeGroup.position.set(-0.25, -0.35, 0);
  // YXZ order keeps left/right drag spinning around the vertical energy axis
  // and top/bottom drag tilting toward/away regardless of current yaw angle.
  landscapeGroup.rotation.order = "YXZ";
  root.add(landscapeGroup);

  // Exact polar elliptical bowl covering the 4-well clover hierarchy cleanly
  const N_R = 38;
  const N_TH = 96;
  const R_U = 6.85; // common axis extent (rad) — softer EL_Sigma = 0.58
  const R_V = 6.05; // differential axis extent (rad) — stiffer EL_Delta = 1.18
  const UV_SCALE = 3.15;

  const vertCount = (N_R + 1) * (N_TH + 1);
  const bowlPositions = new Float32Array(vertCount * 3);
  const bowlColors = new Float32Array(vertCount * 3);
  const bowlU = new Float32Array(vertCount);
  const bowlV = new Float32Array(vertCount);
  const bowlIndices: number[] = [];

  for (let ir = 0; ir <= N_R; ir++) {
    const r = ir / N_R;
    for (let it = 0; it <= N_TH; it++) {
      const th = (it / N_TH) * Math.PI * 2;
      const u = r * R_U * Math.cos(th);
      const v = r * R_V * Math.sin(th);
      const idx = ir * (N_TH + 1) + it;
      bowlU[idx] = u;
      bowlV[idx] = v;
      bowlPositions[idx * 3] = u / UV_SCALE;
      bowlPositions[idx * 3 + 1] = 0;
      bowlPositions[idx * 3 + 2] = v / UV_SCALE;
    }
  }
  for (let ir = 0; ir < N_R; ir++) {
    for (let it = 0; it < N_TH; it++) {
      const a = ir * (N_TH + 1) + it;
      const b = a + 1;
      const c = (ir + 1) * (N_TH + 1) + it;
      const d = c + 1;
      bowlIndices.push(a, c, b, b, c, d);
    }
  }

  const surfGeo = new THREE.BufferGeometry();
  surfGeo.setAttribute("position", new THREE.BufferAttribute(bowlPositions, 3));
  surfGeo.setAttribute("color", new THREE.BufferAttribute(bowlColors, 3));
  surfGeo.setIndex(bowlIndices);
  const surfPos = surfGeo.attributes.position;

  const surfMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.24,
    roughness: 0.28,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8,
  });
  const surfMesh = new THREE.Mesh(surfGeo, surfMat);
  landscapeGroup.add(surfMesh);

  const wireGeo = surfGeo.clone();
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0xa8b2bc,
    wireframe: true,
    transparent: true,
    opacity: 0.09,
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  wireMesh.position.y = 0.008;
  landscapeGroup.add(wireMesh);

  // Energy-mapped color ramp (GHz):
  // -10.3 deep sapphire -> -5.5 cryo blue -> +3.9 steel -> +15.6 burnished gold
  const colCommWell = new THREE.Color(0x0e233d);
  const colDiffWell = new THREE.Color(0x1f5178);
  const colSaddle = new THREE.Color(0x52728a);
  const colBarrier = new THREE.Color(0xd4a259);
  const tmpColor = new THREE.Color();

  // Surface-draped mode cut curves (replace straight stabbing rods)
  const N_CUT = 96;
  const cutSigmaPositions = new Float32Array((N_CUT + 1) * 3);
  const cutSigmaGeo = new THREE.BufferGeometry();
  cutSigmaGeo.setAttribute("position", new THREE.BufferAttribute(cutSigmaPositions, 3));
  const cutSigmaLine = new THREE.Line(
    cutSigmaGeo,
    new THREE.LineBasicMaterial({ color: 0xf0be68, transparent: true, opacity: 0.96 })
  );
  cutSigmaLine.renderOrder = 3;

  const cutDeltaPositions = new Float32Array((N_CUT + 1) * 3);
  const cutDeltaGeo = new THREE.BufferGeometry();
  cutDeltaGeo.setAttribute("position", new THREE.BufferAttribute(cutDeltaPositions, 3));
  const cutDeltaLine = new THREE.Line(
    cutDeltaGeo,
    new THREE.LineBasicMaterial({ color: 0x79c8e5, transparent: true, opacity: 0.96 })
  );
  cutDeltaLine.renderOrder = 3;
  landscapeGroup.add(cutSigmaLine, cutDeltaLine);

  // Exact common-well minimum (u = ±4.134 rad) and wf_cache peak (±4.012 rad)
  const U_MIN = 4.134;
  const valleyX = U_MIN / UV_SCALE;
  const U_PK = 4.012;
  const wfPeakX = U_PK / UV_SCALE;
  const wfSigma = 1.22 / UV_SCALE;

  // Valley markers |L> and |R> seated on the true floor of the two deepest common wells
  const wellRingL = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 12, 36), goldGlowMat);
  wellRingL.rotation.x = Math.PI / 2;
  wellRingL.renderOrder = 2;
  const wellRingR = wellRingL.clone();
  landscapeGroup.add(wellRingL, wellRingR);

  const yWellHalf = potentialToY(bilayerPotentialRaw(U_MIN, 0, 0.5));
  let lastFVal = -999;

  function updatePotentialSurface(fVal: number) {
    if (Math.abs(fVal - lastFVal) < 0.0001) return;
    lastFVal = fVal;
    const posArr = surfPos.array;
    const wireArr = wireGeo.attributes.position.array;

    for (let i = 0; i < vertCount; i++) {
      const ix = i * 3;
      const raw = bilayerPotentialRaw(bowlU[i], bowlV[i], fVal);
      const h = potentialToY(raw);
      posArr[ix + 1] = h;
      wireArr[ix + 1] = h;

      if (raw <= -5.5) {
        tmpColor.copy(colCommWell).lerp(colDiffWell, clamp01((raw + 10.3) / 4.8));
      } else if (raw <= 3.9) {
        tmpColor.copy(colDiffWell).lerp(colSaddle, clamp01((raw + 5.5) / 9.4));
      } else {
        tmpColor.copy(colSaddle).lerp(colBarrier, clamp01((raw - 3.9) / 11.7));
      }
      bowlColors[ix] = tmpColor.r;
      bowlColors[ix + 1] = tmpColor.g;
      bowlColors[ix + 2] = tmpColor.b;
    }

    surfPos.needsUpdate = true;
    wireGeo.attributes.position.needsUpdate = true;
    surfGeo.attributes.color.needsUpdate = true;
    surfGeo.computeVertexNormals();

    // Update surface-draped 1D mode cuts (common: gold, v=0; differential: cryo, u=0)
    for (let i = 0; i <= N_CUT; i++) {
      const s = (i / N_CUT) * 2 - 1;
      const u = s * R_U;
      const v = s * R_V;
      const ix = i * 3;

      cutSigmaPositions[ix] = u / UV_SCALE;
      cutSigmaPositions[ix + 1] = potentialToY(bilayerPotentialRaw(u, 0, fVal)) + 0.025;
      cutSigmaPositions[ix + 2] = 0;

      cutDeltaPositions[ix] = 0;
      cutDeltaPositions[ix + 1] = potentialToY(bilayerPotentialRaw(0, v, fVal)) + 0.025;
      cutDeltaPositions[ix + 2] = v / UV_SCALE;
    }
    cutSigmaGeo.attributes.position.needsUpdate = true;
    cutDeltaGeo.attributes.position.needsUpdate = true;

    // Keep valley floor rings seated exactly inside the two symmetric common wells
    const yWell = potentialToY(bilayerPotentialRaw(U_MIN, 0, fVal)) + 0.03;
    wellRingL.position.set(-valleyX, yWell, 0);
    wellRingR.position.set(valleyX, yWell, 0);
  }
  updatePotentialSurface(0.5);

  // Bound Quantum Wavefunctions along the common axis (v = 0), inside the bowl
  const wfGroup = new THREE.Group();
  landscapeGroup.add(wfGroup);

  function buildWavefunctionRibbon(
    sign: 1 | -1,
    baseY: number,
    amp: number,
    mat: any,
    fillColor: number
  ) {
    const g = new THREE.Group();
    const pts: any[] = [];
    const samples = 112;
    const xMax = wfPeakX + 1.15 * wfSigma; // stay cleanly inside the steep outer well walls
    const bridgeAmp = sign === 1 ? 0.048 * amp : 0.0;
    const verts: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const x = lerp(-xMax, xMax, i / samples);
      const lobeL = Math.exp(-Math.pow(x + wfPeakX, 2) / (2 * wfSigma * wfSigma));
      const lobeR = Math.exp(-Math.pow(x - wfPeakX, 2) / (2 * wfSigma * wfSigma));
      const bridge = bridgeAmp * Math.exp(-Math.pow(x, 2) / (2 * 0.55 * 0.55));
      const psi = (lobeL + sign * lobeR) * amp + bridge;
      const yTop = baseY + psi;
      pts.push(new THREE.Vector3(x, yTop, 0));

      verts.push(x, baseY, 0, x, yTop, 0);
      if (i < samples) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 112, 0.022, 10, false), mat);
    tube.renderOrder = 2;
    const fillGeo = new THREE.BufferGeometry();
    fillGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    fillGeo.setIndex(indices);
    fillGeo.computeVertexNormals();
    const fillMat = new THREE.MeshBasicMaterial({
      color: fillColor,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
    });
    const ribbon = new THREE.Mesh(fillGeo, fillMat);
    const baseline = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-xMax, baseY, 0),
        new THREE.Vector3(xMax, baseY, 0),
      ]),
      sign === 1 ? lineCryoMat : lineGoldMat
    );
    g.add(ribbon, tube, baseline);
    return g;
  }

  // Bound levels sit well below the +0.641 central barrier peak!
  const wf0BaseY = -0.18;
  const wf1BaseY = 0.12;
  const wf0 = buildWavefunctionRibbon(1, wf0BaseY, 0.42, cryoGlowMat, 0x79c8e5);
  const wf1 = buildWavefunctionRibbon(-1, wf1BaseY, 0.38, goldGlowMat, 0xf0be68);
  // Central node ring on antisymmetric |1_L> showing exact zero amplitude at phi_Sigma = 0
  const nodeRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 10, 24), goldGlowMat);
  nodeRing.position.set(0, wf1BaseY, 0);
  nodeRing.renderOrder = 2;
  wf1.add(nodeRing);
  wfGroup.add(wf0, wf1);

  // Tunneling quanta beads gliding horizontally through the central barrier between ±uPk
  const tunnelBeads: any[] = [];
  const beadGeo = new THREE.SphereGeometry(0.042, 14, 14);
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(beadGeo, i % 2 === 0 ? cryoGlowMat : goldGlowMat);
    b.renderOrder = 2;
    wfGroup.add(b);
    tunnelBeads.push(b);
  }

  // ---------------------------------------------------------------------------
  // 5. Minimalist 3D Energy-Level Bars (Ch 5: p 0.84 -> 1.00 — NOT a 2D plot)
  // ---------------------------------------------------------------------------
  const levelsGroup = new THREE.Group();
  levelsGroup.position.set(1.92, -0.25, 0.35);
  root.add(levelsGroup);

  const barGeo = new THREE.BoxGeometry(0.84, 0.095, 0.16);
  const bar0 = new THREE.Mesh(barGeo, cryoGlowMat);
  bar0.position.set(0, 0.0, 0);
  const bar1 = new THREE.Mesh(barGeo, goldGlowMat);
  bar1.position.set(0, 0.28, 0);
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.095, 0.16), aluMat);
  bar2.position.set(0, 1.85, 0);

  // Vertical glass spine & flat logical spacing bracket
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 2.35, 8),
    new THREE.MeshBasicMaterial({ color: 0xa8b2bc, transparent: true, opacity: 0.4 })
  );
  spine.position.set(-0.5, 0.98, 0);

  const gapLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.5, 0.32, 0),
      new THREE.Vector3(0.5, 1.8, 0),
    ]),
    lineAluMat
  );
  const bracketPts = [
    new THREE.Vector3(0.48, 0.0, 0),
    new THREE.Vector3(0.64, 0.0, 0),
    new THREE.Vector3(0.64, 0.28, 0),
    new THREE.Vector3(0.48, 0.28, 0),
  ];
  const doubletBracket = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(bracketPts),
    lineGoldMat
  );
  levelsGroup.add(bar0, bar1, bar2, spine, gapLine, doubletBracket);

  const lvlDoubletAnchor = new THREE.Object3D();
  lvlDoubletAnchor.position.set(0.66, 0.14, 0);
  const lvlGapAnchor = new THREE.Object3D();
  lvlGapAnchor.position.set(0.52, 1.06, 0);
  levelsGroup.add(lvlDoubletAnchor, lvlGapAnchor);

  // ---------------------------------------------------------------------------
  // Projected CAD Callout Anchors (max 3–4 per chapter)
  // ---------------------------------------------------------------------------
  const anchors: AnchorDef[] = [
    {
      id: "pend-bob",
      label: "PENDULUM BOB",
      detail: "Restoring cosine gravity",
      target: pendBob,
      localOffset: new THREE.Vector3(0.32, 0.0, 0.08),
      start: 0.0,
      end: 0.2,
    },
    {
      id: "pend-spring",
      label: "TORSION SPRING",
      detail: "Parabolic pull (E_L)",
      target: springAnchor,
      localOffset: new THREE.Vector3(0, 0, 0),
      start: 0.05,
      end: 0.21,
    },
    {
      id: "chip-b",
      label: "FLUXONIUM LOOP",
      detail: "Chip B · Base substrate",
      target: chipB.group,
      localOffset: new THREE.Vector3(1.18, 0.1, 0.72),
      start: 0.18,
      end: 0.51,
    },
    {
      id: "jj-b",
      label: "SMALL JUNCTION (E_J)",
      detail: "Al / AlOₓ / Al tunnel barrier",
      target: chipB.jjBox,
      localOffset: new THREE.Vector3(0.18, 0.14, 0),
      start: 0.19,
      end: 0.36,
    },
    {
      id: "ind-b",
      label: "SUPERINDUCTOR (E_L)",
      detail: "JJ array · High inductance",
      target: chipB.arrayGroup,
      localOffset: new THREE.Vector3(-0.78, 0.18, 0.1),
      start: 0.2,
      end: 0.37,
    },
    {
      id: "chip-a",
      label: "CHIP A (FLIPPED 180°)",
      detail: "Opposite pickup · f_A = +f",
      target: chipA.group,
      localOffset: new THREE.Vector3(-1.12, -0.1, 0.65),
      start: 0.38,
      end: 0.52,
    },
    {
      id: "coupling",
      label: "J_cap & J_ind",
      detail: "Facing pads + mutual loop",
      target: couplingAnchor,
      localOffset: new THREE.Vector3(0, 0, 0),
      start: 0.42,
      end: 0.53,
    },
    {
      id: "mode-sigma",
      label: "COMMON MODE φ_Σ",
      detail: "In phase · Flux cancels",
      target: modeAnchorSigma,
      localOffset: new THREE.Vector3(0, 0, 0),
      start: 0.52,
      end: 0.62,
    },
    {
      id: "mode-delta",
      label: "DIFFERENTIAL φ_Δ",
      detail: "Out of phase · Carries f",
      target: modeAnchorDelta,
      localOffset: new THREE.Vector3(0, 0, 0),
      start: 0.61,
      end: 0.71,
    },
    {
      id: "valley-l",
      label: "VALLEY |L⟩",
      detail: "Same-sign well (−10.3 GHz)",
      target: wellRingL,
      localOffset: new THREE.Vector3(-0.18, 0.14, 0.18),
      start: 0.69,
      end: 0.85,
    },
    {
      id: "valley-r",
      label: "VALLEY |R⟩",
      detail: "Mirror well (−10.3 GHz)",
      target: wellRingR,
      localOffset: new THREE.Vector3(0.18, 0.14, 0.18),
      start: 0.69,
      end: 0.85,
    },
    {
      id: "wf-0",
      label: "EVEN |0_L⟩ (+, +)",
      detail: "Symmetric tunneling state",
      target: wf0,
      localOffset: new THREE.Vector3(-wfPeakX, wf0BaseY + 0.48, 0),
      start: 0.71,
      end: 0.85,
    },
    {
      id: "wf-1",
      label: "ODD |1_L⟩ (+, −)",
      detail: "Antisymmetric · Node at 0",
      target: wf1,
      localOffset: new THREE.Vector3(wfPeakX * 0.85, wf1BaseY + 0.44, 0),
      start: 0.72,
      end: 0.85,
    },
    {
      id: "flat-gap",
      label: "EXCITATION GAP",
      detail: "Higher state |2⟩ sways",
      target: lvlGapAnchor,
      localOffset: new THREE.Vector3(0, 0, 0),
      start: 0.86,
      end: 1.05,
    },
    {
      id: "flat-doublet",
      label: "FLAT LOGICAL SPACING",
      detail: "Doublet stays level",
      target: lvlDoubletAnchor,
      localOffset: new THREE.Vector3(0, 0, 0),
      start: 0.85,
      end: 1.05,
    },
  ];

  // Camera keyframes — pulled back so the entire model & 3D level bars stay
  // cleanly framed inside the right-hand corridor on desktop laptops & wide monitors.
  const camKeys = [
    { t: 0.0, pos: new THREE.Vector3(1.85, 1.25, 8.2), look: new THREE.Vector3(0.0, 0.05, 0.0) },
    { t: 0.22, pos: new THREE.Vector3(2.8, 2.45, 6.2), look: new THREE.Vector3(0.0, -0.58, 0.0) },
    { t: 0.4, pos: new THREE.Vector3(3.6, 1.55, 7.6), look: new THREE.Vector3(0.0, 0.0, 0.0) },
    { t: 0.57, pos: new THREE.Vector3(1.6, 1.1, 8.6), look: new THREE.Vector3(0.0, 0.08, 0.0) },
    { t: 0.75, pos: new THREE.Vector3(2.1, 4.45, 7.2), look: new THREE.Vector3(0.0, 0.05, 0.0) },
    { t: 0.92, pos: new THREE.Vector3(1.85, 3.85, 8.95), look: new THREE.Vector3(0.18, 0.15, 0.0) },
    { t: 1.0, pos: new THREE.Vector3(1.85, 3.85, 8.95), look: new THREE.Vector3(0.18, 0.15, 0.0) },
  ];

  let targetProgress = 0;
  let currentProgress = 0;
  let pointerX = 0;
  let pointerY = 0;
  let smoothPX = 0;
  let smoothPY = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let smoothYaw = 0;
  let smoothPitch = 0;

  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const unitX = new THREE.Vector3(1, 0, 0);

  function setSize(width: number, height: number) {
    renderer.setSize(width, height, false);
    camera.aspect = Math.max(width, 1) / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  function setProgress(p: number) {
    targetProgress = clamp01(p);
  }

  function setPointer(x: number, y: number) {
    pointerX = Math.max(-1, Math.min(1, x));
    pointerY = Math.max(-1, Math.min(1, y));
  }

  function addOrbit(dYaw: number, dPitch: number) {
    targetYaw += dYaw;
    targetPitch = Math.max(-0.85, Math.min(1.05, targetPitch + dPitch));
  }

  function resetOrbit() {
    targetYaw = 0;
    targetPitch = 0;
  }

  function isOrbitActive(): boolean {
    return currentProgress >= 0.65 && landscapeGroup.visible;
  }

  function updateScene(p: number, timeSec: number) {
    // 1. Classical pendulum (p: 0.00 -> 0.19)
    const pendOut = smooth(0.12, 0.19, p);
    const pendVis = 1 - pendOut;
    pendulumGroup.visible = pendVis > 0.01;
    if (pendulumGroup.visible) {
      pendulumGroup.position.y = lerp(0, 2.1, pendOut);
      pendulumGroup.scale.setScalar(Math.max(0.001, lerp(0.95, 0.7, pendOut)));
      const theta = 0.58 * Math.sin(timeSec * 2.1);
      pendArm.rotation.z = theta;
      const springIn = lerp(0.88, 1.0, easeOutCubic(smooth(0.0, 0.1, p)));
      torsionSpring.visible = true;
      torsionSpring.scale.setScalar(springIn);
      torsionSpring.rotation.z = theta * 0.55;
      troughCurve.scale.set(1, springIn, 1);
    }

    // 2. Bilayer flip-chip stack (Chip B emerges 0.14 -> 0.26, Chip A flips 0.30 -> 0.45)
    const biIn = easeOutCubic(smooth(0.14, 0.25, p));
    const biMidOut = smooth(0.47, 0.53, p);
    const biVis = biIn * (1 - biMidOut);
    bilayerGroup.visible = biVis > 0.01;
    if (bilayerGroup.visible) {
      bilayerGroup.scale.setScalar(Math.max(0.001, lerp(0.84, 1.0, biIn) * lerp(1.0, 0.85, biMidOut)));
      bilayerGroup.position.y = lerp(-0.55, 0.0, biIn) + lerp(0.0, 1.8, biMidOut);

      // Chip A descends, flips face-down (Rx=pi), and rotates 180 deg in-plane (Ry=pi)
      const flipT = easeOutCubic(smooth(0.29, 0.44, p));
      chipA.group.visible = p > 0.26;
      chipA.group.position.y = lerp(2.55, 0.78, flipT);
      chipA.group.rotation.x = lerp(0, Math.PI, flipT);
      chipA.group.rotation.y = lerp(0, Math.PI, flipT);

      const bumpT = easeOutCubic(smooth(0.36, 0.46, p));
      bumpGroup.visible = bumpT > 0.01;
      bumpCols.forEach((col) => {
        col.scale.set(1, Math.max(0.001, bumpT), 1);
      });

      const coupT = easeOutCubic(smooth(0.39, 0.48, p));
      couplingGroup.visible = coupT > 0.01;
      couplingGroup.scale.set(1, Math.max(0.001, coupT), 1);
      indHelix.rotation.y = timeSec * 0.5;
      capWispMat.opacity = (0.42 + 0.3 * Math.sin(timeSec * 3.2)) * coupT;
    }

    // 3. Uniform vertical B-field arrows (Ch 1–2 AND Ch 5 finale)
    const bCh12 = smooth(0.2, 0.29, p) * (1 - smooth(0.47, 0.52, p));
    const bFinale = smooth(0.83, 0.9, p);
    const bVis = Math.max(bCh12, bFinale);
    bFieldGroup.visible = bVis > 0.01;
    let driftF = 0.5;
    if (bFieldGroup.visible) {
      const driftActive = smooth(0.84, 0.91, p);
      driftF = 0.5 + 0.085 * driftActive * Math.sin(timeSec * 1.35);
      const bShift = driftActive * Math.sin(timeSec * 1.35);
      bArrowMat.opacity = (0.38 + 0.25 * Math.abs(bShift)) * bVis;
      bArrowMat.emissiveIntensity = 0.65 + 0.9 * driftActive * (0.5 + 0.5 * Math.sin(timeSec * 2.1));
      bArrows.forEach((ag, i) => {
        const yOff = ((timeSec * 0.35 + i * 0.2) % 0.6) - 0.3;
        ag.position.y = lerp(0.05, 0.35, bFinale) + yOff * 0.55 + bShift * 0.16;
        ag.scale.set(1, Math.max(0.001, bVis), 1);
      });
    }

    // 4. Coupled twin pendulums (Ch 3: p 0.49 -> 0.66)
    const cpIn = easeOutCubic(smooth(0.49, 0.54, p));
    const cpOut = smooth(0.62, 0.67, p);
    const cpVis = cpIn * (1 - cpOut);
    coupledGroup.visible = cpVis > 0.01;
    if (coupledGroup.visible) {
      coupledGroup.position.y = lerp(-1.2, 0.0, cpIn) + lerp(0.0, 2.3, cpOut);
      coupledGroup.scale.setScalar(Math.max(0.001, lerp(0.84, 0.92, cpIn) * lerp(1.0, 0.72, cpOut)));

      // Crossfade from common mode (in-phase) to differential mode (anti-phase)
      const diffBlend = smooth(0.56, 0.61, p);
      const wCommon = 2.0;
      const wDiff = 3.1;
      const amp = 0.42;
      const thetaCommon = amp * Math.sin(timeSec * wCommon);
      const thetaDiff = amp * Math.sin(timeSec * wDiff);
      const thA = lerp(thetaCommon, thetaDiff, diffBlend);
      const thB = lerp(thetaCommon, -thetaDiff, diffBlend);
      pendA.pivot.rotation.z = thA;
      pendB.pivot.rotation.z = thB;

      // Update deforming helical coupling spring between attachment points
      tmpA.set(-cOffsetX - Math.sin(thA) * cAttachY, cPivotY + Math.cos(thA) * cAttachY, 0);
      tmpB.set(cOffsetX - Math.sin(thB) * cAttachY, cPivotY + Math.cos(thB) * cAttachY, 0);
      const dist = tmpA.distanceTo(tmpB);
      cSpringMesh.position.copy(tmpA).add(tmpB).multiplyScalar(0.5);
      tmpDir.copy(tmpB).sub(tmpA).normalize();
      cSpringMesh.quaternion.setFromUnitVectors(unitX, tmpDir);
      cSpringMesh.scale.set(Math.max(0.1, dist), 1, 1);

      // Spring glows gold when relaxed (common) and cryo-blue when stretched (differential)
      cSpringMat.color.setHex(diffBlend < 0.5 ? 0xf0be68 : 0x79c8e5);
      cSpringMat.emissive.setHex(diffBlend < 0.5 ? 0xc7a36a : 0x4aa8d1);
      cSpringMat.emissiveIntensity = 0.55 + Math.abs(dist - 2 * cOffsetX) * 1.6;

      // Opposing horizontal push arrows (cancel in common mode, drive differential mode)
      const pulsePush = 0.5 + 0.5 * Math.sin(timeSec * 2.6);
      pushArrowA.position.set(tmpA.x - 0.54 + pulsePush * 0.08, tmpA.y - 0.62, 0.22);
      pushArrowB.position.set(tmpB.x + 0.54 - pulsePush * 0.08, tmpB.y - 0.62, 0.22);
    }

    // 5. 3D Bilayer Potential Landscape + Quantum Tunnel Doublet (Ch 4–5: p 0.66 -> 1.00)
    const lsIn = easeOutCubic(smooth(0.65, 0.74, p));
    landscapeGroup.visible = lsIn > 0.01;
    if (landscapeGroup.visible) {
      const finShift = smooth(0.83, 0.91, p);
      landscapeGroup.scale.setScalar(Math.max(0.001, lerp(0.82, 0.92, lsIn) * lerp(1.0, 0.84, finShift)));
      landscapeGroup.position.y = lerp(-1.45, -0.35, lsIn);
      landscapeGroup.position.x = lerp(0.0, -0.62, finShift);

      updatePotentialSurface(driftF);

      const wfIn = easeOutCubic(smooth(0.69, 0.78, p));
      wfGroup.visible = wfIn > 0.01;
      wfGroup.scale.set(1, Math.max(0.001, wfIn), 1);
      // Track the exact symmetric common-well floor shift during uniform flux drift (zero tilt)
      const wellFloorShift = potentialToY(bilayerPotentialRaw(U_MIN, 0, driftF)) - yWellHalf;
      wfGroup.position.y = wellFloorShift + 0.015 * Math.sin(timeSec * 1.8);

      // Tunneling quanta beads gliding horizontally through the barrier between ±uPk
      tunnelBeads.forEach((b, i) => {
        const phase = timeSec * 1.1 + i * (Math.PI / 3);
        const xPos = Math.sin(phase) * wfPeakX;
        const isUpper = i % 2 === 1;
        b.position.set(xPos, isUpper ? wf1BaseY : wf0BaseY, 0);
        b.scale.setScalar(0.75 + 0.3 * Math.abs(Math.cos(phase)));
      });
    }

    // 6. 3D Energy-Level Bars (Ch 5 finale: p 0.83 -> 1.00)
    const lvIn = easeOutCubic(smooth(0.82, 0.9, p));
    levelsGroup.visible = lvIn > 0.01;
    if (levelsGroup.visible) {
      levelsGroup.position.y = lerp(-1.1, -0.25, lvIn);
      levelsGroup.scale.setScalar(Math.max(0.001, lerp(0.84, 1.0, lvIn)));
      // Live drift demo: |2> sways with the differential push, while |0_L> and |1_L> stay calm & level!
      const sway = smooth(0.84, 0.91, p) * Math.sin(timeSec * 1.35);
      bar2.position.y = 1.85 + sway * 0.28;
      bar2.rotation.z = sway * 0.08;
      // Tiny identical second-order breathing for both logical bars (spacing stays flat!)
      const commonBreath = Math.pow(sway, 2) * 0.025;
      bar0.position.y = commonBreath;
      bar1.position.y = 0.28 + commonBreath;
      doubletBracket.position.y = commonBreath;
    }

    // Apply interactive orbit rotation (bowl, cuts, rings, wavefunctions, beads & callouts)
    if (p < 0.6) {
      targetYaw = lerp(targetYaw, 0, 0.08);
      targetPitch = lerp(targetPitch, 0, 0.08);
    }
    smoothYaw = lerp(smoothYaw, targetYaw, 0.14);
    smoothPitch = lerp(smoothPitch, targetPitch, 0.14);
    landscapeGroup.rotation.y = smoothYaw;
    landscapeGroup.rotation.x = smoothPitch;

    // Attenuate subtle ambient root sway when the user has orbited the potential
    const orbitMag = clamp01(Math.hypot(smoothYaw, smoothPitch) / 0.35);
    const swayScale = 1 - orbitMag;
    root.rotation.y = (Math.sin(timeSec * 0.22) * 0.06 + smoothPX * 0.16) * swayScale;
    root.rotation.x = smoothPY * 0.045 * swayScale;

    // Camera interpolation
    let segIdx = 0;
    for (let i = 0; i < camKeys.length - 1; i++) {
      if (p >= camKeys[i].t) segIdx = i;
    }
    const a = camKeys[segIdx];
    const b = camKeys[Math.min(segIdx + 1, camKeys.length - 1)];
    const segSpan = Math.max(0.0001, b.t - a.t);
    const segT = smooth(0, 1, (p - a.t) / segSpan);

    lerpVec3(tmpPos, a.pos, b.pos, segT);
    lerpVec3(tmpLook, a.look, b.look, segT);

    // Shift look target left on wide desktop viewports so models sit cleanly in the right corridor
    const wideBias = camera.aspect > 1.05 ? -1.42 : 0.0;
    camera.position.set(tmpPos.x + smoothPX * 0.22, tmpPos.y - smoothPY * 0.14, tmpPos.z);
    camera.lookAt(tmpLook.x + wideBias, tmpLook.y, tmpLook.z);
  }

  function computeAnchors(p: number): CalloutAnchor[] {
    scene.updateMatrixWorld(true);
    return anchors.map((def) => {
      const fadeIn = smooth(def.start, def.start + 0.04, p);
      const fadeOut = 1 - smooth(def.end - 0.04, def.end, p);
      const opacity = clamp01(fadeIn * fadeOut);
      if (opacity < 0.02 || !def.target.visible) {
        return {
          id: def.id,
          label: def.label,
          detail: def.detail,
          x: 0.5,
          y: 0.5,
          visible: false,
          opacity: 0,
        };
      }
      tmpProj.copy(def.localOffset);
      def.target.localToWorld(tmpProj);
      tmpProj.project(camera);
      const x = (tmpProj.x + 1) * 0.5;
      const y = (1 - tmpProj.y) * 0.5;
      const inFront = tmpProj.z > -1 && tmpProj.z < 1 && x > 0.04 && x < 0.96 && y > 0.08 && y < 0.92;
      return {
        id: def.id,
        label: def.label,
        detail: def.detail,
        x,
        y,
        visible: inFront,
        opacity,
      };
    });
  }

  function render(timeSec: number): CalloutAnchor[] {
    currentProgress = lerp(currentProgress, targetProgress, 0.09);
    smoothPX = lerp(smoothPX, pointerX, 0.06);
    smoothPY = lerp(smoothPY, pointerY, 0.06);

    updateScene(currentProgress, timeSec);
    renderer.render(scene, camera);
    return computeAnchors(currentProgress);
  }

  function dispose() {
    envTarget.dispose();
    renderer.dispose();
    scene.traverse((obj: any) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.LineSegments ||
        obj instanceof THREE.LineLoop
      ) {
        obj.geometry?.dispose?.();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m: any) => m?.dispose?.());
      }
    });
    canvas.remove();
  }

  return {
    setSize,
    setProgress,
    setPointer,
    addOrbit,
    resetOrbit,
    isOrbitActive,
    render,
    dispose,
    canvas,
  };
}
