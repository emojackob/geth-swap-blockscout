import { useEffect, useRef } from "react";

// Layered cross-sections of a twisted torus. Draw once per size, with the
// rear faces painted first so the contours disappear behind the front lip.
export function OrbitSurface({ className }: { className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    function draw() {
      if (!ctx || !canvas) return;
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.scale(ratio, ratio);
      const scale = Math.min(width / 3.85, height / 3.05);
      const tau = Math.PI * 2;
      function point(u: number, v: number) {
        const wobble = Math.sin(3 * u + 0.5);
        const tube = 0.43 + 0.13 * wobble;
        const radius = 1.03 + tube * Math.cos(v);
        const x = radius * Math.cos(u);
        const y = radius * Math.sin(u);
        const z = tube * Math.sin(v) + 0.38 * Math.sin(2 * u - 0.5);
        const vertical = y * 0.63 - z * 0.78;
        return {
          x: width * 0.5 + (x * 0.89 + vertical * 0.46) * scale,
          y: height * 0.5 + (vertical * 0.89 - x * 0.46) * scale,
          z: y * 0.78 + z * 0.63,
        };
      }
      const rings = 112, sides = 36;
      const mesh = Array.from({ length: rings }, (_, i) =>
        Array.from({ length: sides }, (_, j) => point(tau * i / rings, tau * j / sides)));
      const faces = mesh.flatMap((ring, i) => ring.map((a, j) => {
        const next = mesh[(i + 1) % rings], k = (j + 1) % sides;
        const b = ring[k], c = next[k], d = next[j];
        return { a, b, c, d, depth: (a.z + b.z + c.z + d.z) / 4, i, j };
      })).sort((a, b) => a.depth - b.depth);
      for (const { a, b, c, d, depth, i, j } of faces) {
        const shine = (1 + Math.cos(tau * j / sides + 1.8 * Math.sin(tau * i / rings))) / 2;
        const hue = 243 + 39 * Math.sin(tau * i / rings - 0.4);
        const light = 21 + 32 * shine + 22 * shine ** 7 + 6 * depth;
        ctx.fillStyle = ctx.strokeStyle = `hsl(${hue} 74% ${light}%)`;
        ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = `hsl(${hue} 96% ${Math.min(94, light + 19)}%)`;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => observer.disconnect();
  }, []);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
