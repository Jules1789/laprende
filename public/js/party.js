import { MINIGAMES } from './minigames.js';

const AWARDS = [3, 2, 1, 0];
/** Nivel del primer minijuego; cada uno de los siguientes sube uno. */
export const DIFFICULTIES = [['Fácil', 1], ['Media', 4], ['Difícil', 8]];

/** Torneo de 2 a 4 jugadores por turnos, con los minijuegos en orden al azar. */
export function createParty(players, random = Math.random, base = 1) {
  const games = MINIGAMES.map((game) => ({ game, order: random(), seed: Math.floor(random() * 2 ** 31) })).sort((a, b) => a.order - b.order);
  const rounds = games.map(() => []);
  let turn = 0;
  const finished = () => turn >= games.length * players;

  /** De mayor a menor. Los empates reciben lo mismo y con 0 puntos no se gana nada. */
  const ranked = (points) => points.map((n, i) => ({
    player: i + 1, points: n, award: n > 0 ? AWARDS[points.filter((m) => m > n).length] : 0,
  })).sort((a, b) => b.points - a.points || a.player - b.player);
  const complete = () => rounds.filter((r) => r.length === players);

  function standings() {
    const totals = Array.from({ length: players }, (_, i) => ({ player: i + 1, total: 0 }));
    for (const round of complete()) for (const { player, award } of ranked(round)) totals[player - 1].total += award;
    return totals.sort((a, b) => b.total - a.total || a.player - b.player);
  }

  return {
    players,
    base,
    finished,
    /** A quién le toca y qué juega. */
    turn() {
      const round = Math.floor(turn / players), { game, seed } = games[round];
      return { game, seed, grade: base + round, player: (turn % players) + 1, round: round + 1, rounds: games.length };
    },
    /** Devuelve true si con esto terminó el minijuego para todos. */
    record(points) {
      rounds[Math.floor(turn / players)].push(points);
      turn++;
      return turn % players === 0;
    },
    lastRound: () => ranked(complete().at(-1)),
    standings,
    winners() {
      const all = standings();
      return all.filter((s) => s.total === all[0].total).map((s) => s.player);
    },
  };
}
