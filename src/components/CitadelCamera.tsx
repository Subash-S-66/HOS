"use client";

import { getImageProps } from "next/image";
import { useEffect, useRef } from "react";

const common = {
  alt: "",
  sizes: "100vw",
  loading: "eager" as const,
  fetchPriority: "high" as const,
};
const desktop = getImageProps({
  ...common,
  src: "/brand/citadel.webp",
  width: 1942,
  height: 809,
}).props;
const mobile = getImageProps({
  ...common,
  src: "/brand/citadel-mobile.webp",
  width: 850,
  height: 1063,
}).props;

export default function CitadelCamera() {
  const picture = useRef<HTMLPictureElement>(null);
  useEffect(() => {
    const layer = picture.current;
    const hero = layer?.parentElement;
    if (!layer || !hero) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      horizontal = 0,
      vertical = 0,
      visible = true;
    function paint() {
      frame = 0;
      if (!layer || !hero) return;
      if (motion.matches) {
        layer.style.transform = "";
        return;
      }
      const { top, height } = hero.getBoundingClientRect();
      const travel = Math.max(0, Math.min(1, -top / height));
      layer.style.transform = `translate3d(${horizontal * 7}px,${travel * height * 0.095 + vertical * 3}px,0) scale(${1.04 + travel * 0.16})`;
    }
    function schedule() {
      if (visible && !frame) frame = requestAnimationFrame(paint);
    }
    function point(e: PointerEvent) {
      if (e.pointerType !== "mouse") return;
      horizontal = 1 - (2 * e.clientX) / window.innerWidth;
      vertical = 1 - (2 * e.clientY) / window.innerHeight;
      schedule();
    }
    function center() {
      horizontal = 0;
      vertical = 0;
      schedule();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(hero);
    window.addEventListener("scroll", schedule, { passive: true });
    hero.addEventListener("pointermove", point, { passive: true });
    hero.addEventListener("pointerleave", center);
    motion.addEventListener("change", schedule);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      hero.removeEventListener("pointermove", point);
      hero.removeEventListener("pointerleave", center);
      motion.removeEventListener("change", schedule);
    };
  }, []);
  return (
    <picture ref={picture} className="citadel-camera">
      <source
        media="(max-width: 700px) and (orientation: portrait)"
        srcSet={mobile.srcSet}
        sizes="100vw"
      />
      <img {...desktop} alt="" />
    </picture>
  );
}
