// The swarm's agent market: one stall per agent slot, its seller away while that agent works. Who is busy
// comes from the swarm hooks' event log (~/.claude/swarm/events.jsonl, plus the other machines' events in
// remote-events.jsonl while that copy is fresh), replayed by the rules of claude-swarm's swarm-board build().
import type { EngineInterface } from 'claude-code'

type Ev = Record<string, any>

// The swarm's roster: each role's slots, how many tasks a slot takes at once, and its stall's color.
const ROSTER = [
  { type: 'lead', slots: ['Lead'], capacity: 3, color: '#f59e0b' },
  { type: 'coder', slots: ['Coder 1'], capacity: 1, color: '#6366f1' },
  { type: 'coder-lite', slots: ['Coder 2', 'Coder 3'], capacity: 1, color: '#4f46e5' },
  { type: 'researcher', slots: ['Researcher'], capacity: 1, color: '#a855f7' },
  { type: 'reviewer', slots: ['Reviewer 1', 'Reviewer 2'], capacity: 2, color: '#14b8a6' },
  { type: 'tester', slots: ['Tester'], capacity: 1, color: '#818cf8' },
  { type: 'ux', slots: ['UX'], capacity: 1, color: '#10b981' },
]
const STALE_MS = 6 * 3600e3 // a task running this long is lost
const RESERVE_MS = 60e3 // a dispatch older than this, with a newer one behind it, was denied
const REMOTE_FRESH_MS = 90e3 // an older copy of the other machines' events is ignored
const MAX_READ = 3 * 1024 * 1024 // the newest 3 MiB of a log

type Task = { agent: string; sid: string; start: number; running: boolean; proc?: Ev }

// The slots with a running task, in roster order, replaying the log as swarm-board's build() does
// (slot assignment, resumes, ends by stop, a new lead turn, session end, another machine's proc_gone, or age).
export function busySlots(events: readonly Ev[], now: number): string[] {
  const tasks: Task[] = []
  const byAid = new Map<string, Task>()
  const leadOpen = new Map<string, Task>()
  const queue = new Map<string, Ev[]>() // `${sid}|${type}` -> dispatches waiting for their agent_start
  const goneAt = new Map<string, number>() // `${host}:${pid}` -> ts of its last proc_gone
  const slotFor = (type: string) => {
    const r = ROSTER.find(x => x.type === type)
    const slots = r?.slots ?? [type]
    const cap = r?.capacity ?? 1
    const runningOn = (s: string) => tasks.filter(t => t.agent === s && t.running).length
    return slots.find(s => runningOn(s) < cap) ?? slots.reduce((a, b) => (runningOn(b) < runningOn(a) ? b : a))
  }
  for (const e of events) {
    const type = String(e.type ?? '').split(':').pop()!
    const k = `${e.sid}|${type}`
    if (e.ev === 'proc_gone' && Array.isArray(e.pids)) {
      for (const p of e.pids) goneAt.set(`${e.host}:${p}`, Math.max(goneAt.get(`${e.host}:${p}`) ?? 0, e.ts))
    } else if (e.ev === 'lead_start') {
      const prev = leadOpen.get(e.sid)
      if (prev) prev.running = false
      const t: Task = { agent: 'Lead', sid: e.sid, start: e.ts, running: true, proc: e.host ? e : undefined }
      leadOpen.set(e.sid, t)
      tasks.push(t)
    } else if (e.ev === 'lead_stop') {
      const t = leadOpen.get(e.sid)
      if (t) t.running = false
    } else if (e.ev === 'dispatch') {
      queue.set(k, [...(queue.get(k) ?? []), e])
    } else if (e.ev === 'denied') {
      queue.set(k, (queue.get(k) ?? []).filter(d => d.tuid !== e.tuid))
    } else if (e.ev === 'agent_start') {
      const prev = byAid.get(e.aid)
      if (prev) { prev.running = true; continue } // resumed via SendMessage: same task, same slot
      const q = queue.get(k)
      while (q && q.length > 1 && e.ts - q[0]!.ts > RESERVE_MS) q.shift()
      const d = q?.shift()
      const t: Task = { agent: slotFor(type), sid: e.sid, start: e.ts, running: true, proc: e.host ? { ...e, cpid: e.cpid || d?.cpid } : undefined }
      byAid.set(e.aid, t)
      tasks.push(t)
    } else if (e.ev === 'agent_stop') {
      const t = byAid.get(e.aid)
      if (t) t.running = false
    } else if (e.ev === 'session_end') {
      for (const t of tasks) if (t.sid === e.sid) t.running = false
    }
  }
  const busy = new Set<string>()
  for (const t of tasks) {
    const gone = t.proc?.cpid ? goneAt.get(`${t.proc.host}:${t.proc.cpid}`) ?? 0 : 0
    if (t.running && gone < t.start && now - t.start <= STALE_MS) busy.add(t.agent)
  }
  const names = ROSTER.flatMap(r => r.slots)
  return [...names.filter(n => busy.has(n)), ...[...busy].filter(n => !names.includes(n))]
}

// Merge another machine's events into this one's: deduped (two syncs may both append), in ts order.
export function mergeEvents(local: Ev[], remote: Ev[]): Ev[] {
  if (!remote.length) return local
  const keys = new Set<string>()
  const fresh = remote.filter(e => { const k = JSON.stringify(e); return !keys.has(k) && !!keys.add(k) })
  return [...local, ...fresh].sort((a, b) => a.ts - b.ts)
}

// The newest MAX_READ of a JSONL file as events, torn lines skipped.
async function readLog($: EngineInterface, path: string, size: number): Promise<Ev[]> {
  const offset = Math.max(0, size - MAX_READ)
  let text = await $.fs.read(path, { offset, length: size - offset })
  if (offset > 0) text = text.slice(text.indexOf('\n') + 1)
  const events: Ev[] = []
  for (const line of text.split('\n')) {
    try { if (line) events.push(JSON.parse(line)) } catch { /* torn line */ }
  }
  return events
}

let home = ''
let seen = ''

// The busy slots now; null with no log (no swarm, no market); undefined when the logs are unchanged since the
// last call (`fresh`: read them anyway, as at a session's start). Throws when a log can't be read.
export async function pollBusy($: EngineInterface, fresh = false): Promise<string[] | null | undefined> {
  if (fresh || !home) {
    home = (await $.env.get('SWARM_HOME')) ?? `${(await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? ''}/.claude/swarm`
  }
  const now = await $.clock.now()
  const stat = async (p: string) => { try { return await $.fs.stat(p) } catch { return null } }
  const st = await stat(`${home}/events.jsonl`)
  let rst = await stat(`${home}/remote-events.jsonl`)
  if (rst && now - rst.mtimeMs > REMOTE_FRESH_MS) rst = null
  const key = `${st?.size}:${st?.mtimeMs}|${rst?.size}:${rst?.mtimeMs}`
  if (key === seen && !fresh) return undefined
  seen = key
  if (!st && !rst) return null
  const local = st ? await readLog($, `${home}/events.jsonl`, st.size) : []
  const remote = rst ? await readLog($, `${home}/remote-events.jsonl`, rst.size) : []
  return busySlots(mergeEvents(local, remote), now)
}

// ---------- the stalls, drawn in the scene's pixel style and palette ----------
const INK = '#2a1c14'
const CELL_W = 46
const CELL_H = 35
const MARKET_W = 3 * CELL_W + 4
const MARKET_H = 3 * CELL_H + 4
const MARKET_SCALE = 1.5 // CSS pixels per unit
// A seller in a conical hat (h, brim H), face s, eyes k, shirt t (the slot's roster color); '.' is empty.
const SELLER = ['...hh...', '..hhhh..', '.hhhhhh.', 'HHHHHHHH', '..kssk..', '..ssss..', '.tttttt.', 'tttttttt']
const SELLER_COLORS: Record<string, string> = { h: '#ead48e', H: '#b8994d', s: '#e2a676', k: INK }
const GOODS = ['#f2a33a', '#5aa84a', '#c8322c', '#e8c23a']

// The market as a nested <svg> for the scene's top-left corner: one path per color, and for each busy slot
// a stall with no seller, its goods under a cloth.
export function marketSvg(busy: readonly string[]): string {
  const paths = new Map<string, string>()
  const px = (color: string, x: number, y: number, w: number, h: number) =>
    paths.set(color, (paths.get(color) ?? '') + `M${x} ${y}h${w}v${h}h${-w}z`)
  let labels = ''
  px(INK, 0, 0, MARKET_W, MARKET_H)
  px('#e6d7b6', 1, 1, MARKET_W - 2, MARKET_H - 2)
  ROSTER.flatMap(r => r.slots.map(name => ({ name, color: r.color }))).forEach(({ name, color }, i) => {
    const x = 2 + (i % 3) * CELL_W
    const y = 2 + Math.floor(i / 3) * CELL_H
    px(INK, x + 1, y + 1, 44, 8) // awning, striped in the slot's color
    for (let j = 0; j < 7; j++) px(j % 2 ? '#f2efe6' : color, x + 2 + j * 6, y + 2, 6, 6)
    px('#7a4a24', x + 3, y + 9, 1, 10)
    px('#7a4a24', x + 42, y + 9, 1, 10)
    if (busy.includes(name)) {
      px('#9aa3a8', x + 5, y + 16, 36, 3) // the goods under a cloth: the seller is away
      px('#c9d6dc', x + 6, y + 16, 34, 2)
    } else {
      SELLER.forEach((row, dy) => [...row].forEach((c, dx) => {
        if (c !== '.') px(c === 't' ? color : SELLER_COLORS[c]!, x + 19 + dx, y + 11 + dy, 1, 1)
      }))
      GOODS.forEach((g, j) => px(g, x + [6, 11, 30, 35][j]!, y + 17, 3, 2))
    }
    px(INK, x + 2, y + 19, 42, 7) // counter
    px('#b07a3c', x + 3, y + 20, 40, 5)
    px('#d8a24a', x + 3, y + 20, 40, 1)
    px(INK, x + 2, y + 27, 42, 7) // name plate
    px('#f2efe6', x + 3, y + 28, 40, 5)
    labels += `<text x="${x + 23}" y="${y + 32.2}">${name}</text>`
  })
  return `<svg x="0" y="0" viewBox="0 0 ${MARKET_W} ${MARKET_H}" ` +
    `width="${MARKET_W * MARKET_SCALE}" height="${MARKET_H * MARKET_SCALE}" shape-rendering="crispEdges">` +
    [...paths].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('') +
    `<g font-family="monospace" font-size="5" font-weight="bold" text-anchor="middle" fill="${INK}">${labels}</g></svg>`
}
