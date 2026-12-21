"use client";

import { useEffect, useRef } from "react";
import styles from "./landing.module.css";

type Point = { x: number; y: number };

/** Ribbon spine as a cubic Bézier, in fractions of the canvas box. */
const SPINE: [Point, Point, Point, Point] = [
  { x: 0.02, y: 1.02 },
  { x: 0.78, y: 1.0 },
  { x: 0.42, y: 0.02 },
  { x: 1.02, y: 0.0 },
];

const STRANDS = 34;
const SAMPLES = 96;
const TEAL = "127, 216, 208";
const LILAC = "201, 184, 240";
const VIOLET = "91, 79, 214";

function bezier(p: typeof SPINE, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p[0].x + b * p[1].x + c * p[2].x + d * p[3].x,
    y: a * p[0].y + b * p[1].y + c * p[2].y + d * p[3].y,
  };
}

function tangent(p: typeof SPINE, t: number): Point {
  const u = 1 - t;
  const x =
    3 * u * u * (p[1].x - p[0].x) +
    6 * u * t * (p[2].x - p[1].x) +
    3 * t * t * (p[3].x - p[2].x);
  const y =
    3 * u * u * (p[1].y - p[0].y) +
    6 * u * t * (p[2].y - p[1].y) +
    3 * t * t * (p[3].y - p[2].y);
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

/**
 * Decorative silk ribbon drawn on a canvas. It leans toward the pointer, or
 * toward the focused control inside `[data-ribbon-scope]` for keyboard users.
 * With `prefers-reduced-motion: reduce` it is drawn once and stays still.
 */
export function SilkRibbon() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motion.matches;
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = true;
    let phase = 0;
    let last = performance.now();
    const target = { x: 0, y: 0, strength: 0 };
    const lens = { x: 0, y: 0, strength: 0 };

    function resize() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function draw() {
      if (!ctx || width === 0 || height === 0) return;
      ctx.clearRect(0, 0, width, height);

      const ribbonWidth = Math.max(70, Math.min(width, height) * 0.25);
      const sigma = Math.max(120, Math.min(width, height) * 0.28);
      const rows: Point[][] = Array.from({ length: STRANDS }, () => []);
      const sheen: number[] = [];

      for (let i = 0; i <= SAMPLES; i += 1) {
        const t = i / SAMPLES;
        const c = bezier(SPINE, t);
        const tan = tangent(SPINE, t);
        let x = c.x * width;
        let y = c.y * height;

        if (lens.strength > 0.001) {
          const dx = lens.x - x;
          const dy = lens.y - y;
          const falloff = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
          const pull = 0.22 * lens.strength * falloff;
          x += dx * pull;
          y += dy * pull;
        }

        const twist = Math.PI * (1.35 * t + 0.2) + phase;
        const spread = Math.sin(twist) * ribbonWidth * (0.55 + 0.45 * Math.sin(Math.PI * t));
        sheen.push(Math.abs(Math.cos(twist)));

        for (let s = 0; s < STRANDS; s += 1) {
          const offset = (s / (STRANDS - 1) - 0.5) * spread;
          rows[s].push({ x: x - tan.y * offset, y: y + tan.x * offset });
        }
      }

      const gradient = ctx.createLinearGradient(0, height, width, 0);
      gradient.addColorStop(0.05, `rgba(${TEAL}, 0.7)`);
      gradient.addColorStop(0.5, `rgba(${LILAC}, 0.85)`);
      gradient.addColorStop(0.95, `rgba(${VIOLET}, 0.8)`);

      // Translucent body between the two outer strands.
      ctx.beginPath();
      rows[0].forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      for (let i = rows[STRANDS - 1].length - 1; i >= 0; i -= 1) {
        const p = rows[STRANDS - 1][i];
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = gradient;
      ctx.fill();

      // Fine silk threads.
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1;
      for (let s = 0; s < STRANDS; s += 1) {
        const edge = Math.abs(s / (STRANDS - 1) - 0.5) * 2;
        ctx.globalAlpha = 0.2 + 0.45 * edge;
        ctx.beginPath();
        rows[s].forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }

      // Sheen where the silk faces the light.
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      rows[Math.floor(STRANDS / 2)].forEach((p, i) =>
        i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y),
      );
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + 0.2 * sheen[Math.floor(SAMPLES / 2)]})`;
      ctx.stroke();
    }

    function tick(now: number) {
      frame = 0;
      const dt = Math.min(64, now - last);
      last = now;
      phase += dt * 0.00018;
      const ease = 1 - Math.pow(0.9, dt / 16);
      lens.x += (target.x - lens.x) * ease;
      lens.y += (target.y - lens.y) * ease;
      lens.strength += (target.strength - lens.strength) * ease;
      draw();
      schedule();
    }

    function schedule() {
      if (reduced || !visible || document.hidden || frame) return;
      frame = requestAnimationFrame(tick);
    }

    function aim(clientX: number, clientY: number) {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      target.x = clientX - rect.left;
      target.y = clientY - rect.top;
      const inside =
        target.x > -80 &&
        target.y > -80 &&
        target.x < rect.width + 80 &&
        target.y < rect.height + 80;
      target.strength = inside ? 1 : 0;
      if (lens.strength < 0.01) {
        lens.x = target.x;
        lens.y = target.y;
      }
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType === "mouse" || event.pointerType === "pen") {
        aim(event.clientX, event.clientY);
      }
    }

    function onFocusIn(event: FocusEvent) {
      const el = event.target;
      if (!(el instanceof HTMLElement) || !el.closest("[data-ribbon-scope]")) {
        target.strength = 0;
        return;
      }
      const rect = el.getBoundingClientRect();
      aim(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }

    function onMotionChange() {
      reduced = motion.matches;
      if (reduced) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        lens.strength = 0;
        target.strength = 0;
        phase = 0;
        draw();
      } else {
        last = performance.now();
        schedule();
      }
    }

    function onVisibility() {
      last = performance.now();
      schedule();
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      last = performance.now();
      schedule();
    });
    intersection.observe(canvas);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("visibilitychange", onVisibility);
    motion.addEventListener("change", onMotionChange);

    resize();
    canvas.dataset.ready = "true";
    schedule();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("visibilitychange", onVisibility);
      motion.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} className={styles.ribbon} aria-hidden="true" />;
}
