// Plays by itself: random legal answers. For the tests (and any "play for me" later).
import { CARDS, COLORS } from './data.js'
export function choices(g) {
  const me = g.who[g.active]
  const out = []
  const sets = me.hand.flatMap((a, i) => [[a], ...me.hand.slice(i + 1).map((b) => [a, b])])
  sets.push(me.hand.slice(0, 3), me.hand.slice())
  const places = [undefined, ...g.ghosts().slice(0, 6)]
  for (const c of sets) for (const at of places) {
    out.push({ a: 'tile', c, at })
    for (const a of ['move', 'shift', 'infect', 'execute']) out.push({ a, c, at })
    for (const a of ['upload', 'install', 'modify']) for (const col of COLORS) out.push({ a, c, at, col })
    for (const up of g.area) out.push({ a: 'upgrade', c, up, drop: c[0] })
  }
  const help = g.helpers([]).slice(0, 3)
  for (const c of sets.slice(0, 12)) for (const h of help) for (const x of [{ a: 'move' }, { a: 'shift' }, { a: 'infect' }, ...COLORS.map((col) => ({ a: 'upload', col }))]) out.push({ ...x, c, help: [CARDS[h].int === 'double' ? [h, c[0]] : [h]] })
  for (const k of me.hand) if (CARDS[k].copy) for (const c of me.hand) out.push({ a: 'execute', c: [k, c] })
  out.push({ a: 'twin' })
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
    const me = g.who[g.active]
    if (!l.length || rnd() < 0.12) return { a: 'end', keep: me.turns >= 2 ? undefined : g.keeps() > 1 ? me.hand.slice(0, Math.floor(rnd() * 4)) : pick(me.hand) }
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
