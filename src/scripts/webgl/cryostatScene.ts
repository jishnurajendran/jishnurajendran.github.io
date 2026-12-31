/**
 * Procedural 3D Quantum Computer Assembly + Dilution Refrigerator Descent.
 *
 * Dynamically imported ONLY when the home page initializes WebGL so Three.js
 * stays out of initial page bundles on secondary routes.
 *
 * Seven scroll-coupled assembly phases (0.0 -> 1.0):
 *   0.00 - 0.14  Bare sapphire chip substrate + CAD datum ring
 *   0.14 - 0.30  Fluxonium capacitor pads, Al/AlOx/Al junction & superinductor array
 *   0.30 - 0.46  Meandering CPW readout resonators & feedline coupling
 *   0.46 - 0.62  Gold-plated copper sample box & radial SMP microwave launchers
 *   0.62 - 0.78  Dilution refrigerator stages, support rods, coax cables & attenuators
 *   0.78 - 0.90  Propagating cryogenic microwave control pulses
 *   0.90 - 1.00  Surface-code stabilizer lattice hovering above the 15 mK processor
 */
import * as THREE from "three";

export interface CalloutAnchor {
  id: string;
  label: string;
  detail: string;
  x: number; // 0..1 normalized viewport
  y: number;
  visible: boolean;
  opacity: number;
}

export interface CryostatSceneHandle {
  setSize: (width: number, height: number) => void;
  setProgress: (p: number) => void;
  setPointer: (x: number, y: number) => void;
  render: (timeSec: number) => CalloutAnchor[];
  dispose: () => void;
  canvas: HTMLCanvasElement;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, t: number) {
  out.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
}

interface AnchorDef {
  id: string;
  label: string;
  detail: string;
  target: THREE.Object3D;
  localOffset: THREE.Vector3;
  start: number;
  end: number;
}

export function createCryostatScene(container: HTMLElement): CryostatSceneHandle {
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
  scene.fog = new THREE.FogExp2(0x101216, 0.022);

  // ---------------------------------------------------------------------------
  // Procedural studio softbox environment map (critical for bright PBR gold,
  // brushed aluminium, and clearcoated sapphire reflections!)
  // ---------------------------------------------------------------------------
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1d2330);

  const softboxDefs = [
    // Large warm key softbox overhead-right (makes gold blaze & gleam)
    { pos: [6, 7, 5], size: [8, 5, 0.4], color: 0xfff1d6, intensity: 4.5 },
    // Front-left warm fill strip (lifts dark shadows on cylindrical flanges & MXC)
    { pos: [-7, 4, 6], size: [7, 4, 0.4], color: 0xfbe6c4, intensity: 2.8 },
    // Cool cryogenic-blue rim light strip behind-left (crisp sapphire edge highlight)
    { pos: [-6, 3, -7], size: [9, 3.5, 0.4], color: 0x9ce2ff, intensity: 3.6 },
    // Right-side specular vertical strip (brings bright gleaming bevels on MXC & plates)
    { pos: [8, 1.5, -2], size: [3, 9, 0.4], color: 0xffecd0, intensity: 3.2 },
    // Overhead zenith ceiling strip (lights flat top surfaces of sapphire die & 50 K shield)
    { pos: [0, 10, 0], size: [12, 0.4, 12], color: 0xdfe9f5, intensity: 2.2 },
    // Subtle lower bounce strip so undersides of gold flange plates never go black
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

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  camera.position.set(0, 3.2, 6.2);

  // ---------------------------------------------------------------------------
  // Studio precision lighting (warm bright key, cryo rim, crisp fill & underlight)
  // ---------------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xfff5e4, 0x263246, 1.35);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff0d4, 3.6);
  keyLight.position.set(6.5, 9.0, 6.0);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffe6c2, 1.85);
  fillLight.position.set(-5.0, 4.5, 5.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0x88d8f8, 2.6);
  rimLight.position.set(-6.0, 3.8, -5.0);
  scene.add(rimLight);

  const underLight = new THREE.PointLight(0x88d8f8, 2.4, 16);
  underLight.position.set(0.5, -1.6, 2.8);
  scene.add(underLight);

  const goldBounce = new THREE.PointLight(0xffd28a, 2.8, 16);
  goldBounce.position.set(3.0, 2.8, 2.2);
  scene.add(goldBounce);

  // ---------------------------------------------------------------------------
  // Shared PBR Materials — bright mirror-gold OFHC copper, luminous sapphire,
  // crisp brushed aluminium, glowing cryo-blue accents
  // ---------------------------------------------------------------------------
  const sapphireMat = new THREE.MeshPhysicalMaterial({
    color: 0x26486e,
    emissive: 0x0d2138,
    emissiveIntensity: 0.45,
    metalness: 0.24,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 1.0,
    envMapIntensity: 1.45,
  });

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

  const copperDarkMat = new THREE.MeshStandardMaterial({
    color: 0xd4964c,
    emissive: 0x2e1804,
    emissiveIntensity: 0.15,
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });

  const cryoGlowMat = new THREE.MeshStandardMaterial({
    color: 0x8ad8f5,
    emissive: 0x79c8e5,
    emissiveIntensity: 1.85,
    metalness: 0.1,
    roughness: 0.15,
    transparent: true,
    opacity: 0.96,
  });

  const lineAluMat = new THREE.LineBasicMaterial({
    color: 0xa8b2bc,
    transparent: true,
    opacity: 0.28,
  });

  const lineGoldMat = new THREE.LineBasicMaterial({
    color: 0xc7a36a,
    transparent: true,
    opacity: 0.42,
  });

  const lineCryoMat = new THREE.LineBasicMaterial({
    color: 0x79c8e5,
    transparent: true,
    opacity: 0.52,
  });

  // ---------------------------------------------------------------------------
  // Root assembly group (rotates gently with scroll & pointer)
  // ---------------------------------------------------------------------------
  const root = new THREE.Group();
  scene.add(root);

  // Subtle ambient engineering datum rings (always present, very restrained)
  const datumGroup = new THREE.Group();
  root.add(datumGroup);
  for (const r of [2.4, 3.6]) {
    const ringGeo = new THREE.BufferGeometry().setFromPoints(
      new THREE.EllipseCurve(0, 0, r, r, 0, Math.PI * 2, false, 0)
        .getPoints(96)
        .map((p) => new THREE.Vector3(p.x, -0.14, p.y))
    );
    datumGroup.add(new THREE.Line(ringGeo, lineAluMat));
  }
  const tickPts: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const inner = i % 6 === 0 ? 2.18 : 2.3;
    tickPts.push(
      new THREE.Vector3(Math.cos(a) * inner, -0.14, Math.sin(a) * inner),
      new THREE.Vector3(Math.cos(a) * 2.45, -0.14, Math.sin(a) * 2.45)
    );
  }
  datumGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), lineGoldMat));

  // ---------------------------------------------------------------------------
  // 1. Bare Sapphire Chip Substrate
  // ---------------------------------------------------------------------------
  const chipGroup = new THREE.Group();
  root.add(chipGroup);

  const chipGeo = new THREE.BoxGeometry(2.6, 0.14, 2.6);
  const chipMesh = new THREE.Mesh(chipGeo, sapphireMat);
  chipGroup.add(chipMesh);

  const chipEdges = new THREE.LineSegments(new THREE.EdgesGeometry(chipGeo), lineGoldMat);
  chipGroup.add(chipEdges);

  // Subtle micro-grid etching on die surface
  const gridPts: THREE.Vector3[] = [];
  for (let i = -5; i <= 5; i++) {
    const v = i * 0.23;
    gridPts.push(new THREE.Vector3(v, 0.072, -1.2), new THREE.Vector3(v, 0.072, 1.2));
    gridPts.push(new THREE.Vector3(-1.2, 0.072, v), new THREE.Vector3(1.2, 0.072, v));
  }
  const dieGrid = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(gridPts),
    new THREE.LineBasicMaterial({ color: 0x79c8e5, transparent: true, opacity: 0.09 })
  );
  chipGroup.add(dieGrid);

  // ---------------------------------------------------------------------------
  // 2. Superconducting Qubit Circuit (Fluxonium pads + JJ + 16-junction array)
  // ---------------------------------------------------------------------------
  const qubitGroup = new THREE.Group();
  chipGroup.add(qubitGroup);

  const padGeo = new THREE.BoxGeometry(0.62, 0.045, 0.34);
  const padLeft = new THREE.Mesh(padGeo, niobiumMat);
  padLeft.position.set(-0.46, 0.1, 0);
  const padRight = new THREE.Mesh(padGeo, niobiumMat);
  padRight.position.set(0.46, 0.1, 0);
  qubitGroup.add(padLeft, padRight);

  // Center Josephson junction electrodes + glowing AlOx barrier
  const jjGroup = new THREE.Group();
  qubitGroup.add(jjGroup);
  const electrodeGeo = new THREE.BoxGeometry(0.16, 0.04, 0.06);
  const jjLeft = new THREE.Mesh(electrodeGeo, aluMat);
  jjLeft.position.set(-0.1, 0.1, 0);
  const jjRight = new THREE.Mesh(electrodeGeo, aluMat);
  jjRight.position.set(0.1, 0.1, 0);
  const jjBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.052, 0.075), cryoGlowMat);
  jjBarrier.position.set(0, 0.105, 0);
  jjGroup.add(jjLeft, jjRight, jjBarrier);

  // Chain of 16 micro-junctions forming the fluxonium superinductor arc
  const superinductorGroup = new THREE.Group();
  qubitGroup.add(superinductorGroup);
  const jjArrayCount = 16;
  const jjArrayItems: THREE.Mesh[] = [];
  const arraySegGeo = new THREE.BoxGeometry(0.055, 0.036, 0.085);
  for (let i = 0; i < jjArrayCount; i++) {
    const t = i / (jjArrayCount - 1);
    const angle = lerp(Math.PI * 0.92, Math.PI * 0.08, t);
    const seg = new THREE.Mesh(arraySegGeo, i % 2 === 0 ? niobiumMat : goldMat);
    const r = 0.48;
    seg.position.set(Math.cos(angle) * r, 0.102, Math.sin(angle) * r * 0.92);
    seg.rotation.y = -angle + Math.PI / 2;
    superinductorGroup.add(seg);
    jjArrayItems.push(seg);
  }
  // Connective arc backbone
  const arcPts = new THREE.EllipseCurve(0, 0, 0.48, 0.44, Math.PI * 0.05, Math.PI * 0.95, false, 0)
    .getPoints(48)
    .map((p) => new THREE.Vector3(p.x, 0.095, p.y));
  const arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 48, 0.011, 6, false);
  const arcMesh = new THREE.Mesh(arcGeo, aluMat);
  superinductorGroup.add(arcMesh);

  // ---------------------------------------------------------------------------
  // 3. CPW Readout Resonators & Feedline Coupling
  // ---------------------------------------------------------------------------
  const resonatorGroup = new THREE.Group();
  chipGroup.add(resonatorGroup);

  function buildMeander(originX: number, originZ: number, dirZ: number): THREE.Mesh {
    const pts: THREE.Vector3[] = [new THREE.Vector3(originX, 0.09, originZ)];
    const segW = 0.34;
    const step = 0.11;
    let z = originZ;
    for (let i = 0; i < 6; i++) {
      const x = i % 2 === 0 ? originX + segW : originX - segW;
      pts.push(new THREE.Vector3(x, 0.09, z));
      z += dirZ * step;
      pts.push(new THREE.Vector3(x, 0.09, z));
    }
    pts.push(new THREE.Vector3(originX, 0.09, z + dirZ * 0.14));
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.08);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.018, 6, false), cryoGlowMat.clone());
  }

  const resTop = buildMeander(-0.08, -0.34, -1);
  const resLeft = buildMeander(-0.92, 0.12, 1);
  const resRight = buildMeander(0.92, 0.12, 1);
  resonatorGroup.add(resTop, resLeft, resRight);

  // Main horizontal readout feedline
  const feedlineGeo = new THREE.BoxGeometry(2.42, 0.024, 0.055);
  const feedline = new THREE.Mesh(feedlineGeo, goldMat);
  feedline.position.set(0, 0.092, -1.08);
  resonatorGroup.add(feedline);

  // ---------------------------------------------------------------------------
  // 4. Gold-Plated Copper Package & 8 Radial SMP Microwave Launchers
  // ---------------------------------------------------------------------------
  const packageGroup = new THREE.Group();
  root.add(packageGroup);

  const trayBaseGeo = new THREE.BoxGeometry(3.25, 0.24, 3.25);
  const trayBase = new THREE.Mesh(trayBaseGeo, copperDarkMat);
  trayBase.position.y = -0.2;
  packageGroup.add(trayBase);

  // Perimeter bezel walls (4 bars around chip)
  const wallLong = new THREE.BoxGeometry(3.25, 0.2, 0.24);
  const wallShort = new THREE.BoxGeometry(0.24, 0.2, 2.77);
  const wFront = new THREE.Mesh(wallLong, goldMat);
  wFront.position.set(0, 0.02, 1.505);
  const wBack = new THREE.Mesh(wallLong, goldMat);
  wBack.position.set(0, 0.02, -1.505);
  const wLeft = new THREE.Mesh(wallShort, goldMat);
  wLeft.position.set(-1.505, 0.02, 0);
  const wRight = new THREE.Mesh(wallShort, goldMat);
  wRight.position.set(1.505, 0.02, 0);
  packageGroup.add(wFront, wBack, wLeft, wRight);

  // 8 SMP/SMA Microwave Launcher Connectors
  const launcherGroup = new THREE.Group();
  packageGroup.add(launcherGroup);
  const launcherGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.32, 16);
  const pinGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.2, 10);
  const launchers: { mesh: THREE.Group; basePos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  const sides = [
    { x: -0.7, z: -1.78, dx: 0, dz: -1, rx: Math.PI / 2, rz: 0 },
    { x: 0.7, z: -1.78, dx: 0, dz: -1, rx: Math.PI / 2, rz: 0 },
    { x: -0.7, z: 1.78, dx: 0, dz: 1, rx: Math.PI / 2, rz: 0 },
    { x: 0.7, z: 1.78, dx: 0, dz: 1, rx: Math.PI / 2, rz: 0 },
    { x: -1.78, z: -0.7, dx: -1, dz: 0, rx: 0, rz: Math.PI / 2 },
    { x: -1.78, z: 0.7, dx: -1, dz: 0, rx: 0, rz: Math.PI / 2 },
    { x: 1.78, z: -0.7, dx: 1, dz: 0, rx: 0, rz: Math.PI / 2 },
    { x: 1.78, z: 0.7, dx: 1, dz: 0, rx: 0, rz: Math.PI / 2 },
  ];
  for (const s of sides) {
    const g = new THREE.Group();
    const barrel = new THREE.Mesh(launcherGeo, goldMat);
    barrel.rotation.set(s.rx, 0, s.rz);
    const pin = new THREE.Mesh(pinGeo, aluMat);
    pin.rotation.set(s.rx, 0, s.rz);
    pin.position.set(s.dx * 0.14, 0, s.dz * 0.14);
    g.add(barrel, pin);
    const basePos = new THREE.Vector3(s.x, 0.02, s.z);
    g.position.copy(basePos);
    launcherGroup.add(g);
    launchers.push({ mesh: g, basePos, dir: new THREE.Vector3(s.dx, 0, s.dz) });
  }

  // ---------------------------------------------------------------------------
  // 5. Dilution Refrigerator Stages, Rods, Coax Cables & Attenuators
  // ---------------------------------------------------------------------------
  const cryoGroup = new THREE.Group();
  root.add(cryoGroup);

  interface StageSpec {
    name: string;
    y: number;
    radius: number;
    height: number;
    mat: THREE.Material;
    group: THREE.Group;
  }

  // Stage stack positioned cleanly above the prominent Mixing Chamber vessel
  const stageSpecs: Omit<StageSpec, "group">[] = [
    { name: "50K", y: 6.35, radius: 3.15, height: 0.2, mat: goldMat },
    { name: "4K", y: 5.05, radius: 2.85, height: 0.18, mat: goldMat },
    { name: "STILL", y: 3.85, radius: 2.52, height: 0.16, mat: aluMat },
    { name: "CP", y: 2.72, radius: 2.26, height: 0.14, mat: goldMat },
    { name: "MXC", y: 1.66, radius: 2.08, height: 0.2, mat: goldMat },
  ];

  const stages: StageSpec[] = stageSpecs.map((spec) => {
    const group = new THREE.Group();
    const plateGeo = new THREE.CylinderGeometry(spec.radius, spec.radius, spec.height, 48);
    const plate = new THREE.Mesh(plateGeo, spec.mat);
    group.add(plate);

    // Beveled inner ring & recessed bolt circle
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(spec.radius * 0.92, 0.028, 10, 48),
      spec.mat === goldMat ? aluMat : goldMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = spec.height * 0.52;
    group.add(ring);

    const rimLine = new THREE.LineSegments(
      new THREE.EdgesGeometry(plateGeo, 28),
      lineGoldMat
    );
    group.add(rimLine);

    group.position.y = spec.y;
    cryoGroup.add(group);
    return { ...spec, group };
  });

  // 6 structural aluminium support rods spanning 50 K down to Mixing Chamber
  const rodsGroup = new THREE.Group();
  cryoGroup.add(rodsGroup);
  const rodGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.75, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const rod = new THREE.Mesh(rodGeo, aluMat);
    rod.position.set(Math.cos(a) * 1.85, 4.02, Math.sin(a) * 1.85);
    rodsGroup.add(rod);
  }

  // ---------------------------------------------------------------------------
  // Iconic 15 mK Mixing Chamber Vessel (mounted beneath MXC flange plate)
  // ---------------------------------------------------------------------------
  const mxcVesselGroup = new THREE.Group();
  mxcVesselGroup.position.set(0, 1.02, 0);
  cryoGroup.add(mxcVesselGroup);

  // Main cylindrical gold-plated copper chamber body
  const chamberBodyGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.78, 36);
  const chamberBody = new THREE.Mesh(chamberBodyGeo, goldMat);
  mxcVesselGroup.add(chamberBody);

  // Subtle recessed cryo-blue phase-boundary inspection band (3He/4He interface)
  const phaseBandMat = new THREE.MeshStandardMaterial({
    color: 0x79c8e5,
    emissive: 0x79c8e5,
    emissiveIntensity: 0.95,
    metalness: 0.15,
    roughness: 0.18,
    transparent: true,
    opacity: 0.82,
  });
  const phaseBand = new THREE.Mesh(new THREE.CylinderGeometry(0.695, 0.695, 0.09, 36), phaseBandMat);
  phaseBand.position.y = -0.02;
  mxcVesselGroup.add(phaseBand);

  // Machined top & bottom retaining flange collars + 12 perimeter hex bolts
  const collarGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.11, 36);
  const topCollar = new THREE.Mesh(collarGeo, copperDarkMat);
  topCollar.position.y = 0.42;
  const botCollar = new THREE.Mesh(collarGeo, copperDarkMat);
  botCollar.position.y = -0.42;
  mxcVesselGroup.add(topCollar, botCollar);

  const boltGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.16, 6);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const bx = Math.cos(a) * 0.76;
    const bz = Math.sin(a) * 0.76;
    const bTop = new THREE.Mesh(boltGeo, aluMat);
    bTop.position.set(bx, 0.44, bz);
    const bBot = new THREE.Mesh(boltGeo, aluMat);
    bBot.position.set(bx, -0.44, bz);
    mxcVesselGroup.add(bTop, bBot);
  }

  // Fine CAD silhouette rings on the MXC vessel
  mxcVesselGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(chamberBodyGeo, 32), lineGoldMat));

  // Two looping 3He/4He dilution capillary heat-exchanger tubes entering top of MXC
  for (const side of [-1, 1]) {
    const capPts = [
      new THREE.Vector3(side * 0.32, 0.45, 0.25),
      new THREE.Vector3(side * 0.42, 1.05, 0.42),
      new THREE.Vector3(side * 0.62, 1.45, 0.15),
      new THREE.Vector3(side * 0.48, 1.85, -0.18),
    ];
    const capTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts), 28, 0.034, 8, false),
      aluMat
    );
    mxcVesselGroup.add(capTube);
  }

  // Stepped gold-plated copper cold finger coupling MXC vessel down to sapphire package
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 0.52, 24), goldMat);
  turret.position.set(0, 0.34, 0);
  cryoGroup.add(turret);

  // Small ruthenium-oxide (RuOx) thermometer sensor block mounted on MXC flange
  const thermBlock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.14), aluMat);
  thermBlock.position.set(0.68, 0.12, 0.42);
  mxcVesselGroup.add(thermBlock);
  const thermLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), cryoGlowMat);
  thermLed.position.set(0.68, 0.12, 0.495);
  mxcVesselGroup.add(thermLed);

  // 8 bundled semi-rigid coaxial cables + cylindrical cryogenic attenuators
  const coaxCurves: THREE.CatmullRomCurve3[] = [];
  const coaxGroup = new THREE.Group();
  cryoGroup.add(coaxGroup);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.19;
    const pts = [
      new THREE.Vector3(Math.cos(a) * 1.15, 6.45, Math.sin(a) * 1.15),
      new THREE.Vector3(Math.cos(a) * 1.05, 5.05, Math.sin(a) * 1.05),
      new THREE.Vector3(Math.cos(a) * 1.32, 3.85, Math.sin(a) * 1.32),
      new THREE.Vector3(Math.cos(a) * 1.22, 2.72, Math.sin(a) * 1.22),
      new THREE.Vector3(Math.cos(a) * 1.28, 1.66, Math.sin(a) * 1.28),
      new THREE.Vector3(Math.cos(a) * 1.48, 0.85, Math.sin(a) * 1.48),
      new THREE.Vector3(Math.cos(a) * 1.56, 0.08, Math.sin(a) * 1.56),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    coaxCurves.push(curve);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 58, 0.022, 8, false), goldMat);
    coaxGroup.add(tube);

    // Inline attenuators at 4 K and MXC stages
    for (const u of [0.24, 0.72]) {
      const p = curve.getPoint(u);
      const att = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10), aluMat);
      att.position.copy(p);
      coaxGroup.add(att);
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Propagating Microwave Control Pulses
  // ---------------------------------------------------------------------------
  const pulseGroup = new THREE.Group();
  root.add(pulseGroup);
  const pulseBeads: { mesh: THREE.Mesh; curveIdx: number; phase: number }[] = [];
  const pulseGeo = new THREE.SphereGeometry(0.068, 12, 12);
  for (let i = 0; i < coaxCurves.length; i++) {
    for (let j = 0; j < 2; j++) {
      const m = new THREE.Mesh(pulseGeo, cryoGlowMat);
      pulseGroup.add(m);
      pulseBeads.push({ mesh: m, curveIdx: i, phase: i * 0.13 + j * 0.5 });
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Holographic Surface-Code Stabilizer Lattice (Logical Qubit Layer)
  // ---------------------------------------------------------------------------
  const latticeGroup = new THREE.Group();
  latticeGroup.position.set(0, -1.05, 0);
  root.add(latticeGroup);

  const qubitNodes: THREE.Mesh[] = [];
  const nodeGeo = new THREE.OctahedronGeometry(0.085, 1);
  const dataPositions: THREE.Vector3[] = [];
  const spacing = 0.72;
  for (let r = -1; r <= 1; r++) {
    for (let c = -1; c <= 1; c++) {
      const p = new THREE.Vector3(c * spacing, 0, r * spacing);
      dataPositions.push(p);
      const isCenter = r === 0 && c === 0;
      const node = new THREE.Mesh(
        nodeGeo,
        isCenter ? cryoGlowMat : (r + c) % 2 === 0 ? goldMat : aluMat
      );
      node.position.copy(p);
      latticeGroup.add(node);
      qubitNodes.push(node);
    }
  }
  // Stabilizer bond lines
  const bondPts: THREE.Vector3[] = [];
  for (let i = 0; i < dataPositions.length; i++) {
    for (let j = i + 1; j < dataPositions.length; j++) {
      const d = dataPositions[i].distanceTo(dataPositions[j]);
      if (d > 0.1 && d < spacing * 1.15) {
        bondPts.push(dataPositions[i], dataPositions[j]);
      }
    }
  }
  latticeGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(bondPts), lineCryoMat));

  // Translucent stabilizer plaquettes (alternating gold X / cryo Z checks)
  const plaqGeo = new THREE.PlaneGeometry(spacing * 0.88, spacing * 0.88);
  for (let r = -0.5; r <= 0.5; r += 1) {
    for (let c = -0.5; c <= 0.5; c += 1) {
      const isZ = (r + c) === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isZ ? 0x79c8e5 : 0xc7a36a,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const plaq = new THREE.Mesh(plaqGeo, mat);
      plaq.rotation.x = Math.PI / 2;
      plaq.position.set(c * spacing, -0.02, r * spacing);
      latticeGroup.add(plaq);
    }
  }

  // ---------------------------------------------------------------------------
  // Engineering Callout Anchors (projected to screen coordinates every frame)
  // ---------------------------------------------------------------------------
  const anchors: AnchorDef[] = [
    {
      id: "sapphire",
      label: "SAPPHIRE DIE",
      detail: "Al₂O₃ · 10×10 mm",
      target: chipMesh,
      localOffset: new THREE.Vector3(1.25, 0.08, 1.15),
      start: 0.0,
      end: 0.3,
    },
    {
      id: "junction",
      label: "Al/AlOₓ/Al JUNCTION",
      detail: "E_J = 4.0 GHz",
      target: jjBarrier,
      localOffset: new THREE.Vector3(0.0, 0.12, 0.0),
      start: 0.14,
      end: 0.44,
    },
    {
      id: "superinductor",
      label: "SUPERINDUCTOR",
      detail: "N = 16 · E_L = 1.0 GHz",
      target: superinductorGroup,
      localOffset: new THREE.Vector3(0.32, 0.12, 0.42),
      start: 0.18,
      end: 0.46,
    },
    {
      id: "resonator",
      label: "CPW RESONATOR",
      detail: "Dispersive readout",
      target: resTop,
      localOffset: new THREE.Vector3(0.0, 0.1, -0.7),
      start: 0.32,
      end: 0.58,
    },
    {
      id: "package",
      label: "SMP LAUNCHERS",
      detail: "8× Gold-plated Cu",
      target: launchers[7].mesh,
      localOffset: new THREE.Vector3(0.25, 0.1, 0.0),
      start: 0.48,
      end: 0.72,
    },
    {
      id: "mxc",
      label: "MIXING CHAMBER",
      detail: "15 mK · ³He/⁴He cell",
      target: mxcVesselGroup,
      localOffset: new THREE.Vector3(0.84, 0.0, 0.35),
      start: 0.62,
      end: 1.02,
    },
    {
      id: "lattice-intro",
      label: "STABILIZER GRAPH",
      detail: "QEC & quantum algorithms",
      target: latticeGroup,
      localOffset: new THREE.Vector3(0.76, 0.08, 0.72),
      start: 0.0,
      end: 0.14,
    },
    {
      id: "lattice",
      label: "STABILIZER LATTICE",
      detail: "d = 3 surface code",
      target: latticeGroup,
      localOffset: new THREE.Vector3(0.76, 0.0, 0.76),
      start: 0.87,
      end: 1.02,
    },
  ];

  // Camera keyframes along the scroll journey — pulled back cleanly in
  // Chapters 05-07 so the full dilution refrigerator stack (50 K -> 15 mK)
  // and floating stabilizer lattice stay inside the frame.
  const camKeys = [
    { t: 0.0, pos: new THREE.Vector3(3.4, 3.65, 5.55), look: new THREE.Vector3(0.15, 0.38, 0.0) },
    { t: 0.22, pos: new THREE.Vector3(1.4, 2.25, 2.75), look: new THREE.Vector3(0.05, 0.08, 0.1) },
    { t: 0.4, pos: new THREE.Vector3(-2.3, 2.8, 3.55), look: new THREE.Vector3(0.0, 0.05, -0.22) },
    { t: 0.56, pos: new THREE.Vector3(4.6, 2.85, 6.2), look: new THREE.Vector3(0.0, 0.15, 0.0) },
    { t: 0.72, pos: new THREE.Vector3(8.6, 5.4, 12.8), look: new THREE.Vector3(0.0, 2.85, 0.0) },
    { t: 0.86, pos: new THREE.Vector3(-7.4, 3.8, 10.6), look: new THREE.Vector3(0.0, 2.1, 0.0) },
    { t: 1.0, pos: new THREE.Vector3(6.8, 2.45, 10.2), look: new THREE.Vector3(0.0, 1.4, 0.0) },
  ];

  // State
  let targetProgress = 0;
  let currentProgress = 0;
  let pointerX = 0;
  let pointerY = 0;
  let smoothPX = 0;
  let smoothPY = 0;

  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();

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

  function updateAssembly(p: number, timeSec: number) {
    // 1. Bare chip entry (always visible, subtle float)
    const chipIntro = easeOutCubic(smooth(0.0, 0.1, p + 0.06));
    chipGroup.scale.setScalar(lerp(0.86, 1.0, chipIntro));
    chipGroup.position.y = Math.sin(timeSec * 0.65) * 0.03 * (1 - smooth(0.55, 0.72, p));

    // 2. Capacitor pads & Josephson junction drop in (0.12 -> 0.28)
    const padT = easeOutCubic(smooth(0.11, 0.24, p));
    padLeft.position.set(lerp(-1.2, -0.46, padT), lerp(0.85, 0.1, padT), 0);
    padRight.position.set(lerp(1.2, 0.46, padT), lerp(0.85, 0.1, padT), 0);
    qubitGroup.visible = p > 0.08;
    padLeft.scale.setScalar(Math.max(0.001, padT));
    padRight.scale.setScalar(Math.max(0.001, padT));

    const jjT = easeOutCubic(smooth(0.15, 0.26, p));
    jjGroup.position.y = lerp(0.9, 0.0, jjT);
    jjGroup.scale.setScalar(Math.max(0.001, jjT));
    jjBarrier.scale.y = 1 + Math.sin(timeSec * 3.0) * 0.18;

    // Superinductor 16-junction chain reveals sequentially
    const indT = smooth(0.18, 0.31, p);
    superinductorGroup.visible = indT > 0.01;
    arcMesh.scale.setScalar(Math.max(0.001, easeOutCubic(indT)));
    jjArrayItems.forEach((seg, idx) => {
      const st = easeOutCubic(smooth(idx / jjArrayCount * 0.7, idx / jjArrayCount * 0.7 + 0.3, indT));
      seg.visible = st > 0.01;
      seg.position.y = lerp(0.55, 0.102, st);
      seg.scale.setScalar(Math.max(0.001, st));
    });

    // 3. Readout resonators emerge (0.30 -> 0.46)
    const resT = easeOutCubic(smooth(0.28, 0.44, p));
    resonatorGroup.visible = resT > 0.01;
    resonatorGroup.position.y = lerp(0.35, 0.0, resT);
    resonatorGroup.scale.set(1, Math.max(0.001, resT), 1);

    const pulseEnergy = smooth(0.76, 0.88, p);
    [resTop, resLeft, resRight].forEach((m, i) => {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = lerp(0.55, 2.2, pulseEnergy) + Math.sin(timeSec * 4.2 + i * 1.4) * 0.35 * pulseEnergy;
    });

    // 4. Sample box & radial SMP launchers assemble (0.45 -> 0.62)
    const pkgT = easeOutCubic(smooth(0.45, 0.6, p));
    packageGroup.visible = pkgT > 0.01;
    packageGroup.position.y = lerp(-2.2, 0.0, pkgT);
    packageGroup.scale.setScalar(lerp(0.88, 1.0, pkgT));

    const lT = easeOutCubic(smooth(0.5, 0.63, p));
    launchers.forEach(({ mesh, basePos, dir }) => {
      mesh.position.copy(basePos).addScaledVector(dir, lerp(1.5, 0.0, lT));
    });

    // 5. Dilution refrigerator stages descend sequentially (0.60 -> 0.78)
    const cryoT = smooth(0.58, 0.78, p);
    cryoGroup.visible = cryoT > 0.01;
    stages.forEach((st, idx) => {
      const localT = easeOutCubic(smooth(idx * 0.1, idx * 0.1 + 0.55, cryoT));
      st.group.position.y = lerp(st.y + 4.8, st.y, localT);
      st.group.visible = localT > 0.01;
    });
    const rodsT = easeOutCubic(smooth(0.64, 0.78, p));
    rodsGroup.scale.set(1, Math.max(0.001, rodsT), 1);
    rodsGroup.position.y = lerp(3.6, 0.0, rodsT);

    const coaxT = easeOutCubic(smooth(0.68, 0.81, p));
    coaxGroup.visible = coaxT > 0.01;
    coaxGroup.position.y = lerp(4.2, 0.0, coaxT);
    const mxcT = easeOutCubic(smooth(0.6, 0.75, p));
    mxcVesselGroup.visible = mxcT > 0.01;
    mxcVesselGroup.position.y = lerp(3.4, 1.02, mxcT);
    mxcVesselGroup.scale.setScalar(lerp(0.85, 1.0, mxcT));
    phaseBandMat.emissiveIntensity = 0.65 + 0.55 * smooth(0.75, 0.9, p) + Math.sin(timeSec * 2.2) * 0.18;
    turret.position.y = lerp(2.6, 0.34, rodsT);

    // 6. Propagating cryogenic microwave pulses (0.76 -> 1.0)
    pulseGroup.visible = p > 0.74;
    if (pulseGroup.visible) {
      pulseBeads.forEach(({ mesh, curveIdx, phase }) => {
        const u = (timeSec * 0.36 + phase) % 1.0;
        const pt = coaxCurves[curveIdx].getPoint(u);
        mesh.position.copy(pt);
        const s = 0.65 + 0.55 * Math.sin(u * Math.PI);
        mesh.scale.setScalar(s * pulseEnergy);
      });
    }

    // 7. Surface-code stabilizer lattice bookend:
    //    - Intro (0.00 -> 0.14): floats gracefully above the bare sapphire die
    //      to foreground QEC & quantum algorithms expertise immediately.
    //    - Middle (0.20 -> 0.84): fades out while physical hardware assembles.
    //    - Finale (0.86 -> 1.00): re-emerges beneath the operational 15 mK cell.
    const introLat = 1 - smooth(0.08, 0.2, p);
    const finaleLat = easeOutCubic(smooth(0.86, 0.98, p));
    const latVis = Math.max(introLat, finaleLat);
    latticeGroup.visible = latVis > 0.01;
    if (introLat >= finaleLat) {
      latticeGroup.position.y = lerp(0.92, 1.85, 1 - introLat) + Math.sin(timeSec * 1.1) * 0.04;
      latticeGroup.scale.setScalar(Math.max(0.001, lerp(0.92, 1.15, 1 - introLat)) * introLat);
    } else {
      latticeGroup.position.y = lerp(-2.1, -1.02, finaleLat) + Math.sin(timeSec * 1.1) * 0.04;
      latticeGroup.scale.setScalar(Math.max(0.001, finaleLat));
    }
    latticeGroup.rotation.y = timeSec * 0.14;
    qubitNodes.forEach((n, i) => {
      const s = 1 + 0.15 * Math.sin(timeSec * 2.8 + i * 0.9) * latVis;
      n.scale.setScalar(s);
    });

    // Subtle global rotation for living precision instrument feel
    root.rotation.y = timeSec * 0.045 + smoothPX * 0.22;
    root.rotation.x = smoothPY * 0.06;

    // Camera interpolation between keyframes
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

    // Subtle right-hand compositional offset on wide desktop screens so the
    // left narrative column never obscures the assembled cryostat.
    const wideBias = camera.aspect > 1.05 ? -1.45 : 0.0;
    camera.position.set(tmpPos.x + smoothPX * 0.28, tmpPos.y - smoothPY * 0.18, tmpPos.z);
    camera.lookAt(tmpLook.x + wideBias, tmpLook.y, tmpLook.z);
  }

  function computeAnchors(p: number): CalloutAnchor[] {
    scene.updateMatrixWorld(true);
    return anchors.map((def) => {
      const fadeIn = smooth(def.start, def.start + 0.05, p);
      const fadeOut = 1 - smooth(def.end - 0.05, def.end, p);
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

    updateAssembly(currentProgress, timeSec);
    renderer.render(scene, camera);
    return computeAnchors(currentProgress);
  }

  function dispose() {
    envTarget.dispose();
    renderer.dispose();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    canvas.remove();
  }

  return { setSize, setProgress, setPointer, render, dispose, canvas };
}
