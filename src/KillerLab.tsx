import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { createLab, KILLERS, stepLab, type KillerId, type LabState } from "./lab/engine";

export default function KillerLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<LabState>(createLab("warden"));
  const keys = useRef<Record<string, boolean>>({});
  const joystick = useRef({ x: 0, y: 0 });
  const camera = useRef({ x: 480, y: 400, scale: 1, initialized: false });
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const stickOrigin = useRef({ x: 0, y: 0 });
  const stickPointer = useRef<number | null>(null);
  const stickBaseRef = useRef<HTMLDivElement>(null);
  const viewport = useRef({ width: 960, height: 640, dpr: 1 });
  const aim = useRef({ x: 480, y: 120 });
  const attackRef = useRef(false);
  const lungeRef = useRef(false);
  const [killer, setKiller] = useState<KillerId>("warden");
  const [showMenu, setShowMenu] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [dummyBehavior, setDummyBehavior] = useState<"evade" | "stationary">("evade");
  const [hud, setHud] = useState({ time: 0, hits: 0, attacks: 0, power: "", events: [] as string[], paused: false, stacks: 0, secondary: "" });

  const reset = useCallback((id: KillerId) => {
    stateRef.current = createLab(id);
    stateRef.current.dummyBehavior = dummyBehavior;
    setKiller(id);
  }, [dummyBehavior]);

  useEffect(() => {
    let frame = 0, last = 0, hudTimer = 0;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width || 960));
      const height = Math.max(1, Math.round(rect.height || 640));
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
      const dpr = Math.min(mobile ? 1.25 : 1.5, window.devicePixelRatio || 1);
      viewport.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    const draw = () => {
      const s = stateRef.current;
      const cam = camera.current;
      const focusX = s.x, focusY = s.y;
      const { width, height, dpr } = viewport.current;
      const targetScale = Math.max(0.8, Math.min(1.55, height / 500));
      if (!cam.initialized) { cam.x = focusX; cam.y = focusY; cam.scale = targetScale; cam.initialized = true; }
      else { cam.x += (focusX - cam.x) * 0.16; cam.y += (focusY - cam.y) * 0.16; cam.scale += (targetScale - cam.scale) * 0.08; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#11151a"; ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(cam.scale, cam.scale);
      ctx.translate(-cam.x, -cam.y);
      ctx.strokeStyle = "#242b31"; ctx.lineWidth = 1;
      for(let x=20;x<960;x+=40){ctx.beginPath();ctx.moveTo(x,20);ctx.lineTo(x,620);ctx.stroke();}
      for(let y=20;y<640;y+=40){ctx.beginPath();ctx.moveTo(20,y);ctx.lineTo(940,y);ctx.stroke();}
      ctx.fillStyle="#33383d";
      const walls=[{x:260,y:115,w:34,h:170},{x:260,y:355,w:34,h:170},{x:610,y:115,w:34,h:170},{x:610,y:355,w:34,h:170},{x:390,y:280,w:180,h:28},{x:390,y:332,w:180,h:28}];
      walls.forEach(w=>{ctx.fillRect(w.x,w.y,w.w,w.h);ctx.strokeStyle="#59616a";ctx.strokeRect(w.x,w.y,w.w,w.h);});
      s.pickups.forEach(p=>{if(!p.taken){ctx.fillStyle="#8ed6a4";ctx.beginPath();ctx.moveTo(p.x,p.y-9);ctx.lineTo(p.x+8,p.y);ctx.lineTo(p.x,p.y+9);ctx.lineTo(p.x-8,p.y);ctx.closePath();ctx.fill();}});
      s.hazards.forEach(h=>{ctx.strokeStyle="rgba(211,55,64,.75)";ctx.lineWidth=3;ctx.beginPath();ctx.arc(h.x,h.y,70,0,Math.PI*2);ctx.stroke();ctx.fillStyle="rgba(211,55,64,.10)";ctx.fill();});
      s.dummies.forEach(d=>{
        if(d.marked||d.reveal>0){ctx.strokeStyle="#b18aff";ctx.lineWidth=2;ctx.beginPath();ctx.arc(d.x,d.y,21,0,Math.PI*2);ctx.stroke();}
        ctx.fillStyle=d.status==="downed"?"#6d3036":d.status==="injured"?"#d58c58":"#d8d2c6";
        ctx.beginPath();ctx.arc(d.x,d.y,12,0,Math.PI*2);ctx.fill();
        if(d.hitFlash>0){ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.beginPath();ctx.arc(d.x,d.y,17,0,Math.PI*2);ctx.stroke();}
        ctx.fillStyle="#9da5ac";ctx.font="11px monospace";ctx.textAlign="center";ctx.fillText("DUMMY "+(d.id+1),d.x,d.y+29);
        ctx.fillStyle="#e1ded7";ctx.fillText(d.status.toUpperCase(),d.x,d.y+42);
      });
      if(s.vanish>0){ctx.strokeStyle="rgba(165,140,255,.65)";ctx.lineWidth=2;ctx.beginPath();ctx.arc(s.x,s.y,34,0,Math.PI*2);ctx.stroke();}
      ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.facing);
      ctx.fillStyle=s.vanish>0?"#9d87dc":"#b92d3d";ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#f0d7c9";ctx.beginPath();ctx.moveTo(22,0);ctx.lineTo(5,-6);ctx.lineTo(5,6);ctx.closePath();ctx.fill();ctx.restore();
      ctx.fillStyle="#e6dfd3";ctx.font="bold 12px monospace";ctx.textAlign="left";ctx.fillText("KILLER",s.x-24,s.y-25);
      ctx.strokeStyle="rgba(190,50,65,.45)";ctx.beginPath();ctx.arc(s.x,s.y,180,0,Math.PI*2);ctx.stroke();
      ctx.restore();
      if(s.paused){
        ctx.fillStyle="rgba(3,7,12,.72)";ctx.fillRect(0,0,width,height);
        ctx.textAlign="center";ctx.fillStyle="#f0d7c9";ctx.font="700 24px Rajdhani, sans-serif";ctx.fillText("SESSION PAUSED",width/2,height/2-4);
        ctx.fillStyle="#a99d91";ctx.font="10px monospace";ctx.fillText("RESUME FROM THE CONTROL PANEL",width/2,height/2+20);
      }
    };
    const loop=(t:number)=>{
      const dt=last?Math.min((t-last)/1000,.04):0;last=t;
      const s=stateRef.current;
      stepLab(s,dt,{
        up:!!(keys.current.w||keys.current.arrowup) || joystick.current.y < -0.16,
        down:!!(keys.current.s||keys.current.arrowdown) || joystick.current.y > 0.16,
        left:!!(keys.current.a||keys.current.arrowleft) || joystick.current.x < -0.16,
        right:!!(keys.current.d||keys.current.arrowright) || joystick.current.x > 0.16,
        aimX:aim.current.x,aimY:aim.current.y,
        attack:attackRef.current,lunge:lungeRef.current
      });
      attackRef.current=false;lungeRef.current=false;
      draw();hudTimer+=dt;
      if(hudTimer>.12){
        hudTimer=0;
        const power=KILLERS.find(k=>k.id===s.killer)!;
        let stacks=0,secondary="";
        if(s.killer==="warden")stacks=s.wardenStacks,secondary="Judgment stacks";
        if(s.killer==="chorus")stacks=s.chorusCharges,secondary="Stinger charges";
        if(s.killer==="ravager")stacks=s.rageStacks,secondary="Rage stacks";
        if(s.killer==="harvester")stacks=s.frenzy>0?s.frenzy:s.fragments,secondary=s.frenzy>0?"Frenzy active":"Fragmites";
        if(s.killer==="shadow")stacks=s.vanish>0?s.vanish:s.shadowCharge,secondary=s.vanish>0?"Vanish active":"Vanish charge";
        if(s.killer==="hollow")stacks=s.dummies.filter(d=>d.marked).length,secondary="Marked targets";
        setHud({time:s.time,hits:s.hits,attacks:s.attacks,power:power.power,events:[...s.events],paused:s.paused,stacks,secondary});
      }
      frame=requestAnimationFrame(loop);
    };
    frame=requestAnimationFrame(loop);
    return ()=>{cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener("resize",resize);window.removeEventListener("orientationchange",resize);};
  }, []);

  useEffect(()=>{
    const down=(e:KeyboardEvent)=>{const k=e.key.toLowerCase();if(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"," "].includes(k))e.preventDefault();keys.current[k]=true;if(k===" ")lungeRef.current=true;};
    const up=(e:KeyboardEvent)=>{keys.current[e.key.toLowerCase()]=false;};
    window.addEventListener("keydown",down);window.addEventListener("keyup",up);
    return ()=>{window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);};
  },[]);

  const point=(e:PointerEvent<HTMLCanvasElement>)=>{
    const r=e.currentTarget.getBoundingClientRect();
    const sx=e.clientX-r.left, sy=e.clientY-r.top;
    const cam=camera.current;
    aim.current={x:cam.x+(sx-r.width/2)/cam.scale,y:cam.y+(sy-r.height/2)/cam.scale};
  };
  const pointFromTouchAim=()=>{aim.current={x:stateRef.current.x+Math.cos(stateRef.current.facing)*150,y:stateRef.current.y+Math.sin(stateRef.current.facing)*150};};
  const current=KILLERS.find(k=>k.id===killer)!;
  const powerMax=killer==="warden"?3:killer==="chorus"?2:killer==="ravager"?4:killer==="harvester"?(hud.secondary==="Frenzy active"?12:4):killer==="shadow"?(hud.secondary==="Vanish active"?5:1):4;
  const toggleDummyBehavior=()=>{
    const next=dummyBehavior==="evade"?"stationary":"evade";
    stateRef.current.dummyBehavior=next;
    setDummyBehavior(next);
  };
  const press=(name:string,on:boolean)=>{keys.current[name]=on;};
  return <main className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">NF</span><div><strong>NIGHTFALL</strong><small>KILLER TESTING GROUND</small></div></div><nav className="topnav" aria-label="Main navigation"><button onClick={()=>setShowMenu(true)}>MAIN MENU</button><button onClick={()=>setShowTutorial(true)}>CONTROLS</button><button onClick={()=>setShowSettings(true)}>SETTINGS</button></nav><div className="isolation"><i/> ISOLATED SANDBOX <span>v1.0</span><b className={hud.paused?"session-state paused":"session-state"}>{hud.paused?"PAUSED":"LIVE SESSION"}</b></div></header>
    <section className="intro"><div><p className="eyebrow">ARCHETYPE LAB / LIVE SIMULATION</p><h1>THE KILLER <em>LAB</em></h1><p className="sub">A separate 2D arena for exercising killer movement, attacks, and power timing.</p></div><div className="session"><span>SESSION TIME</span><b>{hud.time.toFixed(1)}s</b></div></section>
    <section className="killer-picker">{KILLERS.map(k=><button key={k.id} className={killer===k.id?"killer-card selected":"killer-card"} onClick={()=>reset(k.id)}><span>{k.name}</span><small>{k.epithet}</small></button>)}</section>
    <section className="workspace">
      <div className="arena-wrap"><div className="arena-head"><span><b>TEST ARENA 01</b> / FIXED LAYOUT</span><span>WASD / JOYSTICK MOVE · CAMERA FOLLOW</span></div>
        <canvas ref={canvasRef} onPointerMove={point} onPointerDown={e=>{point(e);attackRef.current=true;}} />
        <div className="nightfall-touch-layer">
          <div className="nightfall-joy-zone" onPointerDown={e=>{e.preventDefault();if(stickPointer.current!==null)return;stickPointer.current=e.pointerId;stickOrigin.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(stickPointer.current!==e.pointerId)return;e.preventDefault();const base=stickBaseRef.current;if(!base)return;let dx=e.clientX-stickOrigin.current.x,dy=e.clientY-stickOrigin.current.y;const max=56*0.72,len=Math.hypot(dx,dy);if(len>max){dx=dx/len*max;dy=dy/len*max;}const nx=dx/max,ny=dy/max;setStick({x:dx,y:dy});const mag=Math.hypot(nx,ny);joystick.current=mag<0.16?{x:0,y:0}:{x:nx,y:ny};}} onPointerUp={e=>{if(stickPointer.current!==e.pointerId)return;stickPointer.current=null;setStick({x:0,y:0});joystick.current={x:0,y:0};}} onPointerCancel={e=>{if(stickPointer.current!==e.pointerId)return;stickPointer.current=null;setStick({x:0,y:0});joystick.current={x:0,y:0};}} onLostPointerCapture={()=>{stickPointer.current=null;setStick({x:0,y:0});joystick.current={x:0,y:0};}} />
          <div ref={stickBaseRef} className="nightfall-joystick"><span className="nightfall-stick-knob" style={{transform:`translate(${stick.x}px, ${stick.y}px)`}} /></div>
          <div className="nightfall-actions"><button className="nightfall-action nightfall-power" onPointerDown={e=>{e.preventDefault();pointFromTouchAim();lungeRef.current=true;}}>POWER</button><button className="nightfall-action nightfall-hit" onPointerDown={e=>{e.preventDefault();pointFromTouchAim();attackRef.current=true;}}>STRIKE</button></div>
        </div>
        <div className="arena-foot"><span><i className="dot killer"/> KILLER</span><span><i className="dot survivor"/> SURVIVOR DUMMIES</span><span><i className="dot mark"/> MARK / POWER EFFECT</span></div>
      </div>
      <aside className="side-panel">
        <div className="panel-label">SELECTED ARCHETYPE</div><h2>{current.name}</h2><div className="power-name">{current.power}</div><p>{current.description}</p>
        <div className="stat-grid"><div><small>BASE SPEED</small><b>{current.speed}</b></div><div><small>TERROR RADIUS</small><b>{current.terror}px</b></div><div><small>CONFIRMED HITS</small><b>{hud.hits}</b></div><div><small>ATTACKS</small><b>{hud.attacks}</b></div></div>
        <div className="power-meter"><div><span>{hud.secondary || "POWER STATUS"}</span><b>{killer==="shadow"||hud.secondary==="Frenzy active"?hud.stacks.toFixed(1):hud.stacks} / {powerMax}</b></div><div className="meter"><i style={{width:Math.min(100,hud.stacks/powerMax*100)+"%"}}/></div></div>
        <div className="actions"><button className="primary-action" onPointerDown={()=>attackRef.current=true}>BASIC ATTACK</button><button className="secondary-action" onPointerDown={()=>lungeRef.current=true}>LUNGE / POWER</button><button className="reset-action" onClick={toggleDummyBehavior}>DUMMY AI: {dummyBehavior==="evade"?"EVADING":"STATIONARY"}</button><button className="reset-action" onClick={()=>reset(killer)}>RESET SESSION</button><button className="reset-action" onClick={()=>{stateRef.current.paused=!stateRef.current.paused;}}>PAUSE / RESUME</button></div>
        <div className="event-log"><div className="panel-label">COMBAT LOG</div>{hud.events.map((e,i)=><div key={i} className={i===0?"event latest":"event"}>{e}</div>)}</div>
      </aside>
    </section>
    <footer className="controls"><div className="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>MOVE</span></div><div><kbd>SPACE</kbd><span>LUNGE</span></div><div><kbd>CLICK</kbd><span>BASIC ATTACK</span></div><span className="disclaimer">EXPERIMENTAL BALANCE TOOL · NOT CONNECTED TO MAIN NIGHTFALL</span></footer>
    {hud.paused && !showMenu && !showSettings && !showTutorial && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="lab-paused-title"><section className="modal-card modal-compact"><div className="modal-kicker">SESSION CONTROL</div><h2 id="lab-paused-title">SESSION <em>PAUSED</em></h2><p>The simulation clock, dummy movement, attacks, and power timers are stopped.</p><div className="pause-menu-actions"><button className="modal-primary" onClick={()=>{stateRef.current.paused=false;}}>RESUME SESSION</button><button className="modal-secondary" onClick={()=>reset(killer)}>RESET SESSION</button><button className="modal-secondary" onClick={()=>setShowSettings(true)}>SETTINGS</button><button className="modal-secondary" onClick={()=>setShowMenu(true)}>MAIN MENU</button></div></section></div>}
    {showMenu && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="lab-menu-title"><section className="modal-card"><div className="modal-kicker">NIGHTFALL / KILLER TESTING GROUND</div><h2 id="lab-menu-title">THE KILLER <em>LAB</em></h2><p>Choose an archetype, then enter the isolated test arena. No changes affect the main Nightfall game.</p><div className="modal-killer-grid">{KILLERS.map(k=><button key={k.id} className={killer===k.id?"modal-killer selected":"modal-killer"} onClick={()=>reset(k.id)}><strong>{k.name}</strong><small>{k.epithet}</small></button>)}</div><div className="modal-actions"><button className="modal-secondary" onClick={()=>setShowMenu(false)}>RETURN TO ARENA</button><button className="modal-primary" onClick={()=>{reset(killer);stateRef.current.paused=false;setShowMenu(false);}}>ENTER TEST ARENA</button></div></section></div>}
    {showSettings && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="lab-settings-title"><section className="modal-card modal-compact"><div className="modal-kicker">SESSION CONFIGURATION</div><h2 id="lab-settings-title">SETTINGS</h2><p>Adjust the isolated test session without changing the main game.</p><div className="setting-row"><div><strong>Survivor dummy behavior</strong><small>Choose whether test dummies evade or remain still.</small></div><button className="modal-secondary" onClick={toggleDummyBehavior}>{dummyBehavior==="evade"?"EVADING":"STATIONARY"}</button></div><div className="setting-row"><div><strong>Pause simulation</strong><small>Stop movement, attacks, and power timers.</small></div><button className="modal-secondary" onClick={()=>{stateRef.current.paused=!stateRef.current.paused;}}>{hud.paused?"RESUME":"PAUSE"}</button></div><div className="modal-actions"><button className="modal-primary" onClick={()=>setShowSettings(false)}>DONE</button></div></section></div>}
    {showTutorial && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="lab-controls-title"><section className="modal-card modal-compact"><div className="modal-kicker">FIELD GUIDE</div><h2 id="lab-controls-title">CONTROLS</h2><div className="guide-grid"><div><kbd>W A S D</kbd><span>Move the killer</span></div><div><kbd>SPACE</kbd><span>Lunge / use power</span></div><div><kbd>CLICK</kbd><span>Aim and basic attack</span></div><div><kbd>TOUCH</kbd><span>Use joystick and on-screen actions</span></div></div><p>Use the six archetype cards to switch powers. The combat log records hits, charges, marks, and power events.</p><div className="modal-actions"><button className="modal-primary" onClick={()=>setShowTutorial(false)}>GOT IT</button></div></section></div>}
  </main>;
}
