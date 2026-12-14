"use client";

import { useEffect, useRef } from "react";

type AmbientSpeck = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  driftVx: number;
  driftVy: number;
  size: number;
  phase: number;
  twinkleSpeed: number;
  paletteIndex: number;
};

const DARK_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [255, 255, 255],
  [186, 230, 253],
  [56, 189, 248],
  [255, 210, 63],
  [241, 90, 36],
  [179, 184, 243],
];

const LIGHT_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [14, 165, 233],
  [37, 99, 235],
  [241, 90, 36],
  [234, 179, 8],
  [124, 92, 230],
  [100, 116, 139],
];

/**
 * Ultra-lightweight, fixed site-wide ambient stardust background (~40-88 tiny specks)
 * with subtle cursor repulsion and glow. Auto-pauses when hidden, fullscreen, or reduced-motion.
 */
export default function AmbientCursorBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const readIsDark = () =>
      document.documentElement.getAttribute("data-theme") === "dark" &&
      document.documentElement.getAttribute("data-admin-route") !== "true";

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const navConn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const lowEndDevice = Boolean(navConn?.saveData) || (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2);

    let isDark = readIsDark();
    let reduceMotion = motionQuery.matches || lowEndDevice;
    let hasFinePointer = finePointerQuery.matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastTime = performance.now();
    let specks: AmbientSpeck[] = [];

    const pointer = {
      active: false,
      targetX: -9999,
      targetY: -9999,
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
    };

    const seedSpecks = (w: number, h: number) => {
      const count = w >= 1200 ? 88 : w >= 768 ? 62 : 40;
      const next: AmbientSpeck[] = [];
      for (let i = 0; i < count; i++) {
        next.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: 0,
          vy: 0,
          driftVx: (Math.random() - 0.5) * 0.28,
          driftVy: (Math.random() - 0.5) * 0.28,
          size: 1.5 + Math.random() * 1.9,
          phase: Math.random() * Math.PI * 2,
          twinkleSpeed: 1.2 + Math.random() * 1.6,
          paletteIndex: i % DARK_PALETTE.length,
        });
      }
      specks = next;
    };

    const drawStaticFrame = () => {
      if (width <= 0 || height <= 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
      const alpha = isDark ? 0.32 : 0.28;
      for (let i = 0; i < specks.length; i++) {
        const s = specks[i];
        const col = palette[s.paletteIndex];
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${alpha})`;
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
    };

    const syncSize = () => {
      const nextW = Math.max(1, window.innerWidth);
      const nextH = Math.max(1, window.innerHeight);
      const nextDpr = Math.min(window.devicePixelRatio || 1, 1.25);
      if (nextW !== width || nextH !== height || nextDpr !== dpr) {
        const needsSeed = specks.length === 0 || Math.abs(nextW - width) > 180;
        width = nextW;
        height = nextH;
        dpr = nextDpr;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        if (needsSeed) {
          seedSpecks(width, height);
        }
        if (reduceMotion) {
          drawStaticFrame();
        }
      }
    };

    const shouldPause = () =>
      reduceMotion || document.hidden || Boolean(document.fullscreenElement);

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const render = (now: number) => {
      if (shouldPause()) {
        rafId = 0;
        return;
      }

      const dt = Math.min(48, Math.max(8, now - lastTime));
      lastTime = now;
      const dtNorm = dt / 16.667;
      const t = now * 0.001;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;

      // Smoothly interpolate cursor glow & interaction center
      if (pointer.active && hasFinePointer) {
        const prevX = pointer.x;
        const prevY = pointer.y;
        if (prevX < -9000) {
          pointer.x = pointer.targetX;
          pointer.y = pointer.targetY;
          pointer.vx = 0;
          pointer.vy = 0;
        } else {
          const follow = 1 - Math.pow(0.8, dtNorm);
          pointer.x += (pointer.targetX - pointer.x) * follow;
          pointer.y += (pointer.targetY - pointer.y) * follow;
          pointer.vx = Math.max(-24, Math.min(24, pointer.x - prevX));
          pointer.vy = Math.max(-24, Math.min(24, pointer.y - prevY));
        }

        const glowR = Math.max(120, Math.min(210, Math.min(width, height) * 0.24));
        const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, glowR);
        if (isDark) {
          grad.addColorStop(0, "rgba(56, 189, 248, 0.09)");
          grad.addColorStop(0.5, "rgba(255, 210, 63, 0.025)");
        } else {
          grad.addColorStop(0, "rgba(14, 165, 233, 0.065)");
          grad.addColorStop(0.5, "rgba(255, 200, 35, 0.025)");
        }
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(pointer.x - glowR, pointer.y - glowR, glowR * 2, glowR * 2);
      }

      const cursorRadius = 135;
      const cursorRadiusSq = cursorRadius * cursorRadius;
      const velDrag = Math.pow(0.92, dtNorm);

      for (let i = 0; i < specks.length; i++) {
        const s = specks[i];
        s.x += (s.driftVx + s.vx + Math.sin(t * 0.75 + s.phase) * 0.18) * dtNorm;
        s.y += (s.driftVy + s.vy + Math.cos(t * 0.68 + s.phase) * 0.18) * dtNorm;
        s.vx *= velDrag;
        s.vy *= velDrag;

        if (s.x < -6) s.x = width + 6;
        else if (s.x > width + 6) s.x = -6;
        if (s.y < -6) s.y = height + 6;
        else if (s.y > height + 6) s.y = -6;

        let boost = 0;
        if (pointer.active && hasFinePointer) {
          const dx = s.x - pointer.x;
          const dy = s.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < cursorRadiusSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist / cursorRadius;
            const push = falloff * falloff * 1.45 * dtNorm;
            s.vx += (dx / dist) * push + pointer.vx * falloff * 0.07;
            s.vy += (dy / dist) * push + pointer.vy * falloff * 0.07;
            boost = falloff * 0.35;
          }
        }

        const twinkle = (isDark ? 0.18 : 0.16) + (isDark ? 0.42 : 0.34) * (0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.phase));
        const alpha = Math.min(0.85, twinkle + boost);
        const col = palette[s.paletteIndex];
        const drawSize = s.size * (1 + boost * 0.5);
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${alpha.toFixed(3)})`;
        ctx.fillRect(s.x - drawSize * 0.5, s.y - drawSize * 0.5, drawSize, drawSize);
      }

      rafId = window.requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (shouldPause()) {
        stopLoop();
        if (reduceMotion) drawStaticFrame();
        return;
      }
      if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    };

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointer.active = true;
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
    };

    const handlePointerOut = (event: MouseEvent) => {
      if (!event.relatedTarget) {
        pointer.active = false;
        pointer.x = -9999;
        pointer.y = -9999;
      }
    };

    const handleThemeChange = () => {
      isDark = readIsDark();
      if (reduceMotion) drawStaticFrame();
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === "aplus-theme" || event.key === "aplus-watch-theme") {
        handleThemeChange();
      }
    };

    const handleMotionChange = () => {
      reduceMotion = motionQuery.matches || lowEndDevice;
      hasFinePointer = finePointerQuery.matches;
      startLoop();
    };

    const handleVisibilityOrFullscreen = () => {
      startLoop();
    };

    syncSize();
    startLoop();

    window.addEventListener("resize", syncSize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("mouseout", handlePointerOut, { passive: true });
    window.addEventListener("aplus-theme-changed", handleThemeChange);
    window.addEventListener("aplus-watch-theme-changed", handleThemeChange);
    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibilityOrFullscreen);
    document.addEventListener("fullscreenchange", handleVisibilityOrFullscreen);
    motionQuery.addEventListener?.("change", handleMotionChange);
    finePointerQuery.addEventListener?.("change", handleMotionChange);

    return () => {
      stopLoop();
      window.removeEventListener("resize", syncSize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("mouseout", handlePointerOut);
      window.removeEventListener("aplus-theme-changed", handleThemeChange);
      window.removeEventListener("aplus-watch-theme-changed", handleThemeChange);
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibilityOrFullscreen);
      document.removeEventListener("fullscreenchange", handleVisibilityOrFullscreen);
      motionQuery.removeEventListener?.("change", handleMotionChange);
      finePointerQuery.removeEventListener?.("change", handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="site-ambient-bg pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
