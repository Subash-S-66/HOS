"use client";

import { useEffect, useRef, useState } from "react";
import { Box, ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";
import type { StandardScene } from "./standard-scene";

export default function AllianceStandard() {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<StandardScene | null>(null);
  const [open, setOpen] = useState(false);
  const [rendering, setRendering] = useState<"loading" | "ready" | "poster">(
    "loading",
  );

  useEffect(() => {
    if (!open || !stage.current) return;
    let cancelled = false;
    const host = stage.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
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
    void mount();
    return () => {
      cancelled = true;
      document.body.style.overflow = previous;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [open]);

  function inspect() {
    setRendering("loading");
    dialog.current?.showModal();
    setOpen(true);
  }

  return (
    <>
      <button type="button" className="inspect-standard" onClick={inspect}>
        <Box size={16} strokeWidth={1.5} /> Inspect standard <span>3D</span>
      </button>
      <dialog
        ref={dialog}
        className="standard-dialog"
        aria-labelledby="standard-title"
        onClose={() => setOpen(false)}
      >
        {open && (
          <div className="standard-room">
            <div className="standard-caption">
              <p className="eyeline">
                <span />
                House of Spanking
              </p>
              <h2 id="standard-title">Alliance standard</h2>
            </div>
            <button
              autoFocus
              type="button"
              className="standard-close"
              aria-label="Close standard viewer"
              onClick={() => dialog.current?.close()}
            >
              <X size={21} />
            </button>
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
          </div>
        )}
      </dialog>
    </>
  );
}
