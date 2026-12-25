import assert from "node:assert/strict";
import { createServer } from "vite";

globalThis.navigator ||= { userAgent: "Nightfall killer power regression tests" };
const vite = await createServer({ configFile: "./vite.config.ts", server: { middlewareMode: true }, appType: "custom" });
try {
  const { createLab, stepLab } = await vite.ssrLoadModule("/src/lab/engine.ts");
  const dt = 0.04;
  const advance = (state, seconds) => {
    const count = Math.ceil(seconds / dt);
    for (let i = 0; i < count; i++) stepLab(state, Math.min(dt, seconds - i * dt), { aimX: state.x + 1, aimY: state.y });
  };
  const disableDummies = (state) => state.dummies.forEach((d) => { d.status = "downed"; });
  const prepareTarget = (state, index, x, y) => {
    disableDummies(state);
    const target = state.dummies[index];
    Object.assign(target, { x, y, status: "healthy", hits: 0, marked: false, stalk: 0, hindered: 0 });
    return target;
  };
  const strike = (state, target, lunge = false) => {
    state.attackCd = 0;
    if (lunge) state.lungeCd = 0;
    stepLab(state, 0, { aimX: target.x, aimY: target.y, attack: !lunge, lunge });
  };

  // Warden: three confirmed hits charge Judgment; empowered lunge consumes it and leaves a hazard.
  {
    const s = createLab("warden");
    for (let i = 0; i < 3; i++) {
      const d = prepareTarget(s, i, 540, 400);
      strike(s, d);
      assert.equal(d.status, "injured", "Warden should confirm each setup hit");
    }
    assert.equal(s.wardenStacks, 3, "Warden must cap at three Judgment stacks");
    const d = prepareTarget(s, 3, 330, 400);
    strike(s, d, true);
    assert.equal(d.status, "injured", "Charged Warden lunge should reach beyond a basic attack");
    assert.equal(s.wardenStacks, 0, "Charged Warden lunge must consume all stacks");
    assert.ok(s.hazards.length > 0, "Warden hit must leave a temporary hazard");
    assert.ok(Math.abs(s.lungeCd - 3.2) < 1e-9, "Warden empowered lunge should use its 3.2-second cooldown");
  }

  // The sandbox can hold targets still so attack timing and power range can be isolated.
  {
    const s = createLab("warden");
    s.dummyBehavior = "stationary";
    const d = prepareTarget(s, 0, 700, 200);
    const before = { x: d.x, y: d.y };
    advance(s, 2);
    assert.deepEqual({ x: d.x, y: d.y }, before, "Stationary dummy mode must freeze target movement");
  }

  // Line of sight: an otherwise reachable target behind a wall must not be hit.
  {
    const s = createLab("warden");
    s.x = 480; s.y = 300;
    const d = prepareTarget(s, 0, 480, 390);
    strike(s, d, true);
    assert.equal(d.hits, 0, "Walls must block an otherwise in-range lunge");
  }

  // Hollow: six seconds outside the terror-radius threshold marks a target; a hit consumes the mark.
  {
    const s = createLab("hollow");
    s.dummyBehavior = "stationary";
    const d = prepareTarget(s, 0, 720, 400);
    advance(s, 6.2);
    assert.equal(d.marked, false, "Hollow must not mark a survivor who remains inside its configured 250px terror radius");
    d.x = 760;
    advance(s, 6.2);
    assert.equal(d.marked, true, "Hollow should mark a survivor after six seconds outside its radius");
    Object.assign(d, { x: 540, y: 400, status: "healthy", hits: 0 });
    strike(s, d);
    assert.equal(d.marked, false, "Hollow's successful hit must consume the mark");
    assert.ok(d.hindered >= 5.9, "Consuming a mark must apply approximately six seconds of hinder");
  }

  // Chorus: charges every fourteen seconds, stores at most two, and spends a charge on a powered lunge.
  {
    const s = createLab("chorus");
    disableDummies(s);
    advance(s, 14.1);
    assert.equal(s.chorusCharges, 1, "Chorus should gain a charge after fourteen seconds");
    const d = prepareTarget(s, 0, 580, 400);
    strike(s, d, true);
    assert.equal(d.status, "injured", "Charged Chorus dash should reach its extended target");
    assert.equal(s.chorusCharges, 0, "Chorus dash must consume one charge");
    assert.ok(Math.abs(s.lungeCd - 1.6) < 1e-9, "Chorus should use its 1.6-second dash recovery");
    advance(s, 28.1);
    assert.ok(s.chorusCharges <= 2, "Chorus charges must never exceed two");
  }

  // Ravager: hits build Rage, increase movement speed, and decay after inactivity.
  {
    const s = createLab("ravager");
    const d = prepareTarget(s, 0, 540, 400);
    strike(s, d);
    assert.equal(s.rageStacks, 1, "Ravager hit should add a Rage stack");
    const before = s.x;
    stepLab(s, dt, { right: true, aimX: s.x + 1, aimY: s.y });
    assert.ok(s.x - before > 6.12, "Rage should increase movement speed above the base rate");
    advance(s, 6.4);
    assert.equal(s.rageStacks, 0, "Rage stacks should decay after sustained inactivity");
  }

  // Harvester: collecting four fragmites triggers a twelve-second frenzy and its movement bonus.
  {
    const s = createLab("harvester");
    disableDummies(s);
    s.pickups.forEach((p, i) => Object.assign(p, { x: s.x + (i < 4 ? 0 : 300), y: s.y, taken: false }));
    stepLab(s, 0, { aimX: s.x + 1, aimY: s.y });
    assert.equal(s.frenzy, 12, "Four collected fragmites should activate a twelve-second frenzy");
    assert.equal(s.fragments, 0, "Fragmite count should reset when frenzy activates");
    const before = s.x;
    stepLab(s, dt, { right: true, aimX: s.x + 1, aimY: s.y });
    assert.ok(s.x - before > 6.8, "Harvester frenzy should increase movement speed");
  }

  // Shadow: charge builds over time; four quiet seconds activate a five-second vanish and empower the next strike.
  {
    const s = createLab("shadow");
    disableDummies(s);
    advance(s, 28.1);
    assert.equal(s.shadowCharge, 0, "Shadow charge should be spent when quiet conditions are met");
    assert.ok(s.vanish > 4.8, "Shadow should enter its five-second vanish state");
    assert.equal(s.shadowEmpowered, true, "Vanish should empower the next lunge");
    const d = prepareTarget(s, 0, 600, 400);
    strike(s, d, true);
    assert.equal(d.status, "injured", "Shadow empowered lunge should hit its extended target");
    assert.equal(s.shadowEmpowered, false, "Shadow empowered strike must be consumed");
    assert.ok(Math.abs(s.lungeCd - 3.2) < 1e-9, "Shadow empowered lunge should use its 3.2-second cooldown");
  }

  console.log("Killer power regression tests passed: Warden, Hollow, Chorus, Ravager, Harvester, Shadow.");
} finally {
  await vite.close();
}
