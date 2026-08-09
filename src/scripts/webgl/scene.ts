/**
 * Three.js scene setup for the hero phase-field canvas.
 *
 * IMPORTANT: this module does `import * as THREE from "three"` at the top
 * level, so it must ONLY ever be reached via a dynamic `import("./scene")`
 * from init.ts — never import this file statically from an .astro
 * frontmatter or a page-level script, or three.js lands in the initial
 * bundle (Global Constraint 5).
 */
import * as THREE from "three";
import { vertexShader, fragmentShader } from "./shader";

export interface HeroScene {
  setSize: (w: number, h: number) => void;
  setPointer: (x: number, y: number) => void;
  setScroll: (p: number) => void;
  render: (time: number) => void;
  refreshColors: () => void;
  dispose: () => void;
  canvas: HTMLCanvasElement;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see three-shim.d.ts
function readColorToken(name: string): any {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  // Fallback must stay on-palette (Constraint 1): --ink, not an arbitrary
  // hardcoded black, in case a token fails to resolve.
  const c = new THREE.Color(raw || "#2b2b2b");
  return new THREE.Vector3(c.r, c.g, c.b);
}

export function createHeroScene(container: HTMLElement): HeroScene {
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
    antialias: false,
    alpha: false,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uInk: { value: readColorToken("--ink") },
    uCream: { value: readColorToken("--cream") },
    uAccent: { value: readColorToken("--accent") },
    uAccentSecondary: { value: readColorToken("--accent-secondary") },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

  const geometry = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  function setSize(w: number, h: number) {
    renderer.setSize(w, h, false);
    uniforms.uResolution.value.set(w, h);
  }

  function setPointer(x: number, y: number) {
    uniforms.uPointer.value.set(x, y);
  }

  function setScroll(p: number) {
    uniforms.uScroll.value = p;
  }

  function render(time: number) {
    uniforms.uTime.value = time;
    renderer.render(scene, camera);
  }

  function refreshColors() {
    uniforms.uInk.value = readColorToken("--ink");
    uniforms.uCream.value = readColorToken("--cream");
    uniforms.uAccent.value = readColorToken("--accent");
    uniforms.uAccentSecondary.value = readColorToken("--accent-secondary");
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    canvas.remove();
  }

  return { setSize, setPointer, setScroll, render, refreshColors, dispose, canvas };
}
