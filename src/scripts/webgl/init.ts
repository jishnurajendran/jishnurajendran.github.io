/**
 * Guarded mount point for the hero WebGL canvas. This module is intentionally
 * tiny and has NO top-level `three` import — `./scene` (which does) is only
 * ever reached through a dynamic `import()` inside `mountHeroCanvas`, so
 * three.js is fully code-split out of the initial bundle (Global Constraint 5).
 *
 * Guards enforced here, all required by Global Constraint 4:
 *  - viewport width >= 768px
 *  - navigator.hardwareConcurrency > 4
 *  - prefers-reduced-motion: reduce is NOT set
 * If any guard fails, the poster <img> stays as the permanent visual and no
 * canvas is ever created (no layout is affected either way — see Hero.astro).
 *
 * The raf loop pauses (not destroys) whenever the hero leaves the viewport
 * (IntersectionObserver) or the tab is hidden (visibilitychange), and resumes
 * when both are true again.
 */
import { onScrollProgress } from "../motion/reveal";
import type { HeroScene } from "./scene";

export interface HeroCanvasHandle {
  destroy: () => void;
}

function shouldMount(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (window.innerWidth < 768) return false;
  // Task 8 fix (deferred-minor T4): undefined hardwareConcurrency previously
  // fell back to 8 (fail-open, mounts WebGL on an unknown-capability device).
  // Constraint 4 is a mount gate, not an unmount gate, so an unknown value
  // should fail closed to the poster-only path instead.
  const cores = navigator.hardwareConcurrency ?? 4;
  if (cores <= 4) return false;
  if (!window.WebGLRenderingContext) return false;
  return true;
}

export async function mountHeroCanvas(
  container: HTMLElement,
  posterImg: HTMLImageElement
): Promise<HeroCanvasHandle | null> {
  if (!shouldMount()) return null;

  const { createHeroScene } = await import("./scene");

  let scene: HeroScene;
  try {
    scene = createHeroScene(container);
  } catch {
    // WebGL context creation can still fail (driver denylist, etc.) even
    // after the feature-detect above — fail soft, poster stays visible.
    return null;
  }

  const resize = () => {
    const rect = container.getBoundingClientRect();
    scene.setSize(rect.width, rect.height);
  };
  resize();
  window.addEventListener("resize", resize);

  const pointer = { x: 0, y: 0 };
  const onPointerMove = (e: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    scene.setPointer(pointer.x, pointer.y);
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  const scrollHandle = onScrollProgress(container, (p) => scene.setScroll(p));

  const onThemeChange = () => scene.refreshColors();
  document.addEventListener("cryostat:theme-change", onThemeChange);

  let rafId = 0;
  let running = false;
  const start = performance.now();

  function frame(now: number) {
    scene.render((now - start) / 1000);
    rafId = requestAnimationFrame(frame);
  }

  function play() {
    if (running) return;
    running = true;
    rafId = requestAnimationFrame(frame);
  }

  function pause() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(rafId);
  }

  let inViewport = false;
  const io = new IntersectionObserver(
    ([entry]) => {
      inViewport = entry.isIntersecting;
      if (inViewport && !document.hidden) {
        play();
        canvasFadeIn();
      } else {
        pause();
      }
    },
    { threshold: 0 }
  );
  io.observe(container);

  const onVisibility = () => {
    if (document.hidden) pause();
    else if (inViewport) play();
  };
  document.addEventListener("visibilitychange", onVisibility);

  let faded = false;
  function canvasFadeIn() {
    if (faded) return;
    faded = true;
    scene.canvas.style.opacity = "0";
    scene.canvas.style.transition = "opacity 600ms ease";
    requestAnimationFrame(() => {
      scene.canvas.style.opacity = "1";
      // Poster stays in the DOM underneath (zero CLS: canvas is absolutely
      // positioned over it, container size is driven by the poster's own
      // intrinsic aspect ratio via CSS, not by canvas mount).
      posterImg.setAttribute("aria-hidden", "true");
    });
  }

  function destroy() {
    pause();
    io.disconnect();
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("cryostat:theme-change", onThemeChange);
    scrollHandle.kill();
    scene.dispose();
  }

  return { destroy };
}
