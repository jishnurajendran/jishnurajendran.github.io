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
  // 1. Cleanroom-Fabricated c-Plane Sapphire Chip & Sputtered Nb Ground Plane
  //    Faithfully distinguishes 3 real superconducting fab processes:
  //    (a) c-Plane Sapphire substrate (Al2O3) with diced edges & corner fiducials
  //    (b) Optical lithography + RIE-etched sputtered Nb/Ta ground plane with
  //        vortex-pinning flux-trapping holes & recessed CPW sapphire trenches
  //    (c) E-beam lithography + double-angle shadow-evaporated Al/AlOx/Al
  //        Dolan/Manhattan Josephson junction & 16-junction superinductor chain
  // ---------------------------------------------------------------------------
  const chipGroup = new THREE.Group();
  root.add(chipGroup);

  const chipGeo = new THREE.BoxGeometry(2.6, 0.14, 2.6);
  const chipMesh = new THREE.Mesh(chipGeo, sapphireMat);
  chipGroup.add(chipMesh);

  const chipEdges = new THREE.LineSegments(new THREE.EdgesGeometry(chipGeo), lineGoldMat);
  chipGroup.add(chipEdges);

  // Subtle etched wafer dicing grid & corner fiducial crosses on bare sapphire
  const gridPts: THREE.Vector3[] = [];
  for (let i = -5; i <= 5; i++) {
    const v = i * 0.23;
    gridPts.push(new THREE.Vector3(v, 0.0715, -1.2), new THREE.Vector3(v, 0.0715, 1.2));
    gridPts.push(new THREE.Vector3(-1.2, 0.0715, v), new THREE.Vector3(1.2, 0.0715, v));
  }
  const dieGrid = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(gridPts),
    new THREE.LineBasicMaterial({ color: 0x79c8e5, transparent: true, opacity: 0.11 })
  );
  chipGroup.add(dieGrid);

  // Procedural 1024x1024 Cleanroom Optical Lithography & RIE Etch Layer
  // Maps world (x, z) in [-1.28, +1.28] to canvas pixels [0, 1024]:
  //   px = (x / 2.56 + 0.5) * 1024,  py = (z / 2.56 + 0.5) * 1024
  function createCleanroomFabTextures() {
    const S = 1024;
    const cCol = document.createElement("canvas");
    const cBump = document.createElement("canvas");
    const cRough = document.createElement("canvas");
    cCol.width = cBump.width = cRough.width = S;
    cCol.height = cBump.height = cRough.height = S;

    const ctxC = cCol.getContext("2d")!;
    const ctxB = cBump.getContext("2d")!;
    const ctxR = cRough.getContext("2d")!;

    const toPx = (v: number) => (v / 2.56 + 0.5) * S;
    const toW = (w: number) => (w / 2.56) * S;

    // Base sputtered Nb/Ta metallic ground plane (raised in bump, satin metallic)
    ctxC.fillStyle = "#8a96a3";
    ctxC.fillRect(0, 0, S, S);
    ctxB.fillStyle = "#d8d8d8";
    ctxB.fillRect(0, 0, S, S);
    ctxR.fillStyle = "#686868";
    ctxR.fillRect(0, 0, S, S);

    // Subtle sputtered thin-film micro-grain (optical-microscope metal texture)
    let seed = 4219;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let i = 0; i < 4200; i++) {
      const gx = rand() * S;
      const gy = rand() * S;
      const gw = 1 + rand() * 5;
      const v = 122 + Math.floor(rand() * 34);
      ctxC.fillStyle = `rgba(${v},${v + 6},${v + 12},0.18)`;
      ctxC.fillRect(gx, gy, gw, 1.5);
    }

    // Helper: etch away Nb/Ta ground plane down to glossy dark c-plane sapphire
    const etchRect = (x0: number, z0: number, x1: number, z1: number, r = 10) => {
      const px = toPx(x0);
      const py = toPx(z0);
      const pw = toPx(x1) - px;
      const ph = toPx(z1) - py;
      for (const [ctx, fill] of [
        [ctxC, "#152b44"],
        [ctxB, "#181818"],
        [ctxR, "#202020"],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, r);
        ctx.fill();
      }
      // Subtle bright RIE etch sidewall bevel highlight
      ctxC.strokeStyle = "rgba(195, 222, 245, 0.35)";
      ctxC.lineWidth = 2;
      ctxC.stroke();
    };

    const etchStroke = (pts: [number, number][], widthWorld: number) => {
      const pw = toW(widthWorld);
      for (const [ctx, stroke] of [
        [ctxC, "#152b44"],
        [ctxB, "#181818"],
        [ctxR, "#202020"],
      ] as const) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = pw;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        pts.forEach(([x, z], idx) => {
          if (idx === 0) ctx.moveTo(toPx(x), toPx(z));
          else ctx.lineTo(toPx(x), toPx(z));
        });
        ctx.stroke();
      }
    };

    // 1) Flux-trapping vortex-pinning hole lattice across Nb ground plane
    const holePx = 5.5;
    for (let x = -1.16; x <= 1.16; x += 0.115) {
      for (let z = -1.16; z <= 1.16; z += 0.115) {
        // Keep-out margins around active pockets, resonators & feedlines
        if (Math.abs(x) < 0.7 && z > -0.96 && z < 0.68) continue;
        if (z < -0.9) continue;
        if (x < -0.58 && Math.abs(z - 0.02) < 0.18) continue;
        if (x > 0.52 && z > 0.18 && z < 0.68) continue;
        const hx = toPx(x) - holePx * 0.5;
        const hz = toPx(z) - holePx * 0.5;
        ctxC.fillStyle = "#19304a";
        ctxC.fillRect(hx, hz, holePx, holePx);
        ctxB.fillStyle = "#262626";
        ctxB.fillRect(hx, hz, holePx, holePx);
      }
    }

    // 2) Central etched sapphire pocket for Fluxonium qubit (RIE etched window)
    etchRect(-0.62, -0.22, 0.62, 0.56, 18);

    // 3) Readout feedline etched CPW trench (north, z = -1.04) + tapered launch pads
    etchStroke(
      [
        [-1.24, -1.04],
        [1.24, -1.04],
      ],
      0.13
    );
    etchRect(-1.26, -1.13, -1.06, -0.95, 6);
    etchRect(1.06, -1.13, 1.26, -0.95, 6);

    // 4) Single lambda/4 Readout Resonator etched CPW pocket (north of qubit,
    //    strictly separated from both feedline and qubit pocket)
    etchRect(-0.44, -0.93, 0.44, -0.25, 14);

    // 5) Charge Drive Line (XY, West) etched CPW trench stopping cleanly before qubit pocket
    etchStroke(
      [
        [-1.24, 0.02],
        [-0.66, 0.02],
      ],
      0.12
    );
    etchRect(-1.26, -0.07, -1.06, 0.11, 6);

    // 6) Flux Bias Line (Z, East) etched CPW trench + shorted-to-ground return loop
    etchStroke(
      [
        [1.24, 0.34],
        [0.64, 0.34],
        [0.64, 0.52],
      ],
      0.12
    );
    etchRect(1.06, 0.25, 1.26, 0.43, 6);

    // 7) 4-corner photolithography Vernier alignment markers (+)
    for (const [cx, cz] of [
      [-1.14, 1.12],
      [1.14, 1.12],
      [-1.14, -1.18],
      [1.14, -1.18],
    ]) {
      const px = toPx(cx);
      const py = toPx(cz);
      ctxC.strokeStyle = "#e8c47a";
      ctxC.lineWidth = 3;
      ctxC.beginPath();
      ctxC.moveTo(px - 14, py);
      ctxC.lineTo(px + 14, py);
      ctxC.moveTo(px, py - 14);
      ctxC.lineTo(px, py + 14);
      ctxC.stroke();
    }

    const colTex = new THREE.CanvasTexture(cCol);
    const bumpTex = new THREE.CanvasTexture(cBump);
    const roughTex = new THREE.CanvasTexture(cRough);
    colTex.colorSpace = THREE.SRGBColorSpace;
    colTex.anisotropy = 8;
    return { colTex, bumpTex, roughTex };
  }

  const fabTex = createCleanroomFabTextures();
  const groundPlaneMat = new THREE.MeshPhysicalMaterial({
    map: fabTex.colTex,
    bumpMap: fabTex.bumpTex,
    bumpScale: 0.016,
    roughnessMap: fabTex.roughTex,
    metalness: 0.78,
    roughness: 0.34,
    clearcoat: 0.4,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0,
  });
  const groundPlaneMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 2.56), groundPlaneMat);
  groundPlaneMesh.rotation.x = -Math.PI / 2;
  groundPlaneMesh.position.y = 0.0725;
  chipGroup.add(groundPlaneMesh);

  // ---------------------------------------------------------------------------
  // 2. Fluxonium Qubit (Sputtered Nb Pads + E-Beam Dolan JJ + Superinductor)
  //    Strictly inside central etched sapphire pocket: x in [-0.50, 0.50], z in [-0.10, 0.42]
  // ---------------------------------------------------------------------------
  const qubitGroup = new THREE.Group();
  chipGroup.add(qubitGroup);

  // Sputtered Nb/Ta capacitor antenna pads (optical lithography, rounded bevel)
  const padGeo = new THREE.BoxGeometry(0.36, 0.024, 0.22);
  const padLeft = new THREE.Mesh(padGeo, niobiumMat);
  padLeft.position.set(-0.32, 0.085, 0.02);
  const padRight = new THREE.Mesh(padGeo, niobiumMat);
  padRight.position.set(0.32, 0.085, 0.02);
  qubitGroup.add(padLeft, padRight);

  // Subtle gold optical-pad top trim borders to distinguish deposited pads
  const padEdgeGeo = new THREE.EdgesGeometry(padGeo);
  padLeft.add(new THREE.LineSegments(padEdgeGeo, lineGoldMat));
  padRight.add(new THREE.LineSegments(padEdgeGeo, lineGoldMat));

  // E-Beam Lithography + Double-Angle Shadow-Evaporated Al/AlOx/Al Josephson Junction
  const jjGroup = new THREE.Group();
  qubitGroup.add(jjGroup);

  const ebeamAluMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf2fa,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.6,
    envMapIntensity: 1.6,
  });
  const shadowGhostMat = new THREE.MeshStandardMaterial({
    color: 0x70859c,
    metalness: 0.75,
    roughness: 0.35,
    transparent: true,
    opacity: 0.45,
  });

  // Tapered e-beam aluminium leads meeting in a Manhattan cross-overlap
  const leadH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.016, 0.026), ebeamAluMat);
  leadH.position.set(0, 0.084, 0.02);
  const leadV = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.11), ebeamAluMat);
  leadV.position.set(0, 0.089, 0.02);
  // Subtle shadow-evaporation double-angle ghost trace shifted diagonally
  const shadowLead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.008, 0.022), shadowGhostMat);
  shadowLead.position.set(0.018, 0.078, 0.044);
  // Ultra-thin glowing AlOx tunnel barrier at exact cross-overlap
  const jjBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.026, 0.032), cryoGlowMat);
  jjBarrier.position.set(0, 0.091, 0.02);
  jjGroup.add(leadH, leadV, shadowLead, jjBarrier);

  // E-Beam Lithography 16-Junction Superinductor Chain (curving cleanly in +z)
  const superinductorGroup = new THREE.Group();
  qubitGroup.add(superinductorGroup);
  const jjArrayCount = 16;
  const jjArrayItems: THREE.Mesh[] = [];
  const arrayIslandGeo = new THREE.BoxGeometry(0.036, 0.018, 0.056);
  const arrayOxideGeo = new THREE.BoxGeometry(0.012, 0.02, 0.058);
  const oxideMat = new THREE.MeshStandardMaterial({
    color: 0x3b86b8,
    emissive: 0x2a6c99,
    emissiveIntensity: 0.7,
    metalness: 0.2,
    roughness: 0.25,
  });

  for (let i = 0; i < jjArrayCount; i++) {
    const t = i / (jjArrayCount - 1);
    const angle = lerp(Math.PI * 0.94, Math.PI * 0.06, t);
    const seg = new THREE.Mesh(arrayIslandGeo, ebeamAluMat);
    const rx = 0.32;
    const rz = 0.35;
    seg.position.set(Math.cos(angle) * rx, 0.086, 0.05 + Math.sin(angle) * rz);
    seg.rotation.y = -angle + Math.PI / 2;
    // Small AlOx junction barrier on each island
    const ox = new THREE.Mesh(arrayOxideGeo, oxideMat);
    ox.position.x = 0.02;
    seg.add(ox);
    superinductorGroup.add(seg);
    jjArrayItems.push(seg);
  }
  const arcPts = new THREE.EllipseCurve(0, 0.05, 0.32, 0.35, Math.PI * 0.04, Math.PI * 0.96, false, 0)
    .getPoints(48)
    .map((p) => new THREE.Vector3(p.x, 0.082, p.y));
  const arcMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 48, 0.008, 8, false),
    ebeamAluMat
  );
  superinductorGroup.add(arcMesh);

  // ---------------------------------------------------------------------------
  // 3. Single Readout Resonator + Charge Line (XY) + Flux Line (Z)
  //    All strictly inside chip boundaries with clean non-touching coupling gaps!
  // ---------------------------------------------------------------------------
  const resonatorGroup = new THREE.Group();
  chipGroup.add(resonatorGroup);

  function buildFlatTrace(
    pts: [number, number][],
    radius: number,
    mat: THREE.Material,
    y = 0.084
  ): THREE.Mesh {
    const vecs = pts.map(([x, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, "catmullrom", 0.04);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, pts.length * 10), radius, 8, false), mat);
    mesh.scale.y = 0.45; // flattened thin-film microstrip / CPW profile
    mesh.position.y = y * (1 - 0.45);
    return mesh;
  }

  // (a) Single lambda/4 CPW Readout Resonator (north of qubit, z in [-0.88, -0.27])
  const resMat = cryoGlowMat.clone();
  const readoutPts: [number, number][] = [
    [-0.32, -0.88],
    [0.32, -0.88],
    [0.32, -0.74],
    [-0.32, -0.74],
    [-0.32, -0.6],
    [0.32, -0.6],
    [0.32, -0.46],
    [-0.32, -0.46],
    [-0.32, -0.34],
    [0.0, -0.34],
    [0.0, -0.27],
  ];
  const resReadout = buildFlatTrace(readoutPts, 0.018, resMat, 0.085);
  resonatorGroup.add(resReadout);

  // Capacitive coupling T-claw at bottom of readout resonator (z = -0.27),
  // facing fluxonium pads (z = -0.09) across a clear 0.18 sapphire gap (NOT touching!)
  const couplingClaw = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.032), resMat);
  couplingClaw.position.set(0, 0.084, -0.268);
  resonatorGroup.add(couplingClaw);

  // Subtle translucent electric-field coupling wisps across the capacitive gaps
  const capGapMat = new THREE.LineBasicMaterial({
    color: 0x79c8e5,
    transparent: true,
    opacity: 0.48,
  });
  const capFieldPts: THREE.Vector3[] = [];
  for (const fx of [-0.18, 0.0, 0.18]) {
    capFieldPts.push(new THREE.Vector3(fx, 0.086, -0.235), new THREE.Vector3(fx, 0.086, -0.115));
  }
  // Capacitive field indicator between West Charge Line and Left Fluxonium Pad
  for (const fz of [-0.02, 0.02, 0.06]) {
    capFieldPts.push(new THREE.Vector3(-0.655, 0.086, fz), new THREE.Vector3(-0.525, 0.086, fz));
  }
  const capGapLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(capFieldPts), capGapMat);
  resonatorGroup.add(capGapLines);

  // (b) Horizontal Readout Feedline (z = -1.04) with tapered bondpads — clear
  //     0.16 hanger gap above the top readout resonator segment (z = -0.88)
  const feedline = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.018, 0.042), goldMat);
  feedline.position.set(0, 0.084, -1.04);
  const feedPadL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), goldMat);
  feedPadL.position.set(-1.16, 0.084, -1.04);
  const feedPadR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), goldMat);
  feedPadR.position.set(1.16, 0.084, -1.04);
  resonatorGroup.add(feedline, feedPadL, feedPadR);

  // (c) Charge Drive Line (XY, West edge -> open capacitive stub at x = -0.68, z = 0.02)
  const chargeLineMat = new THREE.MeshStandardMaterial({
    color: 0xf4c772,
    emissive: 0x996518,
    emissiveIntensity: 0.45,
    metalness: 0.88,
    roughness: 0.2,
  });
  const chargeLine = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.018, 0.036), chargeLineMat);
  chargeLine.position.set(-0.95, 0.084, 0.02);
  const chargePad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), goldMat);
  chargePad.position.set(-1.16, 0.084, 0.02);
  // Open-ended capacitive coupling paddle (stops at x = -0.68, 0.18 gap from left qubit pad!)
  const chargeTip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.02, 0.12), chargeLineMat);
  chargeTip.position.set(-0.68, 0.084, 0.02);
  resonatorGroup.add(chargeLine, chargePad, chargeTip);

  // (d) Flux Bias Line (Z, East edge -> shorted return strap beside superinductor)
  const fluxLineMat = new THREE.MeshStandardMaterial({
    color: 0xd6e2ee,
    emissive: 0x2f6c8f,
    emissiveIntensity: 0.55,
    metalness: 0.88,
    roughness: 0.2,
  });
  const fluxTrace = buildFlatTrace(
    [
      [1.16, 0.34],
      [0.64, 0.34],
      [0.64, 0.54],
    ],
    0.017,
    fluxLineMat,
    0.085
  );
  const fluxPad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), goldMat);
  fluxPad.position.set(1.16, 0.084, 0.34);
  // Shorted-to-ground return bar at end of flux line (authentic inductive Z bias)
  const fluxShortBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.028), niobiumMat);
  fluxShortBar.position.set(0.64, 0.084, 0.55);
  resonatorGroup.add(fluxTrace, fluxPad, fluxShortBar);

  // Subtle inductive magnetic flux coupling arc (Phi_ext) linking flux line & superinductor
  const fluxLoopRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.005, 8, 36),
    cryoGlowMat
  );
  fluxLoopRing.position.set(0.49, 0.105, 0.36);
  fluxLoopRing.rotation.x = Math.PI / 2.6;
  fluxLoopRing.rotation.y = 0.35;
  resonatorGroup.add(fluxLoopRing);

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

  // 8 SMP/SMA Microwave Launcher Connectors — West & East ports aligned
  // directly to the chip's real Charge (XY), Flux (Z), and Readout IN/OUT pads!
  const launcherGroup = new THREE.Group();
  packageGroup.add(launcherGroup);
  const launcherGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.32, 16);
  const pinGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10);
  const launchers: { mesh: THREE.Group; basePos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  const sides = [
    { x: -0.7, z: -1.78, dx: 0, dz: -1, rx: Math.PI / 2, rz: 0 }, // 0: Aux N-W
    { x: 0.7, z: -1.78, dx: 0, dz: -1, rx: Math.PI / 2, rz: 0 },  // 1: Aux N-E
    { x: -0.7, z: 1.78, dx: 0, dz: 1, rx: Math.PI / 2, rz: 0 },   // 2: Aux S-W
    { x: 0.7, z: 1.78, dx: 0, dz: 1, rx: Math.PI / 2, rz: 0 },    // 3: Aux S-E
    { x: -1.78, z: -1.04, dx: -1, dz: 0, rx: 0, rz: Math.PI / 2 }, // 4: Readout IN (West-North)
    { x: -1.78, z: 0.02, dx: -1, dz: 0, rx: 0, rz: Math.PI / 2 },  // 5: Charge XY (West)
    { x: 1.78, z: -1.04, dx: 1, dz: 0, rx: 0, rz: Math.PI / 2 },   // 6: Readout OUT (East-North)
    { x: 1.78, z: 0.34, dx: 1, dz: 0, rx: 0, rz: Math.PI / 2 },    // 7: Flux Z (East)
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

  // Gold 25 um Wedge-Wirebond Arcs bridging chip perimeter bondpads -> SMP pins
  const wirebondGroup = new THREE.Group();
  packageGroup.add(wirebondGroup);
  const wirebondSpecs: Array<{ pad: [number, number]; pin: [number, number] }> = [
    { pad: [-1.16, 0.02], pin: [-1.42, 0.02] },   // Charge XY (West)
    { pad: [-1.16, -1.04], pin: [-1.42, -1.04] }, // Readout IN (West-North)
    { pad: [1.16, -1.04], pin: [1.42, -1.04] },   // Readout OUT (East-North)
    { pad: [1.16, 0.34], pin: [1.42, 0.34] },     // Flux Z (East)
  ];
  for (const wb of wirebondSpecs) {
    // Center signal wirebond + twin flanking ground-plane reference bonds
    for (const dz of [-0.045, 0.0, 0.045]) {
      const p0 = new THREE.Vector3(wb.pad[0], 0.095, wb.pad[1] + dz);
      const p2 = new THREE.Vector3(wb.pin[0], 0.06, wb.pin[1] + dz);
      const mid = new THREE.Vector3(
        (p0.x + p2.x) * 0.5,
        dz === 0 ? 0.23 : 0.19,
        (p0.z + p2.z) * 0.5
      );
      const wbCurve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
      const wbMesh = new THREE.Mesh(
        new THREE.TubeGeometry(wbCurve, 18, dz === 0 ? 0.0085 : 0.006, 6, false),
        goldMat
      );
      wirebondGroup.add(wbMesh);
    }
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

  // Port-Matched Semi-Rigid Coaxial Signal Chain + Cryogenic Readout Hardware:
  //   0: Charge Drive (XY, West)      — DOWN ↓ through 4 K & MXC attenuators
  //   1: Flux Bias (Z, East)          — DOWN ↓ through MXC low-pass filter
  //   2: Readout IN (West-North)      — DOWN ↓ through 4 K & MXC attenuators
  //   3: Readout OUT (East-North)     — UP ↑ through 15 mK Isolator/TWPA & 4 K HEMT LNA
  //   4..7: Auxiliary balanced cryo lines
  const coaxGroup = new THREE.Group();
  cryoGroup.add(coaxGroup);

  function buildCoaxCurve(endX: number, endZ: number, topScale = 0.76): THREE.CatmullRomCurve3 {
    const pts = [
      new THREE.Vector3(endX * topScale, 6.45, endZ * topScale),
      new THREE.Vector3(endX * (topScale - 0.04), 5.05, endZ * (topScale - 0.04)),
      new THREE.Vector3(endX * (topScale + 0.08), 3.85, endZ * (topScale + 0.08)),
      new THREE.Vector3(endX * (topScale + 0.04), 2.72, endZ * (topScale + 0.04)),
      new THREE.Vector3(endX * (topScale + 0.08), 1.66, endZ * (topScale + 0.08)),
      new THREE.Vector3(endX * 0.94, 0.78, endZ * 0.94),
      new THREE.Vector3(endX, 0.06, endZ),
    ];
    return new THREE.CatmullRomCurve3(pts);
  }

  const xyCurve = buildCoaxCurve(-1.66, 0.02, 0.78);       // Charge XY (West)
  const fluxCurve = buildCoaxCurve(1.66, 0.34, 0.78);      // Flux Z (East)
  const roInCurve = buildCoaxCurve(-1.66, -1.04, 0.72);    // Readout IN (West-North)
  const roOutCurve = buildCoaxCurve(1.66, -1.04, 0.72);    // Readout OUT (East-North)

  // Render active lines (RO OUT uses silvery superconducting NbTi coax look!)
  const coaxTubeDefs: Array<{ curve: THREE.CatmullRomCurve3; mat: THREE.Material; attAt: number[] }> = [
    { curve: xyCurve, mat: goldMat, attAt: [0.24, 0.72] },
    { curve: fluxCurve, mat: goldMat, attAt: [0.74] },
    { curve: roInCurve, mat: goldMat, attAt: [0.24, 0.72] },
    { curve: roOutCurve, mat: aluMat, attAt: [] }, // Output uses Isolator/TWPA + HEMT, no attenuators!
    // 4 subtle auxiliary lines on North & South flanks
    { curve: buildCoaxCurve(-0.7, -1.66, 0.74), mat: copperDarkMat, attAt: [0.25] },
    { curve: buildCoaxCurve(0.7, -1.66, 0.74), mat: copperDarkMat, attAt: [0.25] },
    { curve: buildCoaxCurve(-0.7, 1.66, 0.74), mat: copperDarkMat, attAt: [0.72] },
    { curve: buildCoaxCurve(0.7, 1.66, 0.74), mat: copperDarkMat, attAt: [0.72] },
  ];

  for (const def of coaxTubeDefs) {
    const tube = new THREE.Mesh(new THREE.TubeGeometry(def.curve, 60, 0.023, 8, false), def.mat);
    coaxGroup.add(tube);
    for (const u of def.attAt) {
      const pt = def.curve.getPoint(u);
      const att = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.24, 10), aluMat);
      att.position.copy(pt);
      coaxGroup.add(att);
    }
  }

  // Cryogenic Readout Output Hardware mounted directly on roOutCurve:
  // (a) 15 mK Isolator / TWPA block near Mixing Chamber flange (u = 0.74)
  const mxcIsolatorGroup = new THREE.Group();
  mxcIsolatorGroup.position.copy(roOutCurve.getPoint(0.74));
  const isoBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.22), goldMat);
  const isoTrim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.24), aluMat);
  isoTrim.position.y = 0.14;
  const isoGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.235), cryoGlowMat);
  mxcIsolatorGroup.add(isoBody, isoTrim, isoGlow);
  coaxGroup.add(mxcIsolatorGroup);

  // (b) 4 K HEMT Low-Noise Cryogenic Amplifier block bolted at 4 K stage (u = 0.24)
  const hemtGroup = new THREE.Group();
  hemtGroup.position.copy(roOutCurve.getPoint(0.24));
  const hemtBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.26), aluMat);
  const hemtFlange = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.32), goldMat);
  hemtFlange.position.y = 0.2;
  const hemtLed = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.275), cryoGlowMat);
  hemtGroup.add(hemtBody, hemtFlange, hemtLed);
  coaxGroup.add(hemtGroup);

  // Anchor helper nodes along XY Drive and Readout Out lines for CAD labels
  const xyAnchorNode = new THREE.Object3D();
  xyAnchorNode.position.copy(xyCurve.getPoint(0.48));
  coaxGroup.add(xyAnchorNode);

  const roOutAnchorNode = new THREE.Object3D();
  roOutAnchorNode.position.copy(roOutCurve.getPoint(0.36));
  coaxGroup.add(roOutAnchorNode);

  // ---------------------------------------------------------------------------
  // 6. Synchronized Bidirectional Microwave Pulses (3-Beat Measurement Cycle)
  //    Beat 1: Warm-Gold XY control pulse DOWN into Charge Line
  //    Beat 2: Cryo-Blue RO IN probe pulse DOWN into Readout Feedline -> ring-up
  //    Beat 3: Amplified Cryo-Blue -> Ivory RO OUT pulse UP through TWPA & 4K HEMT
  // ---------------------------------------------------------------------------
  const pulseGroup = new THREE.Group();
  root.add(pulseGroup);

  const pulseGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xf7b944,
    emissiveIntensity: 2.3,
    roughness: 0.12,
  });
  const pulseCryoMat = new THREE.MeshStandardMaterial({
    color: 0x9ce2ff,
    emissive: 0x79c8e5,
    emissiveIntensity: 2.0,
    roughness: 0.12,
  });
  const pulseAmpMat = new THREE.MeshStandardMaterial({
    color: 0xf0ede5,
    emissive: 0x9ce8ff,
    emissiveIntensity: 2.6,
    roughness: 0.1,
  });
  const pulseFluxMat = new THREE.MeshStandardMaterial({
    color: 0xc2d8eb,
    emissive: 0x79c8e5,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Elongated microwave packet capsules oriented along cable tangent
  const packetGeo = new THREE.CapsuleGeometry(0.052, 0.14, 8, 12);
  const xyPulse = new THREE.Mesh(packetGeo, pulseGoldMat);
  const roInPulse = new THREE.Mesh(packetGeo, pulseCryoMat);
  const roOutPulse = new THREE.Mesh(packetGeo, pulseAmpMat);
  const fluxPulse = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), pulseFluxMat);
  pulseGroup.add(xyPulse, roInPulse, roOutPulse, fluxPulse);

  // ---------------------------------------------------------------------------
  // 7. Horological Open Ring Cage — Kitaev Toric Code (T²)
  //    Pure torus only (no outer gimbal ring), finished with procedural
  //    brushed-metal micro-grain, CNC-smooth rings/ribs, normal-aligned
  //    octagonal watchmaker collets (A_v), bezel-set edge qubit jewels,
  //    framed smoked-sapphire plaquette crystals (B_p), interlocking logical
  //    cycles Z̄₁ (gold) & X̄₂ (cryo), and self-healing anyon syndrome pulse.
  // ---------------------------------------------------------------------------
  const latticeGroup = new THREE.Group();
  latticeGroup.position.set(0, 1.08, 0);
  root.add(latticeGroup);

  // Procedural brushed-metal bump/roughness texture for CNC horological finish
  function createBrushedMetalTexture(seed = 1): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    let s = seed * 9301 + 49297;
    const rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    for (let y = 0; y < size; y++) {
      const base = 112 + Math.floor(rand() * 34);
      ctx.fillStyle = `rgb(${base},${base},${base})`;
      ctx.fillRect(0, y, size, 1);
      // Fine micro-scratches along brushing direction
      for (let k = 0; k < 5; k++) {
        const x = rand() * size;
        const w = 18 + rand() * 84;
        const v = 90 + Math.floor(rand() * 85);
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        ctx.fillRect(x, y, w, 1);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 2);
    return tex;
  }

  // Subtle etched satin crystal texture for curved sapphire plaquette windows
  function createCrystalGrainTexture(): THREE.CanvasTexture {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#707070";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(215, 232, 248, 0.22)";
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  const brushedGoldTex = createBrushedMetalTexture(7);
  const brushedAluTex = createBrushedMetalTexture(19);
  const crystalGrainTex = createCrystalGrainTexture();

  const toricGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2c472,
    emissive: 0x3a2405,
    emissiveIntensity: 0.16,
    metalness: 0.95,
    roughness: 0.22,
    roughnessMap: brushedGoldTex,
    bumpMap: brushedGoldTex,
    bumpScale: 0.004,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.65,
  });

  const toricAluMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8e1ea,
    metalness: 0.92,
    roughness: 0.26,
    roughnessMap: brushedAluTex,
    bumpMap: brushedAluTex,
    bumpScale: 0.0045,
    clearcoat: 0.35,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.5,
  });

  const colletMat = new THREE.MeshPhysicalMaterial({
    color: 0xc98a42,
    metalness: 0.94,
    roughness: 0.2,
    clearcoat: 0.5,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.5,
  });

  // Tilted horological frame — pure torus silhouette, no outer ring
  const toricTiltGroup = new THREE.Group();
  toricTiltGroup.rotation.set(0.36, 0.0, -0.19);
  latticeGroup.add(toricTiltGroup);

  const R_TORUS = 1.08;
  const r_TORUS = 0.35;
  const N_MAJ = 12;
  const N_MIN = 6;

  // Main spinning torus cage
  const toricSpinGroup = new THREE.Group();
  toricTiltGroup.add(toricSpinGroup);

  function torusPoint(u: number, v: number, rOffset = 0): THREE.Vector3 {
    const rr = r_TORUS + rOffset;
    const rad = R_TORUS + rr * Math.cos(v);
    return new THREE.Vector3(rad * Math.cos(u), rr * Math.sin(v), rad * Math.sin(u));
  }

  function torusNormal(u: number, v: number): THREE.Vector3 {
    return new THREE.Vector3(Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)).normalize();
  }

  // Subtle inner satin core silhouette (very faint dark sapphire depth so the
  // open cage still lets light through while giving refined volumetric body)
  const coreVeilMat = new THREE.MeshPhysicalMaterial({
    color: 0x162b42,
    metalness: 0.1,
    roughness: 0.2,
    roughnessMap: crystalGrainTex,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.11,
    side: THREE.FrontSide,
    depthWrite: false,
  });
  const coreVeil = new THREE.Mesh(
    new THREE.TorusGeometry(R_TORUS, r_TORUS - 0.018, 28, 96),
    coreVeilMat
  );
  coreVeil.rotation.x = Math.PI / 2;
  toricSpinGroup.add(coreVeil);

  // 6 CNC-finished brushed-gold equatorial toroidal rings + twin micro-fillets
  for (let j = 0; j < N_MIN; j++) {
    const v = (j / N_MIN) * Math.PI * 2;
    const ringR = R_TORUS + r_TORUS * Math.cos(v);
    const ringY = r_TORUS * Math.sin(v);
    const eqRing = new THREE.Mesh(
      new THREE.TorusGeometry(ringR, 0.0155, 16, 112),
      toricGoldMat
    );
    eqRing.rotation.x = Math.PI / 2;
    eqRing.position.y = ringY;
    toricSpinGroup.add(eqRing);

    // Subtle inset brushed-aluminium inner rail accent for double-stepped finishing
    const innerR = R_TORUS + (r_TORUS - 0.014) * Math.cos(v);
    const innerY = (r_TORUS - 0.014) * Math.sin(v);
    const trimRail = new THREE.Mesh(
      new THREE.TorusGeometry(innerR, 0.0055, 8, 96),
      toricAluMat
    );
    trimRail.rotation.x = Math.PI / 2;
    trimRail.position.y = innerY;
    toricSpinGroup.add(trimRail);
  }

  // 12 brushed-aluminium poloidal meridian ribs (CNC-smooth tubular sections)
  for (let i = 0; i < N_MAJ; i++) {
    const u = (i / N_MAJ) * Math.PI * 2;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(r_TORUS, 0.014, 16, 60),
      toricAluMat
    );
    rib.position.set(R_TORUS * Math.cos(u), 0, R_TORUS * Math.sin(u));
    rib.rotation.y = -u;
    toricSpinGroup.add(rib);
  }

  // Vertex star-operator (A_v) machined octagonal bezel collets flush to surface normal
  const upVec = new THREE.Vector3(0, 1, 0);
  const colletGeo = new THREE.CylinderGeometry(0.027, 0.031, 0.018, 8);
  const pinCapGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.024, 8);
  for (let i = 0; i < N_MAJ; i++) {
    const u = (i / N_MAJ) * Math.PI * 2;
    for (let j = 0; j < N_MIN; j++) {
      const v = (j / N_MIN) * Math.PI * 2;
      const pos = torusPoint(u, v, 0.002);
      const norm = torusNormal(u, v);
      const q = new THREE.Quaternion().setFromUnitVectors(upVec, norm);

      const collet = new THREE.Mesh(colletGeo, colletMat);
      collet.position.copy(pos);
      collet.quaternion.copy(q);
      toricSpinGroup.add(collet);

      const cap = new THREE.Mesh(pinCapGeo, toricAluMat);
      cap.position.copy(pos);
      cap.quaternion.copy(q);
      toricSpinGroup.add(cap);
    }
  }

  // Bezel-set edge physical qubit jewels (gold cup setting + faceted stone on edges)
  const qubitNodes: THREE.Mesh[] = [];
  const jewelCupGeo = new THREE.CylinderGeometry(0.031, 0.025, 0.016, 8);
  const jewelStoneGeo = new THREE.OctahedronGeometry(0.026, 0);
  const jewelSapphireMat = new THREE.MeshPhysicalMaterial({
    color: 0x4b93d4,
    emissive: 0x153a5e,
    emissiveIntensity: 0.6,
    metalness: 0.18,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.75,
  });

  function addBezelJewel(u: number, v: number, stoneMat: THREE.Material) {
    const pos = torusPoint(u, v, 0.006);
    const norm = torusNormal(u, v);
    const q = new THREE.Quaternion().setFromUnitVectors(upVec, norm);

    const cup = new THREE.Mesh(jewelCupGeo, toricGoldMat);
    cup.position.copy(pos);
    cup.quaternion.copy(q);
    toricSpinGroup.add(cup);

    const stone = new THREE.Mesh(jewelStoneGeo, stoneMat);
    stone.position.copy(torusPoint(u, v, 0.018));
    stone.quaternion.copy(q);
    toricSpinGroup.add(stone);
    qubitNodes.push(stone);
  }

  for (let i = 0; i < N_MAJ; i++) {
    const u = (i / N_MAJ) * Math.PI * 2;
    const uMid = ((i + 0.5) / N_MAJ) * Math.PI * 2;
    for (let j = 0; j < N_MIN; j++) {
      const v = (j / N_MIN) * Math.PI * 2;
      const vMid = ((j + 0.5) / N_MIN) * Math.PI * 2;
      if (j % 2 === 0) {
        addBezelJewel(uMid, v, (i + j) % 2 === 0 ? niobiumMat : jewelSapphireMat);
      }
      if (i % 2 === 0) {
        addBezelJewel(u, vMid, j % 2 === 0 ? toricGoldMat : jewelSapphireMat);
      }
    }
  }

  // Floating curved smoked-sapphire plaquette windows (B_p = prod Z_e) with
  // micro-etched crystal finish + hairline satin bezel frames
  const plaqMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a5c8a,
    emissive: 0x102942,
    emissiveIntensity: 0.42,
    metalness: 0.14,
    roughness: 0.16,
    roughnessMap: crystalGrainTex,
    bumpMap: crystalGrainTex,
    bumpScale: 0.002,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const plaqFrameMat = new THREE.LineBasicMaterial({
    color: 0xe6c78c,
    transparent: true,
    opacity: 0.42,
  });

  for (let i = 0; i < N_MAJ; i++) {
    for (let j = 0; j < N_MIN; j++) {
      if ((i + j) % 2 !== 0) continue;
      const u0 = ((i + 0.14) / N_MAJ) * Math.PI * 2;
      const u1 = ((i + 0.86) / N_MAJ) * Math.PI * 2;
      const v0 = ((j + 0.15) / N_MIN) * Math.PI * 2;
      const v1 = ((j + 0.85) / N_MIN) * Math.PI * 2;
      const segs = 6;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      for (let a = 0; a <= segs; a++) {
        const fa = a / segs;
        const uu = lerp(u0, u1, fa);
        for (let b = 0; b <= segs; b++) {
          const fb = b / segs;
          const vv = lerp(v0, v1, fb);
          const pt = torusPoint(uu, vv, -0.003);
          positions.push(pt.x, pt.y, pt.z);
          uvs.push(fa, fb);
        }
      }
      for (let a = 0; a < segs; a++) {
        for (let b = 0; b < segs; b++) {
          const row1 = a * (segs + 1);
          const row2 = (a + 1) * (segs + 1);
          indices.push(row1 + b, row2 + b, row1 + b + 1);
          indices.push(row1 + b + 1, row2 + b, row2 + b + 1);
        }
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      pGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      pGeo.setIndex(indices);
      pGeo.computeVertexNormals();
      toricSpinGroup.add(new THREE.Mesh(pGeo, plaqMat));

      // Fine chamfered perimeter bezel frame tracing the curved crystal window
      const borderPts: THREE.Vector3[] = [];
      for (let k = 0; k <= segs; k++) borderPts.push(torusPoint(lerp(u0, u1, k / segs), v0, 0.001));
      for (let k = 1; k <= segs; k++) borderPts.push(torusPoint(u1, lerp(v0, v1, k / segs), 0.001));
      for (let k = 1; k <= segs; k++) borderPts.push(torusPoint(lerp(u1, u0, k / segs), v1, 0.001));
      for (let k = 1; k < segs; k++) borderPts.push(torusPoint(u0, lerp(v1, v0, k / segs), 0.001));
      toricSpinGroup.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(borderPts), plaqFrameMat));
    }
  }

  // Non-contractible topological logical cycle 1 (Z̄₁ — luminous gold equatorial filament)
  const logicalGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xf4be60,
    emissiveIntensity: 1.55,
    metalness: 0.45,
    roughness: 0.14,
  });
  const vLogical = (1 / N_MIN) * Math.PI * 2;
  const z1Pts: THREE.Vector3[] = [];
  for (let k = 0; k < 112; k++) {
    z1Pts.push(torusPoint((k / 112) * Math.PI * 2, vLogical, 0.022));
  }
  const z1Curve = new THREE.CatmullRomCurve3(z1Pts, true);
  toricSpinGroup.add(new THREE.Mesh(new THREE.TubeGeometry(z1Curve, 112, 0.017, 10, true), logicalGoldMat));

  // Non-contractible topological logical cycle 2 (X̄₂ — cryo-blue poloidal filament)
  const uLogical = (2 / N_MAJ) * Math.PI * 2;
  const x2Pts: THREE.Vector3[] = [];
  for (let k = 0; k < 64; k++) {
    x2Pts.push(torusPoint(uLogical, (k / 64) * Math.PI * 2, 0.023));
  }
  const x2Curve = new THREE.CatmullRomCurve3(x2Pts, true);
  toricSpinGroup.add(new THREE.Mesh(new THREE.TubeGeometry(x2Curve, 72, 0.018, 10, true), cryoGlowMat));

  // Orbiting logical excitation beads riding along Z̄₁ and X̄₂
  const logicalBeadGeo = new THREE.SphereGeometry(0.044, 14, 14);
  const z1Bead = new THREE.Mesh(logicalBeadGeo, logicalGoldMat);
  const x2Bead = new THREE.Mesh(logicalBeadGeo, cryoGlowMat);
  toricSpinGroup.add(z1Bead, x2Bead);

  // Self-healing anyon syndrome pair (e₁, e₂) + minimal-weight geodesic recovery arc
  const anyonMat = new THREE.MeshStandardMaterial({
    color: 0xc2f0ff,
    emissive: 0x79c8e5,
    emissiveIntensity: 2.2,
    transparent: true,
    opacity: 0,
  });
  const recoveryMat = new THREE.MeshStandardMaterial({
    color: 0xffe0a3,
    emissive: 0xf0be68,
    emissiveIntensity: 2.0,
    transparent: true,
    opacity: 0,
  });
  const uSyndrome = (8 / N_MAJ) * Math.PI * 2;
  const vSynA = 0;
  const vSynB = (2 / N_MIN) * Math.PI * 2;
  const anyonA = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 14), anyonMat);
  const anyonB = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 14), anyonMat);
  anyonA.position.copy(torusPoint(uSyndrome, vSynA, 0.025));
  anyonB.position.copy(torusPoint(uSyndrome, vSynB, 0.025));
  const synArcPts: THREE.Vector3[] = [];
  for (let k = 0; k <= 24; k++) {
    synArcPts.push(torusPoint(uSyndrome, lerp(vSynA, vSynB, k / 24), 0.025));
  }
  const recoveryArc = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(synArcPts), 28, 0.017, 10, false),
    recoveryMat
  );
  toricSpinGroup.add(anyonA, anyonB, recoveryArc);

  // ---------------------------------------------------------------------------
  // Engineering Callout Anchors (projected to screen coordinates every frame)
  // ---------------------------------------------------------------------------
  const anchors: AnchorDef[] = [
    {
      id: "sapphire",
      label: "SAPPHIRE DIE",
      detail: "c-plane Al₂O₃ · Etched Nb",
      target: chipMesh,
      localOffset: new THREE.Vector3(1.22, 0.08, 1.15),
      start: 0.0,
      end: 0.24,
    },
    {
      id: "junction",
      label: "Al/AlOₓ/Al JUNCTION",
      detail: "E-beam shadow-evap · E_J",
      target: jjBarrier,
      localOffset: new THREE.Vector3(0.0, 0.08, 0.0),
      start: 0.14,
      end: 0.36,
    },
    {
      id: "superinductor",
      label: "SUPERINDUCTOR",
      detail: "E-beam JJ array (N = 16)",
      target: superinductorGroup,
      localOffset: new THREE.Vector3(0.22, 0.08, 0.36),
      start: 0.16,
      end: 0.38,
    },
    {
      id: "resonator",
      label: "READOUT RESONATOR",
      detail: "λ/4 CPW · Capacitive gap",
      target: resReadout,
      localOffset: new THREE.Vector3(0.0, 0.06, -0.62),
      start: 0.3,
      end: 0.56,
    },
    {
      id: "charge-line",
      label: "CHARGE LINE (XY)",
      detail: "Capacitive drive · Open stub",
      target: chargeTip,
      localOffset: new THREE.Vector3(-0.18, 0.06, 0.0),
      start: 0.32,
      end: 0.56,
    },
    {
      id: "flux-line",
      label: "FLUX LINE (Z)",
      detail: "Shorted loop · Mutual Φ_ext",
      target: fluxShortBar,
      localOffset: new THREE.Vector3(0.18, 0.06, -0.1),
      start: 0.32,
      end: 0.56,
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
      end: 0.9,
    },
    {
      id: "hemt",
      label: "4 K HEMT AMP",
      detail: "Cryo LNA · +38 dB ↑",
      target: hemtGroup,
      localOffset: new THREE.Vector3(0.24, 0.05, 0.0),
      start: 0.72,
      end: 1.1,
    },
    {
      id: "isolator",
      label: "MXC ISOLATOR / TWPA",
      detail: "15 mK · Readout chain",
      target: mxcIsolatorGroup,
      localOffset: new THREE.Vector3(0.22, 0.0, 0.0),
      start: 0.76,
      end: 1.1,
    },
    {
      id: "xy-drive",
      label: "XY DRIVE ↓",
      detail: "Charge input · Attenuated",
      target: xyAnchorNode,
      localOffset: new THREE.Vector3(-0.18, 0.0, 0.0),
      start: 0.78,
      end: 1.1,
    },
    {
      id: "ro-out",
      label: "READOUT OUT ↑",
      detail: "Amplified return signal",
      target: roOutAnchorNode,
      localOffset: new THREE.Vector3(0.2, 0.0, 0.0),
      start: 0.8,
      end: 1.1,
    },
    {
      id: "lattice-intro",
      label: "TORIC CODE · T²",
      detail: "Logical cycles Z̄₁ · X̄₂",
      target: latticeGroup,
      localOffset: new THREE.Vector3(1.18, 0.18, 0.65),
      start: 0.0,
      end: 0.14,
    },
    {
      id: "lattice",
      label: "TORIC CODE · T²",
      detail: "Topological QEC layer",
      target: latticeGroup,
      localOffset: new THREE.Vector3(1.18, -0.05, 0.65),
      start: 0.87,
      end: 1.1,
    },
  ];

  // Camera keyframes along the scroll journey — pulled back cleanly in
  // Chapters 05-07 so the full dilution refrigerator stack (50 K -> 15 mK)
  // and floating stabilizer lattice stay inside the frame.
  const camKeys = [
    { t: 0.0, pos: new THREE.Vector3(3.45, 3.7, 5.75), look: new THREE.Vector3(0.15, 0.45, 0.0) },
    { t: 0.22, pos: new THREE.Vector3(1.4, 2.25, 2.75), look: new THREE.Vector3(0.05, 0.08, 0.1) },
    { t: 0.4, pos: new THREE.Vector3(-2.3, 2.8, 3.55), look: new THREE.Vector3(0.0, 0.05, -0.22) },
    { t: 0.56, pos: new THREE.Vector3(4.6, 2.85, 6.2), look: new THREE.Vector3(0.0, 0.15, 0.0) },
    { t: 0.72, pos: new THREE.Vector3(8.6, 5.4, 12.8), look: new THREE.Vector3(0.0, 2.85, 0.0) },
    { t: 0.86, pos: new THREE.Vector3(-7.4, 3.8, 10.6), look: new THREE.Vector3(0.0, 2.1, 0.0) },
    { t: 1.0, pos: new THREE.Vector3(7.3, 2.25, 11.4), look: new THREE.Vector3(0.0, 0.92, 0.0) },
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
    // 1. Bare sapphire die -> sputtered Nb/Ta ground plane with RIE-etched trenches
    const chipIntro = easeOutCubic(smooth(0.0, 0.1, p + 0.06));
    chipGroup.scale.setScalar(lerp(0.86, 1.0, chipIntro));
    chipGroup.position.y = Math.sin(timeSec * 0.65) * 0.03 * (1 - smooth(0.55, 0.72, p));

    // Lithographic ground plane & etched pockets reveal cleanly as you descend into fab
    const fabT = easeOutCubic(smooth(0.09, 0.22, p));
    groundPlaneMat.opacity = fabT;
    groundPlaneMesh.visible = fabT > 0.01;

    // 2. Optical capacitor pads & E-beam Dolan Josephson junction assemble (0.12 -> 0.28)
    const padT = easeOutCubic(smooth(0.11, 0.24, p));
    padLeft.position.set(lerp(-0.92, -0.32, padT), lerp(0.55, 0.085, padT), 0.02);
    padRight.position.set(lerp(0.92, 0.32, padT), lerp(0.55, 0.085, padT), 0.02);
    qubitGroup.visible = p > 0.08;
    padLeft.scale.setScalar(Math.max(0.001, padT));
    padRight.scale.setScalar(Math.max(0.001, padT));

    const jjT = easeOutCubic(smooth(0.15, 0.26, p));
    jjGroup.position.y = lerp(0.65, 0.0, jjT);
    jjGroup.scale.setScalar(Math.max(0.001, jjT));
    jjBarrier.scale.y = 1 + Math.sin(timeSec * 3.0) * 0.18;

    // E-beam 16-junction superinductor chain reveals sequentially
    const indT = smooth(0.18, 0.31, p);
    superinductorGroup.visible = indT > 0.01;
    arcMesh.scale.setScalar(Math.max(0.001, easeOutCubic(indT)));
    jjArrayItems.forEach((seg, idx) => {
      const st = easeOutCubic(smooth((idx / jjArrayCount) * 0.7, (idx / jjArrayCount) * 0.7 + 0.3, indT));
      seg.visible = st > 0.01;
      seg.position.y = lerp(0.42, 0.086, st);
      seg.scale.setScalar(Math.max(0.001, st));
    });

    // 3. Single Readout Resonator + Charge Line (XY) + Flux Line (Z) emerge (0.28 -> 0.44)
    const resT = easeOutCubic(smooth(0.26, 0.42, p));
    resonatorGroup.visible = resT > 0.01;
    resonatorGroup.position.y = lerp(0.24, 0.0, resT);
    resonatorGroup.scale.set(1, Math.max(0.001, resT), 1);

    const pulseEnergy = smooth(0.76, 0.88, p);
    resMat.emissiveIntensity = lerp(0.75, 2.2, pulseEnergy) + Math.sin(timeSec * 4.0) * 0.3 * pulseEnergy;
    chargeLineMat.emissiveIntensity = lerp(0.35, 1.35, pulseEnergy) + Math.sin(timeSec * 5.2 + 1.1) * 0.25 * pulseEnergy;
    fluxLineMat.emissiveIntensity = lerp(0.45, 1.4, pulseEnergy) + Math.sin(timeSec * 3.2 + 2.0) * 0.22 * pulseEnergy;
    fluxLoopRing.scale.setScalar(0.92 + 0.14 * Math.sin(timeSec * 2.6));
    capGapMat.opacity = (0.35 + 0.28 * Math.sin(timeSec * 3.4)) * resT;

    // 4. Sample box & radial SMP launchers assemble (0.45 -> 0.62)
    const pkgT = easeOutCubic(smooth(0.45, 0.6, p));
    packageGroup.visible = pkgT > 0.01;
    packageGroup.position.y = lerp(-2.2, 0.0, pkgT);
    packageGroup.scale.setScalar(lerp(0.88, 1.0, pkgT));

    const lT = easeOutCubic(smooth(0.5, 0.63, p));
    launchers.forEach(({ mesh, basePos, dir }) => {
      mesh.position.copy(basePos).addScaledVector(dir, lerp(1.5, 0.0, lT));
    });
    const wbT = easeOutCubic(smooth(0.56, 0.66, p));
    wirebondGroup.visible = wbT > 0.01;
    wirebondGroup.scale.set(1, Math.max(0.001, wbT), 1);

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

    // 6. Synchronized 3-Beat Bidirectional Measurement Cycle (4.8 s loop, p > 0.72)
    pulseGroup.visible = p > 0.72;
    if (pulseGroup.visible) {
      const cyc = (timeSec % 4.8) / 4.8;
      const orientPacket = (mesh: THREE.Mesh, curve: THREE.CatmullRomCurve3, u: number, reverse = false) => {
        const clampedU = clamp01(u);
        mesh.position.copy(curve.getPoint(clampedU));
        const tan = curve.getTangent(clampedU);
        if (reverse) tan.negate();
        mesh.quaternion.setFromUnitVectors(upVec, tan.normalize());
      };

      // Beat 1 (0.00 -> 0.36): Gold XY control drive pulse travels DOWN to Charge Line
      if (cyc < 0.36) {
        const u = cyc / 0.36;
        xyPulse.visible = true;
        orientPacket(xyPulse, xyCurve, u, false);
        xyPulse.scale.setScalar((0.7 + 0.45 * Math.sin(u * Math.PI)) * pulseEnergy);
      } else {
        xyPulse.visible = false;
      }

      // Beat 1 arrival response: Charge Line & JJ flare warm gold (0.30 -> 0.44)
      const xyFlare = smooth(0.29, 0.35, cyc) * (1 - smooth(0.37, 0.46, cyc));
      chargeLineMat.emissiveIntensity = lerp(0.35, 2.2, Math.max(pulseEnergy * 0.35, xyFlare));

      // Beat 2 (0.32 -> 0.64): Cryo-Blue readout probe travels DOWN to Readout IN
      if (cyc >= 0.32 && cyc < 0.64) {
        const u = (cyc - 0.32) / 0.32;
        roInPulse.visible = true;
        orientPacket(roInPulse, roInCurve, u, false);
        roInPulse.scale.setScalar((0.68 + 0.4 * Math.sin(u * Math.PI)) * pulseEnergy);
      } else {
        roInPulse.visible = false;
      }

      // Beat 2 arrival response: Readout Resonator rings up bright Cryo Blue (0.54 -> 0.70)
      const roRingUp = smooth(0.53, 0.6, cyc) * (1 - smooth(0.64, 0.74, cyc));
      resMat.emissiveIntensity = lerp(0.75, 2.8, Math.max(pulseEnergy * 0.45, roRingUp));

      // Beat 3 (0.58 -> 0.98): Amplified Readout return pulse travels UPWARD (u: 1 -> 0)!
      // Visibly grows & brightens past the 15 mK Isolator/TWPA (u < 0.74) and
      // blazes past the 4 K HEMT Low-Noise Amplifier (u < 0.24)!
      if (cyc >= 0.58 && cyc < 0.98) {
        const frac = (cyc - 0.58) / 0.4;
        const u = 1.0 - frac; // UPWARD from chip (1.0) to 300 K (0.0)
        roOutPulse.visible = true;
        orientPacket(roOutPulse, roOutCurve, u, true);
        const twpaBoost = smooth(0.78, 0.68, u);
        const hemtBoost = smooth(0.28, 0.18, u);
        const ampScale = (0.72 + 0.34 * twpaBoost + 0.58 * hemtBoost) * pulseEnergy;
        roOutPulse.scale.setScalar(ampScale);
        pulseAmpMat.emissiveIntensity = 1.6 + 0.75 * twpaBoost + 1.45 * hemtBoost;
      } else {
        roOutPulse.visible = false;
      }

      // Steady slow Flux Z bias modulation pulse drifting DOWN into East Flux Line
      const fluxU = (timeSec * 0.2) % 1.0;
      fluxPulse.visible = true;
      fluxPulse.position.copy(fluxCurve.getPoint(fluxU));
      fluxPulse.scale.setScalar((0.65 + 0.3 * Math.sin(fluxU * Math.PI)) * pulseEnergy);
    }

    // 7. Horological Toric Code (T²) tourbillon bookend:
    //    - Intro (0.00 -> 0.14): hovers above the bare sapphire die
    //    - Finale (0.86 -> 1.00): re-emerges beneath the 15 mK chip package
    const introLat = 1 - smooth(0.08, 0.2, p);
    const finaleLat = easeOutCubic(smooth(0.86, 0.98, p));
    const latVis = Math.max(introLat, finaleLat);
    latticeGroup.visible = latVis > 0.01;
    if (introLat >= finaleLat) {
      latticeGroup.position.y = lerp(1.08, 2.0, 1 - introLat) + Math.sin(timeSec * 1.0) * 0.035;
      latticeGroup.scale.setScalar(Math.max(0.001, lerp(0.86, 1.04, 1 - introLat)) * introLat);
    } else {
      latticeGroup.position.y = lerp(-2.3, -1.16, finaleLat) + Math.sin(timeSec * 1.0) * 0.035;
      latticeGroup.scale.setScalar(Math.max(0.001, 0.85 * finaleLat));
    }
    // Smooth horological rotation of the pure Toric Code torus
    toricSpinGroup.rotation.y = timeSec * 0.22;
    toricTiltGroup.rotation.x = 0.36 + Math.sin(timeSec * 0.55) * 0.045;

    // Orbiting logical excitations along non-contractible cycles Z̄₁ and X̄₂
    z1Bead.position.copy(z1Curve.getPoint((timeSec * 0.13) % 1.0));
    x2Bead.position.copy(x2Curve.getPoint((timeSec * 0.21 + 0.35) % 1.0));

    // Self-healing anyon syndrome cycle (5.2s period: pair creation -> MWPM geodesic -> quench)
    const synPhase = (timeSec % 5.2) / 5.2;
    const anyonAlpha = smooth(0.15, 0.28, synPhase) * (1 - smooth(0.72, 0.86, synPhase));
    const arcAlpha = smooth(0.36, 0.52, synPhase) * (1 - smooth(0.7, 0.84, synPhase));
    anyonMat.opacity = anyonAlpha * 0.95 * latVis;
    recoveryMat.opacity = arcAlpha * 0.9 * latVis;
    const anyonScale = (0.75 + 0.45 * anyonAlpha) * latVis;
    anyonA.scale.setScalar(Math.max(0.001, anyonScale));
    anyonB.scale.setScalar(Math.max(0.001, anyonScale));

    qubitNodes.forEach((n, i) => {
      const s = 1 + 0.1 * Math.sin(timeSec * 2.4 + i * 0.7) * latVis;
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
    fabTex.colTex.dispose();
    fabTex.bumpTex.dispose();
    fabTex.roughTex.dispose();
    brushedGoldTex.dispose();
    brushedAluTex.dispose();
    crystalGrainTex.dispose();
    envTarget.dispose();
    renderer.dispose();
    scene.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.LineSegments ||
        obj instanceof THREE.LineLoop
      ) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    canvas.remove();
  }

  return { setSize, setProgress, setPointer, render, dispose, canvas };
}
