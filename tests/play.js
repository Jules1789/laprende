/** Juega solo: las puntas van a donde el juego sugiere, a 30 cuadros por segundo. `detour`: lo que cada una pasea antes de empezar. */
export function player(game, { speed = 90, shake = null, detour = 0 } = {}) {
  const tips = { left: { x: 60, y: 120 }, right: { x: 140, y: 120 } }, hidden = { left: false, right: false }, events = [];
  let t = 1000, wandered = 0;
  const step = (goals = game.hint()) => {
    t += 33;
    if (wandered < detour) {
      const turn = wandered / 15;
      wandered += speed * 0.033;
      for (const hand in tips) { tips[hand].x += speed * 0.033 * Math.cos(turn); tips[hand].y -= speed * 0.033 * Math.sin(turn); }
      goals = {};
    }
    for (const hand of ['left', 'right']) {
      const goal = goals[hand], tip = tips[hand];
      if (!goal) continue;
      const d = Math.hypot(goal.x - tip.x, goal.y - tip.y), move = Math.min(d, speed * 0.033);
      if (d) { tip.x += ((goal.x - tip.x) / d) * move; tip.y += ((goal.y - tip.y) / d) * move; }
    }
    const seen = (hand) => {
      if (hidden[hand]) return null;
      const by = shake ? shake() : { x: 0, y: 0 };
      return { x: tips[hand].x + by.x, y: tips[hand].y + by.y };
    };
    const now = game.update({ left: seen('left'), right: seen('right') }, t);
    events.push(...now.map((e) => e.type));
    return now;
  };
  return {
    tips, hidden, events, step, now: () => t, skip: (ms) => { t += ms; },
    run(ms, goals) { for (let i = 0; i < ms / 33; i++) step(goals); },
    until(type, max = 60000) {
      for (let i = 0; i < max / 33; i++) if (step().some((e) => e.type === type)) return true;
      return false;
    },
  };
}

/**
 * Temblor de la punta detectada, como en el video real con la pinza casi quieta:
 * 95 % de los cuadros se mueve menos de 2.5 unidades y 1 % brinca unas 6.
 */
export function cameraShake(random) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  return () => (random() < 0.01 ? { x: 6 * Math.sign(random() - 0.5), y: 0 } : { x: 1 * normal(), y: 1 * normal() });
}
