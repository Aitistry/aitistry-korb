"use client";

import { useEffect, useState } from "react";
import { SNOW_EVENT, isWinterSeason, snowEnabled } from "@/lib/season";

interface Flake {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
  char: string;
}

/** Leise fallende Schneeflocken im Winter-Zeitraum. Klicks gehen durch, bei „Bewegung reduzieren“ kein Schnee. */
export function Snowfall() {
  const [flakes, setFlakes] = useState<Flake[] | null>(null);

  useEffect(() => {
    const update = () => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!isWinterSeason() || !snowEnabled() || reduce) return setFlakes(null);
      const count = window.innerWidth >= 1024 ? 40 : 24;
      setFlakes(
        Array.from({ length: count }, () => ({
          left: Math.random() * 100,
          size: 8 + Math.random() * 12,
          duration: 9 + Math.random() * 11,
          delay: -Math.random() * 20,
          drift: (Math.random() - 0.5) * 80,
          opacity: 0.35 + Math.random() * 0.5,
          char: Math.random() < 0.35 ? "❄" : "•",
        })),
      );
    };
    update();
    window.addEventListener(SNOW_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(SNOW_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  if (!flakes) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden" data-testid="snowfall">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snowflake absolute -top-6 select-none text-sky-300 dark:text-white"
          style={
            {
              left: `${f.left}%`,
              fontSize: `${f.size}px`,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        >
          {f.char}
        </span>
      ))}
    </div>
  );
}
