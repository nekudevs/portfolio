"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

/** Draws a "#"/"." bitmap in the current text colour, scaled by an integer factor. */
export function PixelCanvas({
  rows,
  scale,
  className,
}: {
  rows: string[];
  scale: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();
  const height = rows.length;
  const width = rows[0]?.length ?? 0;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = getComputedStyle(canvas).color;
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === "#") ctx.fillRect(x, y, 1, 1);
      }
    });
  }, [rows, width, height, resolvedTheme]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      aria-hidden
      className={className}
      style={{ width: width * scale, height: height * scale, imageRendering: "pixelated" }}
    />
  );
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

export const POOP: string[] = [
  "...##...",
  "..####..",
  ".######.",
  "########",
];

export const HEART: string[] = [
  ".##.##.",
  "#######",
  "#######",
  ".#####.",
  "..###..",
  "...#...",
];
