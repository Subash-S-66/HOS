"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import type { StandardScene } from "./standard-scene";

export default function AllianceStandard() {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<StandardScene | null>(null);
  const [rendering, setRendering] = useState<"loading" | "ready" | "poster">(
    "loading",
  );

  useEffect(() => {
    if (!stage.current) return;
    let cancelled = false;
    const host = stage.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    async function mount() {
      try {
        const { createStandardScene } = await import("./standard-scene");
        if (cancelled) return;
        const model = await createStandardScene(host, motion, () =>
          setRendering("poster"),
        );
        if (cancelled) {
          model.dispose();
          return;
        }
        scene.current = model;
        setRendering("ready");
      } catch {
        if (!cancelled) setRendering("poster");
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void mount();
        }
      },
      { rootMargin: "180px" },
    );
    observer.observe(host);
    return () => {
      cancelled = true;
      observer.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  return (
    <section className="flag-exhibit" aria-labelledby="standard-title">
      <div className="standard-caption">
        <p className="eyeline">
          <span />
          House of Spanking
        </p>
        <h2 id="standard-title">Alliance standard</h2>
      </div>
      <div
        className="standard-stage"
        ref={stage}
        aria-label="Alliance standard"
        data-rendering={rendering}
      >
        {rendering !== "ready" && (
          <div
            className="standard-poster"
            role="img"
            aria-label="The red and gold House of Spanking alliance standard"
          />
        )}
      </div>
      <div className="standard-controls">
        {rendering === "ready" ? (
          <>
            <span>Drag to rotate</span>
            <div>
              <button
                type="button"
                aria-label="Rotate left"
                onClick={() => scene.current?.turn(-Math.PI / 4)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                aria-label="Reset view"
                onClick={() => scene.current?.reset()}
              >
                <RotateCcw size={17} />
              </button>
              <button
                type="button"
                aria-label="Rotate right"
                onClick={() => scene.current?.turn(Math.PI / 4)}
              >
                <ChevronRight />
              </button>
            </div>
          </>
        ) : (
          <span role="status">
            {rendering === "loading"
              ? "Preparing the 3D view…"
              : "Alliance crest · Still view"}
          </span>
        )}
      </div>
    </section>
  );
}
