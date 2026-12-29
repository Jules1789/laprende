/** Juega solo: las puntas van a donde el juego sugiere, a 30 cuadros por segundo. */
export function player(game, { speed = 90 } = {}) {
  const tips = { left: { x: 60, y: 120 }, right: { x: 140, y: 120 } }, hidden = { left: false, right: false }, events = [];
  let t = 1000;
  const step = (goals = game.hint()) => {
    t += 33;
    for (const hand of ['left', 'right']) {
      const goal = goals[hand], tip = tips[hand];
      if (!goal) continue;
      const d = Math.hypot(goal.x - tip.x, goal.y - tip.y), move = Math.min(d, speed * 0.033);
      if (d) { tip.x += ((goal.x - tip.x) / d) * move; tip.y += ((goal.y - tip.y) / d) * move; }
    }
    const seen = (hand) => (hidden[hand] ? null : { ...tips[hand] });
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
