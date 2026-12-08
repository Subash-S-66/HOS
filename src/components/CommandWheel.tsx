"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";

const idleSpeed = .0025;
const holdDelay = 250;
const fullSpeedHoldMs = 9000;
const maxMultiplier = 100;

type Destination = {title:string; href:string; icon:LucideIcon};
export default function CommandWheel({items}:{items:Destination[]}) {
  const track=useRef<HTMLDivElement>(null);
  const angle=useRef(0);
  const direction=useRef(1);
  const velocity=useRef(idleSpeed);
  const pressedAt=useRef<number|null>(null);
  const lastTap=useRef<number|null>(null);
  function cancelPress(){
    pressedAt.current=null;
    lastTap.current=null;
  }
  useEffect(()=>{
    window.addEventListener("blur",cancelPress);
    document.addEventListener("visibilitychange",cancelPress);
    return ()=>{
      window.removeEventListener("blur",cancelPress);
      document.removeEventListener("visibilitychange",cancelPress);
    };
  },[]);
  const [selected,select]=useState<number|null>(null);
  useEffect(()=>{
    const el=track.current!;
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0, last=0, visible=false;
    const step=(time:number)=>{
      frame=0;
      if(!visible || document.hidden)return;
      const dt=last?Math.min(time-last,64):16;last=time;
      let moving=false;
      if(selected===null){
        if(!motion.matches){
          const held = pressedAt.current === null ? 0 : time - pressedAt.current;
          const progress = Math.min(1, Math.max(0, (held - holdDelay) / (fullSpeedHoldMs - holdDelay)));
          const multiplier = 1 + (maxMultiplier - 1) * progress;
          const target = direction.current * idleSpeed * multiplier;
          if (progress === 1) velocity.current = target;
          else velocity.current += (target - velocity.current) * (1 - Math.exp(-dt/300));
          angle.current+=dt*velocity.current;
          moving=true;
        }
      }else{
        velocity.current=0;
        const target=-selected*360/items.length;
        const delta=((target-angle.current)%360+540)%360-180;
        moving=!motion.matches && Math.abs(delta)>.06;
        angle.current+=moving?delta*(1-Math.exp(-dt/155)):delta;
      }
      angle.current%=360;
      el.style.setProperty("--bearing",angle.current+"deg");
      if(moving)frame=requestAnimationFrame(step);
    };
    function wake(){cancelAnimationFrame(frame);last=0;frame=requestAnimationFrame(step);}
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});
    observer.observe(el);motion.addEventListener("change",wake);document.addEventListener("visibilitychange",wake);
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);motion.removeEventListener("change",wake);document.removeEventListener("visibilitychange",wake);};
  },[selected,items.length]);
  return <nav className="wheel-panel" aria-label="Alliance navigation wheel">
    <h2>Alliance compass</h2><p>Tap a destination to select it. Tap again to enter. Tap HOS to reset, hold to speed up, or double-tap to reverse.</p>
    <div className="wheel-frame"><div ref={track} className="wheel-track">
      <button
        type="button"
        className="wheel-hub"
        aria-label="Reset alliance compass"
        style={{touchAction:"none",userSelect:"none",WebkitTouchCallout:"none"}}
        onPointerDown={e=>{
          if(!e.isPrimary || e.button!==0)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pressedAt.current=performance.now();
          select(null);
        }}
        onPointerUp={e=>{
          if(!e.isPrimary || pressedAt.current===null)return;
          const now=performance.now();
          const shortTap=now-pressedAt.current<holdDelay;
          const previous=lastTap.current;
          pressedAt.current=null;
          lastTap.current=shortTap?now:null;
          if(shortTap && previous!==null && now-previous<=350){
            direction.current*=-1;
            lastTap.current=null;
          }
        }}
        onPointerCancel={cancelPress}
        onLostPointerCapture={()=>{if(pressedAt.current!==null)cancelPress();}}
        onContextMenu={e=>e.preventDefault()}
        onClick={()=>select(null)}
      />
      {items.map(({title,href,icon:Icon},i)=><Link key={href} href={href} prefetch={href === "/roll-call" ? true : undefined} target={href.startsWith("https:")?"_blank":undefined} rel={href.startsWith("https:")?"noreferrer":undefined} className="wheel-node" data-selected={selected===i} style={{"--slot":i*360/items.length+"deg"} as CSSProperties} onClick={e=>{if(selected!==i && !e.ctrlKey && !e.metaKey && !e.shiftKey){e.preventDefault();select(i);}}}><Icon size={19}/><span>{title}</span></Link>)}
    </div></div>
    <div className="sr-only" role="status">{selected!==null && items[selected].title+" selected. Activate again to enter."}</div>
  </nav>;
}
