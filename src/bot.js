// Plays by itself: random legal answers. For the tests (and any "play for me" later).
import { CARDS, COLORS } from './data.js'
export function choices(g) {
  const me = g.who[g.active]
  const out = []
  const sets = me.hand.flatMap((a, i) => [[a], ...me.hand.slice(i + 1).map((b) => [a, b])])
  sets.push(me.hand.slice(0, 3), me.hand.slice())
  const places = [undefined, ...g.ghosts().slice(0, 6)]
  for (const c of sets) for (const at of places) {
    for (const a of ['move', 'shift', 'infect', 'execute']) out.push({ a, c, at })
    for (const a of ['upload', 'install', 'modify']) for (const col of COLORS) out.push({ a, c, at, col })
    for (const up of g.area) out.push({ a: 'upgrade', c, up, drop: c[0] })
  }
  return out.filter((x) => !g.cannot(x))
}
export function botAnswer(g, rnd) {
  const pick = (l) => l[Math.floor(rnd() * l.length)]
  const a = g.ask
  if (a.t === 'ok') return 'ok'
  if (a.t === 'main') {
    const l = choices(g)
    const good = l.filter((x) => x.a === 'infect' || x.a === 'install')
    if (good.length && rnd() < 0.7) return pick(good)
    if (!l.length || rnd() < 0.12) return { a: 'end', keep: g.who[g.active].turns < 2 ? pick(g.who[g.active].hand) : undefined }
    return pick(l)
  }
  if (a.t === 'move') {
    const to = g.all().map((to) => ({ to, carry: g.pieces(a.at, false).slice(0, 1).map((p) => p.split(':')[1]) })).filter((x) => !g.check(x))
    return !to.length || rnd() < 0.2 ? 'done' : pick(to)
  }
  if (a.done && (!a.from.length || rnd() < 0.25)) return 'done'
  return pick(a.from)
}
export const named = (id) => CARDS[id].n
