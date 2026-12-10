// Builds hooks/scene.ts: a Saigon market seen from above at a slant (like a pixel RPG),
// where little stories play out. Run: node tools/build-scene.mjs  (the mod never runs this file)
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { DEF } from '../hooks/palette.js'

// ---------- palette ----------
const C = {
  k: '#2a1c14', s: '#e2a676', M: '#a0402a', h: '#ead48e', H: '#b8994d', a: '#2a1c14', A: '#d9d4cc',
  o: '#7a4a24', B: '#b07a3c', b: '#8a5a2a', m: '#f2a33a', D: '#d93a7c', G: '#5aa84a', L: '#2f7a32',
  R: '#c8322c', w: '#f2efe6', z: '#ffffff', y: '#e8c23a', c: '#3b7fd0', g: '#9aa3a8', x: '#c9d6dc',
  r: '#d2452f', e: '#2f8f86', p: '#7a4fa0', u: '#3b6fb5', n: '#8a5a32', N: '#6a4024', d: '#3a3550',
  q: '#e07a2a', t: '#d8a24a', T: '#8a6a3a', i: '#f4b6c8', v: '#58b0a0', W: '#7fb6d8',
}

// ---------- characters stay clear of the chat's words ----------
// Every color a person or animal wears keeps at least TEXT_GAP:1 contrast from the chat's text in the
// mode it shows, so a passer-by behind a line of text never reads as part of it. By day the words are
// near-black, so dark hair, legs and eyes are lifted (`lift`, baked into the art); at night the words are
// near-white, so light shirts, skin and fur are dimmed by CSS (`nightRules`).
const TEXT_GAP = 3
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const lum = hex => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const mix = (a, b, t) => '#' + rgb(a).map((c, i) => Math.round((c + (rgb(b)[i] - c) * t) * 255).toString(16).padStart(2, '0')).join('')
// the least mix of `hex` toward `to` that stands TEXT_GAP:1 from `text`
function clear(hex, text, to) {
  if (ratio(hex, text) >= TEXT_GAP) return hex
  let lo = 0, hi = 1
  for (let i = 0; i < 20; i++) { const t = (lo + hi) / 2; ratio(mix(hex, to, t), text) >= TEXT_GAP ? (hi = t) : (lo = t) }
  return mix(hex, to, hi)
}
const DAY_TEXT = DEF.light.gray.anchors['text-primary'], NIGHT_TEXT = DEF.dark.gray.anchors['text-primary']
const NIGHT = DEF.dark.gray.anchors['surface-0']
const lift = hex => clear(hex, DAY_TEXT, '#ffffff')
const dim = hex => clear(hex, NIGHT_TEXT, NIGHT)
// the palette characters are drawn in
const CC = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, lift(v)]))
// colors set on a person's wrapper (`--t` and friends), dimmed at night by `nightRules`
const WORN = new Set()

// One <path> per color from rows of characters; '.' is empty.
function grid(rows, map = {}, ox = 0, oy = 0) {
  const byColor = new Map()
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      if (ch === '.' || ch === ' ') { x++; continue }
      let end = x
      while (end < row.length && row[end] === ch) end++
      const color = map[ch] ?? C[ch]
      if (!color) throw new Error(`no color for ${ch}`)
      const list = byColor.get(color) ?? []
      list.push(`M${ox + x} ${oy + y}h${end - x}v1h${x - end}z`)
      byColor.set(color, list)
      x = end
    }
  })
  return [...byColor].map(([color, d]) => `<path ${color.startsWith('var(') ? `style="fill:${color}"` : `fill="${color}"`} d="${d.join('')}"/>`).join('')
}
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`
const at = (x, y, svg, flip = false) => `<g transform="translate(${x},${y})${flip ? ' scale(-1,1)' : ''}">${svg}</g>`

// a pixel disc, squashed for a slanted view, optionally striped in wedges (parasols)
function disc(r, c1, c2 = c1, wedges = 8, squash = 1) {
  const rows = []
  const ry = Math.max(1, Math.round(r * squash))
  for (let y = -ry; y < ry; y++) {
    let row = ''
    for (let x = -r; x < r; x++) {
      const yy = (y + 0.5) / squash
      const inside = (x + 0.5) ** 2 + yy ** 2 <= r * r
      const w = Math.floor(((Math.atan2(yy, x + 0.5) + Math.PI) / (2 * Math.PI)) * wedges)
      row += inside ? (w % 2 ? '2' : '1') : '.'
    }
    rows.push(row)
  }
  return grid(rows, { 1: c1, 2: c2 }, -r, -ry)
}

// ---------- people: standing, facing right, feet on 0,0 ----------
const HEAD = {
  hair: ['...aaaa...', '..aaaaaa..', '..aasssa..', '..assksk..', '..asssss..', '...ssMs...'],
  hat: ['....hh....', '...hhhh...', '..hhHhhh..', 'HHHHHHHHHH', '...sksks..', '...ssMs...'],
  bun: ['....aa....', '...aaaa...', '..aasssa..', '..assksk..', '..asssss..', '...ssMs...'],
}
const BACK = {
  hair: ['...aaaa...', '..aaaaaa..', '..aaaaaa..', '..aaaaaa..', '...aaaa...', '...ssss...'],
  hat: ['....hh....', '...hhhh...', '..hhhhhh..', 'HHHHHHHHHH', '...aaaa...', '...ssss...'],
  bun: ['....aa....', '...aaaa...', '..aaaaaa..', '..aaaaaa..', '...aaaa...', '...ssss...'],
}
const TORSO = ['..tttttt..', '.stttttts.', '.stttttts.', '..llllll..']
const DRESS = ['..tttttt..', '.stttttts.', '.stttttts.', '..tttttt..']
const LEGS = [['..ll..ll..', '..kk..kk..'], ['...llll...', '...kkkk...']]
const KID = ['..aaaa..', '.aaaaaa.', '.asksks.', '..ssMs..', '.tttttt.', 'stttttts', '.llllll.']
const KID_BACK = ['..aaaa..', '.aaaaaa.', '.aaaaaa.', '..ssss..', '.tttttt.', 'stttttts', '.llllll.']
const KID_LEGS = [['.ll..ll.', '.kk..kk.'], ['..llll..', '..kkkk..']]

const legs = (frames, map, ox, oy) => `<g class="fa">${grid(frames[0], map, ox, oy)}</g><g class="fb">${grid(frames[1], map, ox, oy)}</g>`
// Every body is drawn once in <defs>, colored by --t (top), --l (legs), --a (hair), and reused with <use>.
const VAR = { ...CC, t: 'var(--t)', l: 'var(--l)', a: 'var(--a)' }
// a character's drawing, marked so the night rules can dim its light colors
const DRAWN = []
const pp = svg => (DRAWN.push(svg), `<g class="p">${svg}</g>`)
const PEOPLE_DEFS = (() => {
  let d = ''
  for (const kind of ['hair', 'hat', 'bun']) {
    for (const [sfx, body] of [['', TORSO], ['D', DRESS]]) {
      d += `<g id="${kind}${sfx}F">${grid([...HEAD[kind], ...body], VAR, -5, -12)}</g><g id="${kind}${sfx}B">${grid([...BACK[kind], ...body], VAR, -5, -12)}</g>`
    }
    d += `<g id="${kind}T">${grid([...HEAD[kind], ...TORSO.slice(0, 3)], VAR, -5, -12)}</g>`
  }
  d += `<g id="kidF">${grid(KID, VAR, -4, -9)}</g><g id="kidB">${grid(KID_BACK, VAR, -4, -9)}</g><g id="kidT">${grid(KID.slice(0, 6), VAR, -4, -9)}</g>`
  d += `<g id="LA">${grid(LEGS[0], VAR, -5, -2)}</g><g id="LB">${grid(LEGS[1], VAR, -5, -2)}</g>`
  d += `<g id="KA">${grid(KID_LEGS[0], VAR, -4, -2)}</g><g id="KB">${grid(KID_LEGS[1], VAR, -4, -2)}</g>`
  // marked on each drawing, since a <use> copies the drawing and not what holds it
  DRAWN.push(d)
  return d.replaceAll('<g id="', '<g class="p" id="')
})()
const use = (id, cls = '') => `<use${cls ? ` class="${cls}"` : ''} href="#${id}"/>`
// who: { f: front, b: back, walk: walking legs, stand: still legs, top: head+torso only (seated), wrap: sets the colors }
function who(kind, t, l = C.d, a = C.a, dress = false) {
  ;[t, l, a] = [t, l, a].map(lift)
  WORN.add(`t:${t}`).add(`l:${l}`).add(`a:${a}`)
  const wrap = s => `<g style="--t:${t};--l:${l};--a:${a}">${s}</g>`
  if (kind === 'kid') return { f: use('kidF'), b: use('kidB'), walk: use('KA', 'fa') + use('KB', 'fb'), stand: use('KA'), top: use('kidT'), wrap, h: 9 }
  const k = kind + (dress ? 'D' : '')
  return { f: use(k + 'F'), b: use(k + 'B'), walk: use('LA', 'fa') + use('LB', 'fb'), stand: use('LA'), top: use(kind + 'T'), wrap, h: 12 }
}
const still = (p, x, y, flip = false) => at(x, y, p.wrap(p.f + p.stand), flip)
const seated = (p, x, y, flip = false, stool = C.c) => at(x, y, grid(['cccc', 'c..c'], { c: stool }, -2, -2) + `<g transform="translate(0,-2)">${p.wrap(p.top)}</g>`, flip)

// ---------- animals and things, facing right, feet on 0,0 ----------
const DOG = (n = C.n) => pp(grid(['.......NN.', 'n......nkn', '.nnnnnnnnk', '.nnnnnnn..'], { ...CC, n: lift(n) }, -5, -6) +
  legs([['.n.n..n.n.', '.n.n..n.n.'], ['..nn...nn.', '..nn...nn.']], { ...CC, n: lift(n) }, -5, -2))
const DOG_SLEEP = pp(grid(['.NN.......', 'nnnnnnnnn.', 'nknnnnnnnn', '.nnnnnnnn.'], CC, -5, -4))
const CAT = pp(grid(['q....q.q', 'q....qqq', '.qqqqqkq', '.qqqqqq.'], CC, -4, -5) + legs([['.q.q.q.q'], ['..q.q.q.']], CC, -4, -1))
const CHICK = pp(grid(['....r.', '...zkq', 'z..zzz', 'zzzzzz', '.zzzz.'], CC, -3, -6) + legs([['..q.q.'], ['...qq.']], CC, -3, -1))
// small things drawn once in <defs> and reused
const THING_DEFS = `<g id="pg">${pp(grid(['..gk', 'gggq', '.q..'], CC, -2, -3))}</g><g id="fs">${grid(['xxxx.x', 'xkxxxx'], { x: '#7f949e' }, -3, -1)}</g>` +
  `<g id="bk">${grid(['.1212.', '212121', 'BBBBBB', 'BbBbBb', '.BBBB.'], { 1: 'var(--t)', 2: 'var(--l)' }, -3, -4)}</g>`
const PIGEON = '<use href="#pg"/>'
const FISH = '<use href="#fs"/>'
const BILL = grid(['GGG', 'GyG'], {}, -1, -1)
const CANDY = grid(['y.D.y', '.DDD.'], {}, -2, -1)
const BAG = grid(['.r.', 'rrr', 'rrr'], {}, -1, -1)
const BASKET = (f1, f2) => `<use href="#bk" style="--t:${f1};--l:${f2}"/>`
const BOWL = grid(['zttz', '.zz.'], {}, -2, -1)
const STOOL = c => grid(['cccc', 'c..c'], { c }, -2, -2)
const TEAR = grid(['W....W', 'W....W'], {}, -3, -6)

// speech bubble above a head of height h, with a 5x3 icon
const ICON = {
  ask: ['.kk..', '...k.', '..k..'], dots: ['.....', 'k.k.k', '.....'], money: ['GGGGG', 'GyGyG', 'GGGGG'],
  bang: ['..r..', '..r..', '..k..'], heart: ['.D.D.', '.DDD.', '..D..'], candy: ['y.D.y', '.DDD.', 'y.D.y'],
  cry: ['u...u', 'u...u', '.kkk.'], angry: ['r.r.r', '.rrr.', 'r.r.r'], zzz: ['kkk..', '.k...', 'kkk..'],
  honk: ['r.r.r', '.....', 'r.r.r'], bone: ['z...z', 'zzzzz', 'z...z'], ouch: ['r...r', '.r.r.', 'r...r'],
  fish: ['xxx.x', 'xkxxx', 'xxx.x'], note: ['..kk.', '..k..', 'kk...'],
}
const BUBBLE_DEFS = `<g id="bu">${grid(['.zzzzzzz.', 'zzzzzzzzz', 'zzzzzzzzz', 'zzzzzzzzz', '.zzzzzzz.', '...zz....', '...z.....'], {}, -4, -21)}</g>` +
  Object.entries(ICON).map(([k, rows]) => `<g id="i${k}">${grid(rows, {}, -2, -20)}</g>`).join('')
const bubble = (icon, h = 12) => {
  const inner = `<use href="#bu"/><use href="#i${icon}"/>`
  return h === 12 ? inner : `<g transform="translate(0,${12 - h})">${inner}</g>`
}

// ---------- animation helpers ----------
let css = ''
let uid = 0
const pct = p => `${+p.toFixed(2)}%`
// an animation's delay, left out when there is none
const wait = d => (d ? ` ${d}s` : '')
const len = n => (n ? `${n}px` : '0')
// An actor follows a track of [percent, x, y, facing] where facing is 'r', 'l' or 'u' (seen from behind)
// for the leg of the trip that starts there. Bubbles and held things in `shows` ride along unflipped.
function actor({ track, dur, delay = 0, front, back = '', shows = [], once = false }) {
  const id = uid++
  const [, x0, y0, f0] = track[0]
  let kt = '', kf = '', kv = '', kb = ''
  track.forEach(([p, x, y, f]) => {
    kt += `${pct(p)}{transform:translate(${len(x - x0)}${y === y0 ? '' : `,${len(y - y0)}`})}`
    kf += `${pct(p)}{transform:scaleX(${f === 'l' ? -1 : 1})}`
    kv += `${pct(p)}{opacity:${f === 'u' ? 0 : 1}}`
    kb += `${pct(p)}{opacity:${f === 'u' ? 1 : 0}}`
  })
  const runs = once ? '1 forwards' : 'infinite'
  const lin = `${dur}s linear${wait(delay)} ${runs}`
  const step = `${dur}s step-end${wait(delay)} ${runs}`
  css += `.t${id}{animation:t${id} ${lin}}@keyframes t${id}{${kt}}`
  const flips = new Set(track.map(([, , , f]) => f === 'l')).size > 1
  const hasBack = track.some(([, , , f]) => f === 'u')
  const turnsAround = new Set(track.map(([, , , f]) => f === 'u')).size > 1
  let flipAttr = ''
  if (flips) css += `.f${id}{transform:scaleX(${f0 === 'l' ? -1 : 1});animation:f${id} ${step}}@keyframes f${id}{${kf}}`
  else if (f0 === 'l') flipAttr = ' transform="scale(-1,1)"'
  let inner = front
  if (back && hasBack && !turnsAround) inner = back
  else if (back && turnsAround) {
    css += `.v${id}{opacity:${f0 === 'u' ? 0 : 1};animation:v${id} ${step}}@keyframes v${id}{${kv}}`
    css += `.w${id}{opacity:${f0 === 'u' ? 1 : 0};animation:w${id} ${step}}@keyframes w${id}{${kb}}`
    inner = `<g class="v${id}">${front}</g><g class="w${id}">${back}</g>`
  }
  const over = shows.map(([svg, windows]) => blink(svg, windows, dur, delay)).join('')
  return `<g transform="translate(${x0},${y0})"><g class="t${id}"><g${flips ? ` class="f${id}"` : flipAttr}>${inner}</g>${over}</g></g>`
}
// a person as an actor
const walker = (p, opts) => actor({ ...opts, front: p.wrap(p.f + p.walk) + (opts.carry ?? ''), back: p.wrap(p.b + p.walk) + (opts.carry ?? '') })

// ---------- making room for the chat ----------
// 'normal': the market goes about its day. 'out': whoever is in the middle walks off to the sides
// and waits there. 'back': they walk back to where the normal loop starts them.
let MODE = 'normal'
const OUT_DUR = 2.5
// The app's sidebar covers about the first 97 of 480 units, the chat column about 177 to 405.
const LEFT_SHIFT = 80
const CHAT_MID = 290
const inView = ([x, y]) => x >= 0 && x <= 480 && y >= 36 && y <= 300
// the point at percent p along a track
function along(track, p) {
  for (let j = 1; j < track.length; j++) {
    const [p1, x1, y1] = track[j - 1], [p2, x2, y2] = track[j]
    if (p <= p2) { const k = p2 === p1 ? 0 : (p - p1) / (p2 - p1); return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k] }
  }
  return track[track.length - 1].slice(1, 3)
}
let sideSlot = 0
// Someone who walks through the middle: in 'normal' they do `opts`; otherwise they make room.
function central(make, opts) {
  if (MODE === 'normal') return make(opts)
  const start = inView(along(opts.track, 0)) ? along(opts.track, 0) : along(opts.track, 50)
  const left = start[0] < CHAT_MID
  const slot = sideSlot++
  const edge = [left ? 146 + (slot % 4) * 7 : 418 + (slot % 3) * 8, Math.max(70, Math.min(290, start[1]))]
  const out = left ? 'l' : 'r', inward = left ? 'r' : 'l'
  if (MODE === 'out') {
    return make({ ...opts, shows: [], once: true, delay: 0, dur: OUT_DUR,
      track: [[0, ...start, out], [92, ...edge, out], [100, ...edge, inward]] })
  }
  const home = along(opts.track, 0)
  const target = inView(home) ? home : [left ? -20 : 500, edge[1]]
  const face = target[0] < edge[0] ? 'l' : 'r'
  return make({ ...opts, shows: [], once: true, delay: 0, dur: OUT_DUR, track: [[0, ...edge, face], [100, ...target, opts.track[0][3]]] })
}
// shown only inside the given windows of a loop
function blink(svg, windows, dur, delay = 0) {
  const id = uid++
  let k = '0%{opacity:0}'
  windows.forEach(([a, b]) => { k += `${pct(a)}{opacity:1}${pct(b)}{opacity:0}` })
  css += `.b${id}{opacity:0;animation:b${id} ${dur}s step-end${wait(delay)} infinite}@keyframes b${id}{${k}}`
  return `<g class="b${id}">${svg}</g>`
}
function bob(svg, dy = 1, dur = 1.2, delay = 0) {
  const id = uid++
  css += `.o${id}{animation:o${id} ${dur}s step-end${wait(delay)} infinite}@keyframes o${id}{50%{transform:translateY(${dy}px)}}`
  return `<g class="o${id}">${svg}</g>`
}
// walk a straight line forever
function stroll(p, from, to, speed, delay = 0) {
  const f = Math.abs(to[0] - from[0]) < Math.abs(to[1] - from[1]) ? (to[1] < from[1] ? 'u' : 'r') : (to[0] < from[0] ? 'l' : 'r')
  const dur = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / speed)
  return central(o => walker(p, o), { track: [[0, ...from, f], [100, ...to, f]], dur, delay })
}

// ---------- the ground ----------
function ground() {
  let s = '<rect class="bg" width="480" height="300"/>'
  s += '<rect class="road" width="480" height="30"/>'
  for (let x = 0; x < 480; x += 20) s += rect(x, 17, 10, 1, '#e8d9a8', ' opacity=".7"')
  s += rect(0, 30, 480, 3, '#b8ab94') + rect(0, 33, 480, 1, '#9a8f7a')
  ;[[60, 44], [150, 70], [222, 52], [300, 90], [140, 160], [250, 140], [330, 200], [190, 230], [96, 286], [410, 292], [280, 270], [210, 180], [360, 120], [120, 110]]
    .forEach(([x, y]) => s += `<rect class="speck" x="${x}" y="${y}" width="3" height="1"/><rect class="speck" x="${x + 1}" y="${y + 1}" width="1" height="1"/>`)
  s += grid(['..WWWW..', '.WWWWWWW', 'WWWWWWW.', '.WWWW...'], {}, 92, 214).replace(/<path/g, '<path opacity=".55"')
  return s
}

// ---------- stalls with their vendors ----------
const VENDOR = {
  fruit: who('hat', C.p), candy: who('bun', C.y, C.d), fish: who('hair', C.w, C.u), cook: who('hat', C.w, C.d),
  veg: who('hat', C.v), coffee: who('hair', C.k, C.d, '#4a3a2a'),
}
function stalls() {
  let s = ''
  const m1 = s.length // the left-hand stalls sit clear of the app's sidebar
  // 1 fruit mat
  s += still(VENDOR.fruit, 46, 52) + rect(28, 50, 62, 36, '#3b6fb5') + rect(29, 51, 60, 34, '#4c82c4')
  ;[[38, 62, C.m, C.q], [50, 62, C.D, C.G], [62, 62, C.y, C.G], [76, 62, C.R, C.D], [44, 78, C.G, C.L], [58, 78, C.m, C.y], [72, 78, C.D, C.R]]
    .forEach(([x, y, a, b]) => s += at(x, y, BASKET(a, b)))
  // 2 candy stand
  s += still(VENDOR.candy, 34, 104) + rect(16, 104, 38, 4, '#a07040') + rect(16, 108, 38, 12, C.t) + rect(16, 108, 38, 1, '#f0c878')
  ;[[21, D => D, C.D], [28, 0, C.y], [35, 0, C.G], [42, 0, C.c], [49, 0, C.i]].forEach(([x, , f]) => s += at(x, 104, grid(['.zz.', 'z11z', 'z11z', 'zzzz'], { 1: f }, -2, -4)))
  // 3 fish boxes
  s += still(VENDOR.fish, 44, 184) + rect(20, 184, 22, 12, C.z) + rect(21, 185, 20, 10, '#e3f1f6') + rect(46, 184, 22, 12, C.z) + rect(47, 185, 20, 10, '#e3f1f6')
  ;[[27, 188], [34, 192], [53, 188]].forEach(([x, y]) => s += at(x, y, FISH))
  s = s.slice(0, m1) + `<g transform="translate(${LEFT_SHIFT},0)">` + s.slice(m1) + '</g>'
  // 4 phở: cook behind a pot, a low table, diners
  s += still(VENDOR.cook, 432, 60, true)
  s += at(422, 64, disc(7, '#5a5a5a', '#5a5a5a', 1, 0.6)) + at(422, 63, disc(6, '#c98a3a', '#c98a3a', 1, 0.5)) + rect(414, 64, 16, 6, '#4a4a4a')
  s += seated(who('hair', C.g), 396, 84) + seated(who('hat', C.q), 410, 84, true) // facing us, behind the table
  s += rect(390, 84, 28, 3, '#b07a44') + rect(390, 87, 28, 6, '#9a6234') + rect(391, 93, 2, 4, C.o) + rect(415, 93, 2, 4, C.o)
  s += at(398, 85, BOWL) + at(410, 85, BOWL)
  // 5 vegetables and a scale
  s += still(VENDOR.veg, 466, 156, true) + rect(400, 150, 56, 30, '#6a8f3a') + rect(401, 151, 54, 28, '#7aa046')
  for (let i = 0; i < 5; i++) s += at(408 + i * 10, 160, grid(['.G.', 'GLG', 'GLG', '.w.'], {}, -1, -3)) + at(408 + i * 10, 173, grid(['qq.', 'qqq', 'L..'], {}, -1, -2))
  s += rect(441, 186, 9, 7, '#8a8f94') + at(445, 186, disc(4, '#c9d6dc', '#c9d6dc', 1, 0.9)) + at(445, 186, disc(3, '#f2efe6', '#f2efe6', 1, 0.9))
  // 6 coffee cart
  s += still(VENDOR.coffee, 425, 224) + rect(408, 224, 34, 4, '#2a5fa0') + rect(408, 228, 34, 12, C.c) + rect(410, 230, 30, 5, '#cfe6ef')
  ;[0, 1, 2, 3].forEach(i => s += at(414 + i * 7, 234, grid(['xx', i % 2 ? 'Nx' : 'qx'], {}, 0, -3)))
  s += at(412, 242, grid(['.kk.', 'kggk', '.kk.'], {}, -2, -1)) + at(438, 242, grid(['.kk.', 'kggk', '.kk.'], {}, -2, -1))
  // 7 hammock posts
  s += rect(398, 258, 3, 16, C.T) + rect(470, 258, 3, 16, C.T)
  s += '<path d="M401 262 Q436 276 470 262" stroke="#5a3a22" stroke-width="1" fill="none"/>'
  // 9 flower buckets, right
  s += still(who('bun', C.D, C.d), 428, 118) + rect(394, 120, 64, 3, '#a07040')
  ;[[398, C.r], [407, C.y], [416, C.z], [425, C.D], [434, C.q], [443, C.p], [452, C.r]].forEach(([x, f]) =>
    s += at(x, 132, grid(['1.1.1', '.111.', '1L1L1', '.LLL.', '.ggg.', '.ggg.'], { 1: f }, -2, -6)))
  const m10 = s.length // the left-hand stalls sit clear of the app's sidebar
  // 10 clothes rail, left
  s += still(who('hair', C.e, C.d), 114, 238, true)
  s += rect(62, 218, 1, 20, C.T) + rect(106, 218, 1, 20, C.T) + rect(62, 218, 45, 1, C.T)
  ;[C.r, C.u, C.y, C.e, C.D, C.w, C.p, C.q].forEach((f, i) => s += at(66 + i * 5, 219, grid(['.11.', '1111', '1111', '1111', '1111', '.11.'], { 1: f }, 0, 0)))
  // 8 chicken coop
  s += at(30, 268, disc(12, '#b0884a', '#8a6a3a', 12, 0.6)) + rect(19, 258, 22, 10, 'none', ' stroke="#8a6a3a" stroke-width="1"')
  for (let x = 21; x < 41; x += 4) s += rect(x, 258, 1, 10, '#8a6a3a')
  s += rect(18, 256, 24, 3, '#a07a3a')
  s = s.slice(0, m10) + `<g transform="translate(${LEFT_SHIFT},0)">` + s.slice(m10) + '</g>'
  return s
}

// parasols go over everyone's heads
function canopies() {
  return `<g transform="translate(${LEFT_SHIFT},0)">` + rect(40, 24, 1, 28, C.g) + at(40, 24, disc(18, '#d2452f', '#f2efe6', 8, 0.5)) +
    rect(16, 82, 1, 22, C.g) + at(16, 82, disc(11, '#e8c23a', '#d93a7c', 6, 0.5)) + '</g>' +
    rect(446, 30, 1, 30, C.g) + at(446, 30, disc(18, '#2f8f86', '#f2efe6', 8, 0.5))
}

// string lights over the market
function lights() {
  let s = '<path d="M0 40 Q240 50 480 40" stroke="#5a3a22" stroke-width=".6" fill="none" opacity=".7"/>'
  for (let i = 0; i < 20; i++) {
    const x = 12 + i * 24
    const y = 40 + 9 * (1 - ((x - 240) / 240) ** 2)
    s += `<rect class="glow" x="${x - 3}" y="${y - 2}" width="7" height="7" fill="#ffb347" opacity="0"/>` + rect(x - 1, y, 3, 3, i % 3 ? '#d2452f' : '#e8c23a')
  }
  return s
}

// ---------- the stories ----------
function stories() {
  let s = ''

  const mABC = s.length // the left-hand stalls sit clear of the app's sidebar
  // A. haggling over fruit, then paying (12s)
  {
    const D = 12
    s += blink(at(46, 52, bubble('money')), [[22, 40]], D) + blink(at(46, 52, bubble('heart')), [[86, 99]], D)
    const buyer = who('bun', C.i, C.d)
    s += actor({ track: [[0, 102, 80, 'l'], [100, 102, 80, 'l']], dur: D, front: bob(buyer.wrap(buyer.f + buyer.stand)),
      shows: [[bubble('ask'), [[2, 20]]], [bubble('angry'), [[42, 58]]], [bubble('dots'), [[60, 70]]]] })
    s += actor({ track: [[0, 96, 72, 'r'], [70, 96, 72, 'r'], [80, 52, 44, 'r'], [100, 52, 44, 'r']], dur: D, front: '', shows: [[BILL, [[70, 80]]]] })
    s += actor({ track: [[0, 52, 44, 'r'], [80, 52, 44, 'r'], [90, 96, 72, 'r'], [100, 96, 72, 'r']], dur: D, front: '', shows: [[BAG, [[80, 99]]]] })
  }

  // B. a kid begs mum for candy, bawls, and gets it (14s)
  {
    const D = 14
    s += blink(at(34, 104, bubble('money')), [[64, 72]], D)
    const mum = who('hat', C.e, C.w, C.a, true)
    s += walker(mum, { track: [[0, 86, 126, 'r'], [16, 86, 126, 'r'], [20, 98, 126, 'l'], [26, 86, 126, 'l'], [100, 86, 126, 'l']], dur: D,
      shows: [[bubble('dots'), [[26, 42]]], [bubble('angry'), [[44, 54]]]] })
    const kid = who('kid', C.r)
    s += walker(kid, {
      track: [[0, 76, 128, 'l'], [10, 76, 128, 'r'], [12, 78, 128, 'l'], [14, 76, 128, 'r'], [16, 78, 128, 'l'], [18, 76, 128, 'l'],
        [30, 76, 129, 'l'], [32, 76, 127, 'l'], [34, 76, 129, 'l'], [36, 76, 127, 'l'], [38, 76, 129, 'l'], [56, 76, 128, 'l'],
        [66, 52, 118, 'l'], [74, 52, 118, 'r'], [86, 76, 128, 'r'], [88, 76, 125, 'r'], [90, 76, 128, 'r'], [92, 76, 125, 'r'], [94, 76, 128, 'l'], [100, 76, 128, 'l']],
      dur: D, shows: [[bubble('candy', 9), [[0, 22]]], [bubble('cry', 9), [[24, 56]]], [TEAR, [[24, 56]]], [at(4, -5, CANDY), [[74, 100]]], [bubble('heart', 9), [[86, 100]]]],
    })
    s += actor({ track: [[0, 82, 116, 'r'], [58, 82, 116, 'r'], [66, 40, 100, 'r'], [100, 40, 100, 'r']], dur: D, front: '', shows: [[BILL, [[58, 66]]]] })
  }

  // C. a cat pinches a fish, the fishmonger gives chase (16s)
  {
    const D = 16
    s += blink(at(60, 190, FISH), [[0, 38], [96, 100]], D)
    s += actor({
      track: [[0, 104, 174, 'l'], [36, 64, 190, 'l'], [40, 64, 190, 'r'], [60, 130, 176, 'r'], [68, 166, 160, 'r'], [90, 166, 160, 'l'], [100, 104, 174, 'l']],
      dur: D, front: CAT, shows: [[at(5, -4, FISH), [[38, 90]]], [bubble('fish', 6), [[20, 36]]]] })
    const fishmonger = who('hair', C.w, C.u)
    s += blink(walker(fishmonger, {
      track: [[0, 44, 200, 'r'], [40, 44, 200, 'r'], [44, 54, 198, 'r'], [58, 116, 186, 'r'], [64, 124, 184, 'l'], [86, 44, 200, 'l'], [88, 44, 200, 'r'], [100, 44, 200, 'r']],
      dur: D, shows: [[bubble('bang'), [[40, 58]]], [bubble('angry'), [[60, 82]]]] }), [[40, 88]], D)
  }

  s = s.slice(0, mABC) + `<g transform="translate(${LEFT_SHIFT},0)">` + s.slice(mABC) + '</g>'
  // D. a sleeping dog wakes, bites a passer-by and chases him off (18s)
  {
    const D = 18
    if (MODE === 'normal') {
      s += blink(at(176, 262, DOG_SLEEP), [[0, 38], [88, 100]], D) + blink(at(176, 262, bubble('zzz', 4)), [[4, 30]], D)
      s += actor({
        track: [[0, 176, 262, 'l'], [38, 176, 262, 'l'], [40, 172, 260, 'l'], [44, 170, 260, 'r'], [56, 205, 252, 'r'], [66, 242, 258, 'r'], [72, 248, 258, 'l'], [86, 176, 262, 'l'], [100, 176, 262, 'l']],
        dur: D, front: blink(DOG(), [[38, 88]], D), shows: [[bubble('angry', 6), [[40, 56]]], [bubble('bone', 6), [[74, 86]]]] })
    } else {
      // the dog trots off to doze by the coop
      s += actor({ track: MODE === 'out' ? [[0, 176, 262, 'l'], [100, 104, 280, 'l']] : [[0, 104, 280, 'r'], [100, 176, 262, 'l']], dur: OUT_DUR, once: true, front: DOG() })
    }
    s += central(o => blink(walker(who('hair', C.u, C.n), o), MODE === 'normal' ? [[0, 76]] : [[0, 100]], o.dur), {
      track: [[0, 96, 258, 'r'], [36, 160, 258, 'r'], [42, 162, 258, 'r'], [43, 162, 252, 'r'], [45, 162, 258, 'r'], [52, 196, 248, 'r'], [60, 236, 254, 'r'], [70, 290, 258, 'r'], [76, 330, 258, 'r'], [100, 330, 258, 'r']],
      dur: D, shows: [[bubble('ouch'), [[42, 58]]], [bubble('bang'), [[58, 72]]]] })
  }

  const mE = s.length // the left-hand stalls sit clear of the app's sidebar
  // E. a chicken breaks out of the coop and the vendor runs after it (15s)
  {
    const D = 15
    const loop = [[0, 30, 270], [10, 30, 270], [18, 60, 252], [28, 96, 270], [38, 120, 288], [50, 80, 294], [60, 56, 284], [70, 42, 276], [80, 30, 270], [100, 30, 270]]
    const face = (pts, lag) => pts.map(([p, x, y], j) => {
      const n = pts[Math.min(j + 1, pts.length - 1)]
      return [Math.min(100, p + lag), x, y, n[1] < x ? 'l' : 'r']
    })
    s += actor({ track: face(loop, 0), dur: D, front: blink(CHICK, [[10, 80]], D) })
    const chase = face(loop, 7).filter(t => t[0] <= 100)
    chase.splice(0, 2, [0, 50, 252, 'r'], [17, 50, 252, 'r'])
    s += walker(who('hat', C.r, C.n), { track: chase, dur: D, shows: [[bubble('bang'), [[18, 40]]]] })
  }

  s = s.slice(0, mE) + `<g transform="translate(${LEFT_SHIFT},0)">` + s.slice(mE) + '</g>'
  // F. phở: the cook stirs, steam rises, diners slurp
  {
    const id = uid++
    css += `.s${id}{animation:s${id} 2.4s steps(4,end) infinite}@keyframes s${id}{to{transform:rotate(360deg)}}`
    s += `<g transform="translate(422,62)"><g class="s${id}">${rect(0, -1, 6, 1, '#5a3a22')}</g></g>`
    ;[0, 1, 2].forEach(j => {
      const sid = uid++
      css += `.p${sid}{animation:p${sid} 3s linear ${-j}s infinite}@keyframes p${sid}{0%{transform:translate(0,0);opacity:0}20%{opacity:.8}100%{transform:translate(${j - 1}px,-12px);opacity:0}}`
      s += `<g transform="translate(${419 + j * 3},58)"><g class="p${sid}" opacity=".5">${rect(0, 0, 2, 2, '#ffffff')}</g></g>`
    })
    const diner = who("hair", C.D); s += at(402, 104, bob(diner.wrap(diner.b), 1, 0.9)) // a diner seen from behind
    s += at(402, 104, STOOL(C.c))
    s += blink(at(396, 82, bubble('heart')), [[20, 40]], 9) + blink(at(410, 82, bubble('note')), [[55, 75]], 9)
  }

  // G. weighing vegetables: the needle swings, then the deal (10s)
  {
    const D = 10
    s += blink(at(466, 156, bubble('money')), [[40, 60]], D)
    const buyer = who('hair', C.y, C.d)
    s += still(buyer, 390, 172) + blink(at(390, 172, bubble('ask')), [[10, 36]], D) + blink(at(390, 172, bubble('dots')), [[62, 80]], D)
    const id = uid++
    css += `.n${id}{transform:rotate(5deg);animation:n${id} ${D}s ease-in-out infinite}@keyframes n${id}{0%,100%{transform:rotate(-60deg)}20%{transform:rotate(40deg)}30%{transform:rotate(-10deg)}38%{transform:rotate(15deg)}46%,80%{transform:rotate(5deg)}}`
    s += `<g transform="translate(445,186)"><g class="n${id}">${rect(0, -3, 1, 3, '#c8322c')}</g></g>`
  }

  // H. iced coffee and gossip
  s += seated(who('hat', C.u), 404, 250) + seated(who('hair', C.R, C.d, C.A), 446, 250, true, C.r)
  s += blink(at(446, 250, bubble('dots')), [[0, 30], [60, 80]], 11) + blink(at(404, 250, bubble('heart')), [[35, 50]], 11)

  // I. grandma naps in the hammock
  {
    const id = uid++
    css += `.h${id}{animation:h${id} 5s ease-in-out infinite alternate}@keyframes h${id}{from{transform:translateY(-1px)}to{transform:translateY(2px)}}`
    const nan = pp(grid(['AAA...........', 'AskstttttttlkK', '.ssMtttttttlk.'], { ...CC, t: lift(C.p), l: lift(C.d), K: C.s }, -7, -3))
    s += `<g transform="translate(436,268)"><g class="h${id}">${nan}${blink(bubble('zzz', 4), [[0, 60]], 6)}</g></g>`
  }

  // J. traffic: a scooter piled with crates honks, a bicycle, a cyclo
  {
    const rider = who('hat', C.c)
    const SCOOT = grid(['TTTT', 'TbTb', 'TTTT', 'TbTb', 'TTTT', 'TbTb'], {}, -9, -14) +
      `<g transform="translate(0,-7)">${rider.wrap(rider.top)}</g>` +
      grid(['..........k.....', '..........kk....', 'TTTT.cccccccc...', 'TTTTcccccccccccy', 'TTTT.ccccccccc..', '.kk.........kk..', 'kggk.......kggk.', '.kk.........kk..'], {}, -8, -8)
    s += actor({ track: [[0, -30, 22, 'r'], [100, 520, 22, 'r']], dur: 22, delay: -6, front: SCOOT, shows: [[bubble('honk', 19), [[30, 44], [70, 80]]]] })
    const cyc = who('hair', C.w)
    const BIKE = `<g transform="translate(0,-5)">${cyc.wrap(cyc.top)}</g>` + grid(['..kk......k...', '....cccccc....', '.kkk.c..c.kkk.', 'k...kkcc.k...k', 'k...k....k...k', '.kkk......kkk.'], {}, -7, -6)
    s += actor({ track: [[0, 520, 30, 'l'], [100, -30, 30, 'l']], dur: 40, delay: -15, front: BIKE })
    const driver = who('hat', C.h), fare = who('hair', C.u)
    const CYCLO = `<g transform="translate(-4,-6)">${driver.wrap(driver.top)}</g>` + `<g transform="translate(6,-9)">${fare.wrap(fare.top)}</g>` +
      grid(['ddddd.......', 'ddddd.......', 'ddddd...ccc.', '.kk.cccc..c.', 'kggk......kk', '.kk.......kk'], {}, -6, -6)
    s += actor({ track: [[0, -30, 30, 'r'], [100, 520, 30, 'r']], dur: 55, delay: -40, front: CYCLO })
  }

  // K. a woman with a shoulder pole loops the aisle; pigeons take off as she passes (24s)
  {
    const D = 24
    const pole = rect(-12, -9, 24, 1, C.o) + rect(-12, -9, 1, 4, C.o) + rect(11, -9, 1, 4, C.o) + at(-11, 0, BASKET(C.m, C.G)) + at(12, 0, BASKET(C.D, C.y))
    s += central(o => walker(who('hat', C.p), o), { track: [[0, 200, 330, 'u'], [40, 200, 150, 'u'], [44, 210, 120, 'r'], [60, 280, 62, 'r'], [62, 290, 58, 'r'], [80, 330, 120, 'r'], [100, 330, 330, 'r']], dur: D, carry: pole })
    ;[[188, 200], [194, 204], [184, 207], [198, 198], [190, 210]].forEach(([x, y], j) => {
      const id = uid++
      const dx = (j - 2) * 14, dy = -30 - j * 4
      const away = `transform:translate(${dx}px,${dy}px);opacity:0`, home = 'transform:translate(0,0);opacity:1'
      if (MODE === 'normal') css += `.g${id}{animation:g${id} ${D}s ease-out infinite}@keyframes g${id}{0%,22%{${home}}30%,70%{${away}}78%,100%{${home}}}`
      else if (MODE === 'out') css += `.g${id}{animation:g${id} 1.2s ease-out ${j * 0.1}s 1 forwards}@keyframes g${id}{from{${home}}to{${away}}}`
      else css += `.g${id}{${away};animation:g${id} 1.5s ease-in ${1 + j * 0.1}s 1 forwards}@keyframes g${id}{from{${away}}to{${home}}}`
      s += `<g transform="translate(${x},${y})"><g class="g${id}">${bob(at(0, 0, PIGEON, j % 2 === 1), 1, 0.8, -j * 0.2)}</g></g>`
    })
  }

  // L. the lottery-ticket seller does the rounds
  s += central(o => walker(who('hair', C.y, C.n, C.A), o), {
    track: [[0, 300, 300, 'u'], [20, 300, 230, 'u'], [21, 300, 230, 'r'], [26, 300, 230, 'r'], [40, 360, 200, 'r'], [46, 360, 200, 'l'], [62, 300, 110, 'l'], [68, 300, 110, 'l'], [84, 150, 140, 'l'], [90, 150, 140, 'r'], [100, 300, 300, 'r']],
    dur: 36, carry: grid(['zyz', 'yzy'], {}, 4, -8),
    shows: [[bubble('money'), [[21, 26], [40, 46], [62, 68], [84, 90]]]] })

  // N. a young man buys flowers for someone (10s)
  {
    const D = 10
    s += blink(at(428, 118, bubble('money')), [[20, 38]], D)
    s += still(who('hair', C.w, C.d), 384, 134) + blink(at(384, 134, bubble('ask')), [[2, 18]], D) + blink(at(384, 134, bubble('heart')), [[62, 96]], D)
    s += actor({ track: [[0, 425, 128, 'r'], [40, 425, 128, 'r'], [55, 390, 126, 'r'], [100, 390, 126, 'r']], dur: D, front: '',
      shows: [[grid(['1.1', '111', '.L.', '.L.'], { 1: C.D }, -1, -6), [[40, 100]]]] })
  }

  const mO = s.length // the left-hand stalls sit clear of the app's sidebar
  // O. a woman tries on conical hats by the clothes rail (12s)
  {
    const D = 12
    const plain = who('hair', C.i, C.d), hatted = who('hat', C.i, C.d)
    s += blink(still(plain, 88, 252), [[0, 25], [50, 70]], D) + blink(still(hatted, 88, 252), [[25, 50], [70, 100]], D)
    s += blink(at(88, 252, bubble('ask')), [[28, 46]], D) + blink(at(88, 252, bubble('heart')), [[74, 96]], D) + blink(at(114, 238, bubble('money')), [[78, 94]], D)
  }

  s = s.slice(0, mO) + `<g transform="translate(${LEFT_SHIFT},0)">` + s.slice(mO) + '</g>'
  // P. a kid with a balloon runs loops through the middle (20s)
  {
    const balloon = rect(3, -16, 1, 8, C.g) + at(3, -19, disc(3, C.r, C.r, 1, 1.2)) + rect(2, -21, 1, 1, '#ffffff')
    s += central(o => walker(who('kid', C.u, C.d), o), {
      track: [[0, 150, 200, 'r'], [25, 300, 180, 'r'], [40, 330, 240, 'r'], [50, 330, 240, 'l'], [75, 180, 260, 'l'], [90, 140, 230, 'u'], [100, 150, 200, 'u']],
      dur: 20, carry: balloon })
  }

  // ---------- the middle of the market: only people, so they can step aside for the chat ----------
  // `hang` keeps someone in place in 'normal' (drawn by `still`), and walks them aside otherwise.
  const hang = (p, x, y, f, normalSvg) => central(o => (MODE === 'normal' ? normalSvg : walker(p, o)), { track: [[0, x, y, f], [100, x, y, f]], dur: 10 })

  // Q. two old men at Chinese chess, a neighbour kibitzing (16s)
  {
    const D = 16
    s += rect(224, 146, 14, 9, '#c9a05a') + rect(225, 147, 12, 7, '#e8c878')
    for (let i = 0; i < 4; i++) s += rect(226 + i * 3, 147, 1, 7, '#a07a3a')
    s += grid(['r.k.r', '.k.r.', 'k.r.k'], {}, 228, 148)
    const a = who('hair', C.w, C.d, C.A), b = who('hat', C.u, C.d), c = who('bun', C.q, C.d)
    s += hang(a, 216, 154, 'r', seated(a, 216, 154, false, C.r) + blink(at(216, 152, bubble('dots')), [[10, 30]], D) + blink(at(216, 152, bubble('angry')), [[62, 76]], D))
    s += hang(b, 246, 154, 'l', seated(b, 246, 154, true, C.c) + blink(at(246, 152, bubble('note')), [[40, 56]], D) + blink(at(246, 152, bubble('heart')), [[80, 96]], D))
    s += hang(c, 232, 142, 'r', still(c, 232, 142) + blink(at(232, 142, bubble('ask')), [[34, 48]], D))
  }

  // R. kids skipping rope (two turn it, one jumps)
  {
    const id = uid++
    css += `.j${id}{animation:j${id} .8s step-end infinite}@keyframes j${id}{50%{transform:translateY(-4px)}}`
    const k1 = who('kid', C.D), k2 = who('kid', C.e), k3 = who('kid', C.y)
    const rope = blink(`<path d="M276 226 Q290 236 304 226" stroke="${C.k}" stroke-width="1" fill="none"/>`, [[0, 50]], 0.8) +
      blink(`<path d="M276 226 Q290 210 304 226" stroke="${C.k}" stroke-width="1" fill="none"/>`, [[50, 100]], 0.8)
    s += hang(k1, 274, 230, 'r', still(k1, 274, 230)) + hang(k2, 306, 230, 'l', still(k2, 306, 230, true))
    s += hang(k3, 290, 232, 'r', `<g class="j${id}">${still(k3, 290, 232)}</g>`)
    if (MODE === 'normal') s += rope + blink(at(290, 232, bubble('note', 9)), [[0, 40]], 7)
  }

  // S. three women trading gossip (12s)
  {
    const D = 12
    const w1 = who('hat', C.p, C.d, C.a, true), w2 = who('bun', C.r, C.d), w3 = who('hair', C.v, C.n)
    s += hang(w1, 176, 96, 'r', still(w1, 176, 96) + blink(at(176, 96, bubble('dots')), [[0, 22], [66, 80]], D))
    s += hang(w2, 194, 96, 'l', still(w2, 194, 96, true) + blink(at(194, 96, bubble('bang')), [[24, 40]], D))
    s += hang(w3, 185, 106, 'u', at(185, 106, w3.wrap(w3.b + w3.stand)) + blink(at(185, 106, bubble('ask')), [[44, 62]], D))
  }

  // T. a shoeshine boy and his customer
  {
    const man = who('hair', C.k, C.d), boy = who('kid', C.q)
    s += hang(man, 312, 132, 'l', seated(man, 312, 132, true, C.y) + blink(at(312, 130, bubble('zzz')), [[10, 50]], 9))
    s += hang(boy, 300, 136, 'r', at(300, 136, boy.wrap(boy.top)) + bob(rect(304, 131, 2, 1, C.k), 1, 0.4))
  }

  // U. a bánh mì cart pushed slowly through, stopping for a buyer (30s)
  {
    const cart = rect(6, -12, 18, 3, '#2a5fa0') + rect(6, -9, 18, 8, '#f2efe6') + rect(8, -8, 14, 4, '#cfe6ef') +
      grid(['qq.qq.qq'], {}, 10, -6) + grid(['.kk.', 'kggk', '.kk.'], {}, 7, -1) + grid(['.kk.', 'kggk', '.kk.'], {}, 19, -1) + rect(2, -8, 4, 1, C.g)
    s += central(o => walker(who('hat', C.w, C.n), o), {
      track: [[0, -30, 196, 'r'], [40, 210, 196, 'r'], [55, 210, 196, 'r'], [100, 520, 196, 'r']], dur: 30, delay: -12, carry: cart,
      shows: [[bubble('honk'), [[40, 46]]], [bubble('money'), [[47, 55]]]] })
  }

  // V. a man balancing a tower of plastic stools on his head
  {
    const stack = Array.from({ length: 5 }, (_, i) => rect(-3, -14 - i * 2, 6, 2, i % 2 ? C.r : '#e05a3a')).join('')
    s += central(o => walker(who('hair', C.y, C.d), o), { track: [[0, 260, 320, 'u'], [100, 270, 30, 'u']], dur: 34, delay: -9, carry: stack })
  }

  // W. more shoppers crossing the middle
  s += stroll(who('bun', C.u, C.d), [130, 320], [340, 40], 8, -4)
  s += stroll(who('hair', C.D, C.n), [350, 300], [120, 60], 9, -14)
  s += stroll(who('hat', C.G, C.d), [-10, 270], [490, 120], 9, -25)

  // M. shoppers passing through
  s += stroll(who('hair', C.G, C.n), [140, 320], [150, -10], 9, -8)
  s += stroll(who('hat', C.D, C.w, C.a, true), [360, 40], [350, 320], 7, -20)
  s += stroll(who('bun', C.q, C.d), [-10, 140], [490, 160], 10, -30)
  s += stroll(who('hair', C.c, C.n), [490, 222], [-10, 214], 8, -12)
  s += stroll(who('kid', C.y), [496, 224], [-4, 216], 8, -12)
  s += stroll(who('hat', C.c, C.n), [250, 320], [260, 40], 8, -5)
  s += stroll(who('bun', C.e, C.w, C.a, true), [490, 110], [-10, 100], 9, -22)
  // a stray dog on its rounds, sniffing
  s += central(o => actor({ ...o, front: DOG('#c9a466') }), { track: [[0, 330, 300, 'r'], [30, 330, 160, 'r'], [36, 330, 160, 'l'], [40, 330, 160, 'r'], [50, 330, 160, 'l'], [80, 260, 80, 'r'], [100, 330, 300, 'r']], dur: 30, delay: -10 })

  return s
}

// At night the words are near-white: dim each light color a character wears, fills and worn colors alike.
function nightRules() {
  const fills = new Set(DRAWN.join('').match(/#[0-9a-f]{6}/g))
  let r = ''
  for (const c of fills) if (dim(c) !== c) r += `.p [fill="${c}"]{fill:${dim(c)}}`
  for (const w of WORN) {
    const [slot, c] = w.split(':')
    if (dim(c) !== c) r += `[style*="--${w}"]{--${slot}:${dim(c)}!important}`
  }
  return `@media (prefers-color-scheme: dark){${r}}`
}

// ---------- the cast you can pick up: a small layer of its own over the scene ----------
// Each is drawn standing (calm), held up (held: white eyes, mouth wide open, arms up, shaking) and just
// put down (happy: hops under a heart; dizzy: spiral eyes, sways under circling stars). Feet on 0,0.
const FACE = {
  held: ['..azzszz..', '..azkszk..', '..askkss..', '...skMs...'],
  happy: ['..aasssa..', '..akkskk..', '..askssk..', '...sskks..'],
  dizzy: ['..akzskz..', '..azkszk..', '..asssss..', '...ksks...'],
}
const ARMS_UP = ['s.tttttt.s', 's.tttttt.s', '..tttttt..']
const CAST_WHO = { anh: ['hair', C.c, C.d, C.a], chi: ['bun', C.i, C.d, C.a, true], ong: ['hair', C.w, C.n, C.A] }
function castPoses([kind, t, l, a, dress]) {
  const map = { ...CC, t: lift(t), l: lift(l), a: lift(a) }
  const body = dress ? DRESS : TORSO
  const draw = (pose, torso, feet) => grid([...HEAD[kind].slice(0, 2), ...(FACE[pose] ?? HEAD[kind].slice(2)), ...torso, ...feet], map, -5, -12)
  const star = (x, cls) => `<g class="${cls}">${grid(['.y.', 'yyy', '.y.'], CC, x, -17)}</g>`
  return {
    calm: draw('calm', body, LEGS[1]),
    held: rect(-4, 0, 8, 1, '#000000', ' opacity=".25"') +
      `<g transform="translate(0,-6)"><g class="sh">${draw('held', [...ARMS_UP, body[3]], LEGS[0])}${grid(['.W', 'WW'], CC, 5, -16)}</g></g>`,
    happy: `<g class="hp">${draw('happy', body, LEGS[1])}${grid(['D.D', 'DDD', '.D.'], CC, -1, -17)}</g>`,
    dizzy: `<g class="sw">${draw('dizzy', body, LEGS[1])}</g>${star(-6, 'st')}${star(3, 'st s2')}`,
  }
}
const CAST = Object.fromEntries(Object.entries(CAST_WHO).map(([id, w]) => [id, castPoses(w)]))
const CAST_CSS = 'svg{shape-rendering:crispEdges}' +
  '.sh{animation:sh .4s step-end infinite}@keyframes sh{50%{transform:translateX(1px)}}' +
  '.hp{animation:hp .6s step-end infinite}@keyframes hp{50%{transform:translateY(-3px)}}' +
  '.sw{animation:sw 1s step-end infinite}@keyframes sw{50%{transform:translateX(-1px)}}' +
  '.st{animation:st 1.2s step-end infinite}.s2{animation-delay:-.6s}' +
  '@keyframes st{25%{transform:translate(4px,1px)}50%{transform:translate(8px,0)}75%{transform:translate(4px,-1px)}}' +
  '@media (prefers-reduced-motion: reduce){*{animation:none}}'

// ---------- the prompt box's frame: the top of a rounded border with a calico cat's ears on it ----------
const EAR = ['...oo...', '..oqqo..', '..oqio..', '.oqiiwo.', '.oqiiwo.', 'oqqiiwwo', 'oqqwwwwo']
const EAR_MAP = { o: '#5a3a22', q: C.q, w: '#f6f1e6', i: C.i, K: '#2a1c14' }
const EARS_H = 32
const EARS = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="${EARS_H}">` +
  '<style>.e{shape-rendering:crispEdges}.fr{stroke:#8a5a32}@media (prefers-color-scheme: dark){.fr{stroke:#c9a466}}</style>' +
  '<rect class="fr" x="1%" y="29" width="98%" height="40" rx="12" fill="none" stroke-width="2"/>' +
  `<svg x="7%" y="1" overflow="visible"><g class="e" transform="scale(4)">${grid(EAR, EAR_MAP)}</g></svg>` +
  `<svg x="93%" y="1" overflow="visible"><g class="e" transform="translate(-32) scale(4)">` +
  `${grid(EAR.map(r => [...r].reverse().join('').replaceAll('q', 'K')), EAR_MAP)}</g></svg></svg>`

// ---------- assemble: one scene per mode ----------
function build(mode) {
  MODE = mode
  css = ''
  uid = 0
  sideSlot = 0
  const body = ground() + stalls() + stories() + canopies() + lights()
  const style = [
    'svg{shape-rendering:crispEdges}',
    '.bg{fill:#e6d7b6}.road{fill:#8c8578}.speck{fill:#cdbd99}',
    '.fb{opacity:0}.fa{animation:fa .5s step-end infinite}.fb{animation:fb .5s step-end infinite}',
    '@keyframes fa{0%{opacity:1}50%{opacity:0}}@keyframes fb{0%{opacity:0}50%{opacity:1}}',
    '@media (prefers-color-scheme: dark){.bg{fill:#2a2433}.road{fill:#1f1b26}.speck{fill:#352e40}.glow{opacity:.5}}',
    '@media (prefers-reduced-motion: reduce){*{animation:none}}',
    nightRules(),
    css,
  ].join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">` +
    `<style>${style}</style><defs>${PEOPLE_DEFS}${THING_DEFS}${BUBBLE_DEFS}</defs><rect class="bg" width="100%" height="100%"/>` +
    `<svg width="100%" height="100%" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice">${body}</svg></svg>`
}

const SCENES = { normal: build('normal'), out: build('out'), back: build('back') }
const here = fileURLToPath(new URL('.', import.meta.url))
writeFileSync(here + '../hooks/scene.ts',
  `// Generated by tools/build-scene.mjs: edit that file and rerun it.\n` +
  `// normal: the market's day. out: people clear the middle for the chat. back: they return (${OUT_DUR}s).\n` +
  `export const SCENE_MS = ${OUT_DUR * 1000}\n` +
  Object.entries(SCENES).map(([k, v]) => `export const SCENE_${k.toUpperCase()} = ${JSON.stringify(v)}\n`).join('') +
  `// The cast you can pick up, by pose (feet on 0,0, one unit a pixel), and the CSS their poses move by.\n` +
  `export const CAST = ${JSON.stringify(CAST)}\n` +
  `export const CAST_CSS = ${JSON.stringify(CAST_CSS)}\n` +
  `// The prompt box's frame: a rounded top edge with calico cat ears, ${EARS_H}px tall.\n` +
  `export const EARS_H = ${EARS_H}\n` +
  `export const EARS = ${JSON.stringify(EARS)}\n`)
for (const [k, v] of Object.entries(SCENES)) {
  writeFileSync(here + `preview-${k}.svg`, v)
  console.log(k, v.length)
}
// every character color stands TEXT_GAP:1 from the words in the mode it shows
const worst = (text, f) => Math.min(...[...new Set(DRAWN.join('').match(/#[0-9a-f]{6}/g)), ...[...WORN].map(w => w.split(':')[1])].map(c => ratio(f(c), text)))
console.log(`character contrast with the text: day ${worst(DAY_TEXT, c => c).toFixed(2)}, night ${worst(NIGHT_TEXT, dim).toFixed(2)}`)
