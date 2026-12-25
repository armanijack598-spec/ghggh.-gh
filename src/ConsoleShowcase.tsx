import { useEffect, useState } from "react";

type DemoCommand = { name:string; group:string; syntax:string; summary:string; before:string; after:string; magnitude:number; scope:string };
const COMMANDS:DemoCommand[] = [
 {name:"God mode",group:"Survival",syntax:"god on / god off",summary:"Prevents the player from being eliminated by ordinary damage.",before:"Normal damage rules",after:"Player damage immunity",magnitude:5,scope:"Player only"},
 {name:"Infinite stamina",group:"Resources",syntax:"stamina infinite",summary:"Removes stamina depletion as a movement constraint.",before:"Stamina drains during exertion",after:"Stamina remains full",magnitude:3,scope:"Player resource"},
 {name:"Infinite item charges",group:"Resources",syntax:"item_charges infinite",summary:"Keeps the equipped item's charge pool from running out.",before:"Finite item charge pool",after:"Charges remain available",magnitude:3,scope:"Equipped item"},
 {name:"No skill checks",group:"Difficulty",syntax:"skillchecks off",summary:"Disables skill-check prompts so interactions can be observed without timing tests.",before:"Skill-check prompts active",after:"Prompts suppressed",magnitude:2,scope:"Interaction system"},
 {name:"Reveal everything",group:"Information",syntax:"reveal_all on / off",summary:"Makes hidden trial information visible for inspection.",before:"Normal visibility rules",after:"Hidden information revealed",magnitude:5,scope:"Whole trial"},
 {name:"Fast rituals",group:"Objectives",syntax:"ritual_speed fast",summary:"Greatly accelerates objective progress to test completion states.",before:"Normal objective progress",after:"Accelerated objective progress",magnitude:4,scope:"All ritual objectives"},
 {name:"Reveal fragmites",group:"Information",syntax:"reveal_fragmites on / off",summary:"Highlights fragmite pickups so their placement can be inspected.",before:"Pickups use normal visibility",after:"All fragmites highlighted",magnitude:2,scope:"Fragmite pickups"},
 {name:"Fragmite magnet",group:"Movement",syntax:"fragmite_magnet on / off",summary:"Attracts nearby fragmites toward the player for pickup testing.",before:"Manual pickup required",after:"Nearby pickups drawn in",magnitude:3,scope:"Nearby pickups"},
 {name:"No perk cooldowns",group:"Resources",syntax:"perk_cooldowns 0",summary:"Removes perk cooldown waits so repeated activations can be tested.",before:"Perk cooldown timers",after:"Perks immediately reusable",magnitude:4,scope:"Equipped perks"},
 {name:"Silent killer",group:"Information",syntax:"silent_killer on / off",summary:"Suppresses the killer's terror-radius warning for controlled detection tests.",before:"Normal terror-radius warning",after:"Terror radius suppressed",magnitude:4,scope:"Killer presence"},
 {name:"Move speed",group:"Movement",syntax:"speed 1 | 1.5 | 2 | 3",summary:"Scales movement speed. The showcase demonstrates each multiplier independently.",before:"Baseline movement speed",after:"Selected speed multiplier",magnitude:3,scope:"Player movement"},
 {name:"Complete all rituals",group:"Objectives",syntax:"rituals complete",summary:"Immediately marks every ritual objective complete and powers the next trial phase.",before:"Objectives incomplete",after:"All rituals completed",magnitude:5,scope:"All ritual objectives"},
 {name:"Heal / free survivors",group:"Survivors",syntax:"survivors restore",summary:"Restores eligible survivors and clears carry or restraint states.",before:"Current survivor states",after:"Eligible survivors restored",magnitude:5,scope:"All eligible survivors"},
 {name:"Refill item",group:"Resources",syntax:"item refill",summary:"Restores the equipped item's available charges.",before:"Current remaining charges",after:"Item charge pool refilled",magnitude:2,scope:"Equipped item"},
 {name:"Restore rift anchors",group:"World",syntax:"rifts restore",summary:"Reactivates severed rift anchors and clears their cooldowns.",before:"Rifts may be severed or cooling down",after:"All anchors available",magnitude:3,scope:"All rift pairs"},
 {name:"Grant fragmite boon",group:"Survivors",syntax:"fragmite_boon grant",summary:"Grants the required fragmite progress and triggers its boon for a valid survivor.",before:"No boon granted by this action",after:"Boon granted to a valid survivor",magnitude:3,scope:"One eligible survivor"},
 {name:"Respawn fragmites",group:"World",syntax:"fragmites respawn",summary:"Makes collected fragmites available again for another pickup pass.",before:"Collected pickups unavailable",after:"All pickups restored",magnitude:3,scope:"All fragmite pickups"},
 {name:"Trigger harvest frenzy",group:"Killer powers",syntax:"harvest_frenzy start",summary:"Starts the Harvester frenzy window for direct power testing.",before:"Normal Harvester state",after:"Frenzy active",magnitude:4,scope:"Harvester power state"},
 {name:"Clear status effects",group:"Survivors",syntax:"status clear_all",summary:"Removes active status effects to create a clean comparison state.",before:"Current active effects",after:"Status effects cleared",magnitude:4,scope:"All active effects"},
 {name:"Teleport killer",group:"World",syntax:"killer teleport_far",summary:"Moves the killer to a distant map position to test separation and reacquisition.",before:"Current killer position",after:"Killer moved across the map",magnitude:4,scope:"Killer position"},
 {name:"End trial: survivors escape",group:"Trial control",syntax:"trial end_escape",summary:"Ends the trial using the survivor-escape outcome for result-screen testing.",before:"Trial still active",after:"Survivor victory result",magnitude:5,scope:"Entire trial"},
 {name:"End trial: killer wins",group:"Trial control",syntax:"trial end_killer",summary:"Ends the trial using the killer-win outcome for result-screen testing.",before:"Trial still active",after:"Killer victory result",magnitude:5,scope:"Entire trial"}
];
export default function ConsoleShowcase({onExit}:{onExit:()=>void}) {
 const [index,setIndex]=useState(0);
 const [playing,setPlaying]=useState(false);
 const [speed,setSpeed]=useState(1);
 const item=COMMANDS[index];
 useEffect(()=>{if(!playing)return;const timer=window.setInterval(()=>setIndex(v=>(v+1)%COMMANDS.length),6500/speed);return()=>window.clearInterval(timer)},[playing,speed]);
 const change=(next:number)=>{setIndex(Math.max(0,Math.min(COMMANDS.length-1,next)));setPlaying(false)};
 return <main className="showcase-shell">
  <header className="showcase-header"><div><div className="showcase-eyebrow">NIGHTFALL / ISOLATED DEVELOPER WORLD</div><h1>COMMAND <em>SHOWCASE</em></h1><p>A controlled demonstration space. Each command is presented alone against a clean baseline.</p></div><button onClick={onExit}>RETURN TO KILLER LAB</button></header>
  <div className="showcase-layout">
   <nav className="showcase-list"><div className="showcase-list-title">COMMAND INDEX <span>{index+1}/{COMMANDS.length}</span></div>{COMMANDS.map((c,i)=><button key={c.name} className={i===index?"active":""} onClick={()=>change(i)}><small>{String(i+1).padStart(2,"0")} · {c.group}</small><b>{c.name}</b></button>)}</nav>
   <section className="showcase-stage">
    <div className="showcase-stage-top"><span>DEBUG WORLD / COMMAND ISOLATION</span><span>BASELINE RESET BETWEEN DEMOS</span></div>
    <div className="showcase-command"><small>COMMAND {String(index+1).padStart(2,"0")} / {item.group.toUpperCase()}</small><h2>{item.name}</h2><code>{item.syntax}</code><p>{item.summary}</p></div>
    <div className="showcase-comparison"><div className="showcase-state"><small>BEFORE</small><strong>{item.before}</strong><div className="showcase-meter"><i style={{width:"22%"}}/></div><span>BASELINE STATE</span></div><div className="showcase-arrow">→</div><div className="showcase-state changed"><small>AFTER COMMAND</small><strong>{item.after}</strong><div className="showcase-meter"><i style={{width:(item.magnitude*20)+"%"}}/></div><span>DEMONSTRATED IMPACT</span></div></div>
    <div className="showcase-impact"><div><small>CHANGE MAGNITUDE</small><strong>{item.magnitude}/5</strong></div><div className="impact-pips">{[1,2,3,4,5].map(n=><i key={n} className={n<=item.magnitude?"filled":""}/>)}</div><div><small>AFFECTED SCOPE</small><strong>{item.scope}</strong></div></div>
    <div className="showcase-note"><b>ISOLATION RULE</b><span>This is a demonstration copy. It does not modify the live Killer Lab session or a normal trial. Select one command at a time to inspect its intended effect.</span></div>
    <div className="showcase-controls"><button onClick={()=>change(index-1)} disabled={index===0}>PREVIOUS</button><button className="play" onClick={()=>setPlaying(v=>!v)}>{playing?"PAUSE SHOWCASE":"PLAY SLOW SHOWCASE"}</button><button onClick={()=>change(index+1)} disabled={index===COMMANDS.length-1}>NEXT COMMAND</button><label>PACE <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={1.5}>1.5×</option></select></label></div>
    <div className="showcase-progress"><i style={{width:((index+1)/COMMANDS.length*100)+"%"}}/></div>
   </section>
  </div>
 </main>
}
