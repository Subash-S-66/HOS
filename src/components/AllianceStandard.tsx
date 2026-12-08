"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import type { StandardScene } from "./standard-scene";

export default function AllianceStandard({expanded=false}:{expanded?:boolean}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [opened,setOpened]=useState(false);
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
    <section className="flag-exhibit" aria-label="Alliance standard">
      <div className="standard-caption">
        <p className="eyeline">
          House of Spanking
        </p>
        <h2>Alliance standard</h2>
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
      {expanded ? <button className="flag-expand" aria-label="Close fullscreen" onClick={e=>e.currentTarget.closest("dialog")?.close()}><X size={18}/></button> : <>
        <button className="flag-expand" aria-label="View flag fullscreen" onClick={()=>{dialog.current?.showModal();setOpened(true);}}><Maximize2 size={18}/></button>
        <dialog ref={dialog} className="flag-full" aria-label="Fullscreen alliance standard" onClose={()=>setOpened(false)}>{opened && <AllianceStandard expanded/>}</dialog>
      </>}
    </section>
  );
}
