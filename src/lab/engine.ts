export type KillerId = "warden" | "hollow" | "chorus" | "ravager" | "harvester" | "shadow";
export type SurvivorStatus = "healthy" | "injured" | "downed";

export const KILLERS: { id: KillerId; name: string; epithet: string; speed: number; terror: number; power: string; description: string }[] = [
  { id: "warden", name: "THE WARDEN", epithet: "Judgment Charge", speed: 145, terror: 340, power: "JUDGMENT CHARGE", description: "Land hits to build up to three stacks. Your next lunge at full charge gains extended range and leaves a hazard." },
  { id: "hollow", name: "THE HOLLOW", epithet: "Stalk Mark", speed: 141, terror: 250, power: "STALK MARK", description: "Survivors who remain outside your terror radius become marked after six seconds. Marked targets are highlighted and hindered when hit." },
  { id: "chorus", name: "THE CHORUS", epithet: "Stinger Dash", speed: 156, terror: 310, power: "STINGER DASH", description: "Automatically gains a charge every fourteen seconds, up to two. A charged lunge travels farther and recovers faster." },
  { id: "ravager", name: "THE RAVAGER", epithet: "Rage Frenzy", speed: 153, terror: 280, power: "RAGE FRENZY", description: "Landed hits build up to four Rage stacks, increasing movement speed and reducing attack recovery. Stacks fade after five seconds without a hit." },
  { id: "harvester", name: "THE HARVESTER", epithet: "Fragmite Shatter", speed: 146, terror: 300, power: "FRAGMITE SHATTER", description: "Collect four scattered fragmites to trigger a twelve-second frenzy with increased speed, faster attacks, and survivor reveals." },
  { id: "shadow", name: "THE SHADOW", epithet: "Vanish", speed: 138, terror: 200, power: "VANISH", description: "Build a charge over time. When no survivor is nearby for four seconds, vanish for five seconds; your next lunge gains extended range." }
];

export interface Dummy {
  id: number; x: number; y: number; angle: number; status: SurvivorStatus;
  hits: number; stalk: number; marked: boolean; hindered: number; reveal: number;
  hitFlash: number; roam: number;
}
export interface Hazard { x: number; y: number; life: number; }
export interface Pickup { x: number; y: number; taken: boolean; }
export interface LabState {
  killer: KillerId; time: number; x: number; y: number; facing: number;
  dummyBehavior: "evade" | "stationary";
  attackCd: number; lungeCd: number; chaseQuiet: number; chaseTime: number;
  wardenStacks: number; chorusCharges: number; chorusTimer: number;
  rageStacks: number; rageTimer: number; fragments: number; frenzy: number;
  shadowCharge: number; shadowTimer: number; vanish: number; shadowEmpowered: boolean;
  hazards: Hazard[]; dummies: Dummy[]; pickups: Pickup[];
  hits: number; attacks: number; events: string[]; paused: boolean;
}
export interface InputState { up?: boolean; down?: boolean; left?: boolean; right?: boolean; aimX: number; aimY: number; attack?: boolean; lunge?: boolean; }
export const WALLS = [
  { x: 260, y: 115, w: 34, h: 170 }, { x: 260, y: 355, w: 34, h: 170 },
  { x: 610, y: 115, w: 34, h: 170 }, { x: 610, y: 355, w: 34, h: 170 },
  { x: 390, y: 280, w: 180, h: 28 }, { x: 390, y: 332, w: 180, h: 28 }
];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const dist = (a: {x:number;y:number}, b: {x:number;y:number}) => Math.hypot(a.x-b.x,a.y-b.y);
const spawnPoints = [{x:180,y:170},{x:730,y:165},{x:180,y:475},{x:730,y:470}];

export function createLab(killer: KillerId): LabState {
  return {
    killer, time: 0, x: 480, y: 400, facing: -Math.PI / 2, dummyBehavior: "evade", attackCd: 0, lungeCd: 0,
    chaseQuiet: 0, chaseTime: 0, wardenStacks: 0, chorusCharges: 0, chorusTimer: 0,
    rageStacks: 0, rageTimer: 0, fragments: 0, frenzy: 0, shadowCharge: 0,
    shadowTimer: 0, vanish: 0, shadowEmpowered: false, hazards: [],
    dummies: spawnPoints.map((p,i)=>({id:i,x:p.x,y:p.y,angle:i*1.7,status:"healthy",hits:0,stalk:0,marked:false,hindered:0,reveal:0,hitFlash:0,roam:0})),
    pickups: [{x:330,y:175,taken:false},{x:565,y:175,taken:false},{x:330,y:465,taken:false},{x:565,y:465,taken:false},{x:480,y:125,taken:false},{x:480,y:515,taken:false}],
    hits: 0, attacks: 0, events: ["TEST SESSION INITIALIZED"], paused: false
  };
}
function blocked(x:number,y:number,r=16) {
  if (x<r+20 || y<r+20 || x>940-r || y>620-r) return true;
  return WALLS.some(w => x+r>w.x && x-r<w.x+w.w && y+r>w.y && y-r<w.y+w.h);
}
function canSee(a:{x:number;y:number},b:{x:number;y:number}) {
  const steps = Math.ceil(dist(a,b)/9);
  for(let i=1;i<steps;i++){
    const t=i/steps, x=a.x+(b.x-a.x)*t, y=a.y+(b.y-a.y)*t;
    if(WALLS.some(w=>x>w.x && x<w.x+w.w && y>w.y && y<w.y+w.h)) return false;
  }
  return true;
}
function log(s:LabState,msg:string) { s.events.unshift("["+s.time.toFixed(1)+"s] "+msg); s.events=s.events.slice(0,8); }
function moveDummy(s:LabState,d:Dummy,dt:number) {
  if(s.dummyBehavior==="stationary" || d.status==="downed") return;
  const away=Math.atan2(d.y-s.y,d.x-s.x);
  const near=dist(d,s)<300 && canSee(s,d);
  if(near) d.angle=away;
  else {
    d.roam-=dt;
    if(d.roam<=0){d.angle+=((Math.random()-.5)*2.2);d.roam=1.1+Math.random()*2.5;}
  }
  const speed=(near?74:32)*(d.hindered>0?.62:1);
  const nx=d.x+Math.cos(d.angle)*speed*dt, ny=d.y+Math.sin(d.angle)*speed*dt;
  if(!blocked(nx,ny,12)){d.x=nx;d.y=ny;} else d.angle+=Math.PI*(.45+Math.random()*.2);
}
function doAttack(s:LabState,inp:InputState,lunge:boolean) {
  if(s.attackCd>0) return;
  const info=KILLERS.find(k=>k.id===s.killer)!;
  const chargedWarden=s.killer==="warden" && s.wardenStacks>=3 && lunge && s.lungeCd<=0;
  const chargedChorus=s.killer==="chorus" && s.chorusCharges>0 && lunge;
  const chargedShadow=s.killer==="shadow" && s.shadowEmpowered && lunge && s.lungeCd<=0;
  const empowered=chargedWarden||chargedChorus||chargedShadow;
  const actualLunge=(lunge && s.lungeCd<=0)||chargedWarden||chargedChorus||chargedShadow;
  let range=actualLunge?118:74;
  if(chargedWarden) range*=1.25;
  if(chargedChorus) range*=1.35;
  if(chargedShadow) range*=1.3;
  s.facing=Math.atan2(inp.aimY-s.y,inp.aimX-s.x);
  s.attacks++;
  let target:Dummy|undefined, best=Infinity;
  for(const d of s.dummies){
    if(d.status==="downed") continue;
    const dd=dist(s,d);
    const angle=Math.atan2(d.y-s.y,d.x-s.x);
    let delta=Math.atan2(Math.sin(angle-s.facing),Math.cos(angle-s.facing));
    if(dd<=range+12 && Math.abs(delta)<.95 && canSee(s,d) && dd<best){target=d;best=dd;}
  }
  const baseCd=s.killer==="ravager"?1.35*(1-.08*s.rageStacks):s.killer==="harvester"&&s.frenzy>0?.78:1.35;
  s.attackCd=baseCd;
  if(actualLunge && s.lungeCd<=0) s.lungeCd=chargedChorus?1.6:3.2;
  if(chargedWarden){s.wardenStacks=0;log(s,"JUDGMENT CHARGE CONSUMED");}
  if(chargedChorus){s.chorusCharges--;log(s,"STINGER DASH SPENT");}
  if(chargedShadow){s.shadowEmpowered=false;log(s,"VANISH STRIKE RELEASED");}
  if(!target){log(s,actualLunge?"LUNGE MISSED":"ATTACK MISSED");return;}
  target.hits++; target.hitFlash=.35; target.status=target.hits===1?"injured":"downed";
  s.hits++; s.chaseTime=0; s.chaseQuiet=0;
  log(s,"HIT CONFIRMED — DUMMY "+(target.id+1)+" "+target.status.toUpperCase());
  if(s.killer==="warden"){
    s.hazards.push({x:target.x,y:target.y,life:4});
    if(!chargedWarden)s.wardenStacks=Math.min(3,s.wardenStacks+1);
  }
  if(s.killer==="hollow" && target.marked){target.marked=false;target.stalk=0;target.hindered=6;log(s,"STALK MARK CONSUMED — HINDERED 6s");}
  if(s.killer==="ravager"){s.rageStacks=Math.min(4,s.rageStacks+1);s.rageTimer=5;}
}
export function stepLab(s:LabState,dt:number,input:InputState) {
  if(s.paused)return;
  dt=clamp(dt,0,.04); s.time+=dt;
  const killerInfo=KILLERS.find(k=>k.id===s.killer)!;
  s.attackCd=Math.max(0,s.attackCd-dt); s.lungeCd=Math.max(0,s.lungeCd-dt);
  s.vanish=Math.max(0,s.vanish-dt); s.frenzy=Math.max(0,s.frenzy-dt);
  s.hazards=s.hazards.filter(h=>{h.life-=dt;return h.life>0;});
  for(const d of s.dummies){
    moveDummy(s,d,dt);
    d.hitFlash=Math.max(0,d.hitFlash-dt); d.hindered=Math.max(0,d.hindered-dt); d.reveal=Math.max(0,d.reveal-dt);
    if(s.killer==="hollow" && d.status!=="downed"){
      if(dist(s,d)>killerInfo.terror){d.stalk+=dt;if(d.stalk>=6&&!d.marked){d.marked=true;d.reveal=999;log(s,"STALK MARK ACQUIRED — DUMMY "+(d.id+1));}}
      else {d.stalk=Math.max(0,d.stalk-dt*2);if(d.stalk<3)d.marked=false;}
    }
    if(s.killer==="harvester" && s.frenzy>0)d.reveal= Math.max(d.reveal,dt*2);
    if(s.hazards.some(h=>dist(h,d)<70+12))d.hindered=Math.max(d.hindered,.5);
  }
  if(s.killer==="chorus"){
    s.chorusTimer+=dt;
    if(s.chorusTimer>=14 && s.chorusCharges<2){s.chorusTimer-=14;s.chorusCharges++;log(s,"STINGER CHARGE READY");}
  }
  if(s.killer==="ravager" && s.rageStacks>0){s.rageTimer-=dt;if(s.rageTimer<=0){s.rageStacks=Math.max(0,s.rageStacks-1);s.rageTimer=1.25;if(s.rageStacks)log(s,"RAGE STACK DECAY");}}
  if(s.killer==="harvester"){
    for(const p of s.pickups)if(!p.taken&&dist(s,p)<25){p.taken=true;s.fragments++;log(s,"FRAGMITE SHATTERED ("+s.fragments+"/4)");}
    if(s.fragments>=4){s.fragments=0;s.frenzy=12;log(s,"HARVEST FRENZY — 12s");}
  }
  const near=s.dummies.some(d=>d.status!=="downed"&&dist(s,d)<420&&canSee(s,d));
  if(near){s.chaseQuiet=0;s.chaseTime+=dt;}else{s.chaseQuiet+=dt;s.chaseTime=0;}
  if(s.killer==="shadow"){
    s.shadowTimer+=dt;
    if(s.shadowTimer>=28&&s.shadowCharge<1){s.shadowCharge=1;s.shadowTimer=0;log(s,"VANISH CHARGED");}
    if(s.shadowCharge>0&&s.chaseQuiet>=4&&s.vanish<=0){s.shadowCharge=0;s.vanish=5;s.shadowEmpowered=true;log(s,"VANISH ACTIVE — 5s");}
  }
  const speed=KILLERS.find(k=>k.id===s.killer)!.speed*(s.killer==="ravager"?1+.02*s.rageStacks:1)*(s.killer==="harvester"&&s.frenzy>0?1.18:1);
  let dx=(input.right?1:0)-(input.left?1:0),dy=(input.down?1:0)-(input.up?1:0);
  const mag=Math.hypot(dx,dy)||1;dx/=mag;dy/=mag;
  const nx=s.x+dx*speed*dt,ny=s.y+dy*speed*dt;
  if(!blocked(nx,s.y))s.x=nx;if(!blocked(s.x,ny))s.y=ny;
  if(Math.hypot(dx,dy)>.01)s.facing=Math.atan2(dy,dx);
  if(input.attack)doAttack(s,input,false);
  if(input.lunge)doAttack(s,input,true);
}
