import { expect, test } from 'claude-code/testing'

import expected from './__fixtures__/parity.expected.js'
import parityLog from './__fixtures__/parity.jsonl.js'
import { CALM, HOME, click } from './crowd.js'
import { busySlots, marketSvg } from './market.js'
import { backdrop } from './register.js'

const NOW = 1_800_000_000_000
// Coder 1 finished; Coder 2 and 3 work on the later slices; the Lead's turn is still running.
const LOG = [
  { ts: NOW - 60_000, ev: 'lead_start', sid: 's1', cwd: '/w/demo', type: 'lead', prompt: 'Add multiply', user: 'you' },
  { ts: NOW - 55_000, ev: 'dispatch', sid: 's1', type: 'coder', desc: 'Add multiply' },
  { ts: NOW - 54_000, ev: 'agent_start', sid: 's1', aid: 'a1', type: 'coder' },
  { ts: NOW - 30_000, ev: 'agent_stop', sid: 's1', aid: 'a1', type: 'coder', last: 'Status: completed' },
  { ts: NOW - 28_000, ev: 'agent_start', sid: 's1', aid: 'a2', type: 'swarm:coder-lite' },
  { ts: NOW - 26_000, ev: 'agent_start', sid: 's1', aid: 'a3', type: 'coder-lite' },
].map(e => JSON.stringify(e)).join('\n') + '\n'

const BACKDROP = {
  plugin: 'cho-saigon',
  component: 'Backdrop',
  surface: 'desktop',
  props: { scene: 'cho-saigon', plugin: 'cho-saigon', glass: false },
} as const

// Coder 2's stall: its seller's hat top, and the cloth over its goods.
const CODER2_SELLER = 'M116 13h1v1h-1z'
const CODER2_CLOTH = 'M99 18h36v3h-36z'

// The engine with the swarm's log at ~/.claude/swarm/events.jsonl (none: no log at all; unreadable: it is there
// but can't be read).
function engine(on: any, log: string | null, unreadable = false) {
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'r' } }))
  on('clock.now', () => ({ value: NOW }))
  on('clock.every', () => ({ value: undefined }))
  on('env.get', (_: unknown, e: any) => ({ value: e.name === 'HOME' ? '/home/me' : undefined }))
  on('fs.stat', (_: unknown, e: any) => {
    if (log === null || e.path !== '/home/me/.claude/swarm/events.jsonl') throw new Error('ENOENT')
    return { value: { size: log.length, mtimeMs: 1, kind: 'file', isLink: false } }
  })
  on('fs.read', () => {
    if (unreadable) throw new Error('EACCES')
    return { value: log }
  })
}

async function svgs(ui: { findAll: (q: { type: string }) => Promise<{ props: Record<string, unknown> }[]> }) {
  return (await ui.findAll({ type: 'Svg' })).map(svg => String(svg.props.source))
}

test('with the swarm log, the backdrop is one Svg with the agent market; a busy slot has no seller', async ($, on) => {
  engine(on, LOG)
  await $.session.start({ cwd: '/w/demo', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(BACKDROP)
  const [source, ...rest] = await svgs(ui)
  expect(rest).toEqual([])
  expect(source).toContain('>Coder 1</text>')
  expect(source).toContain('>UX</text>')
  expect(source).not.toContain(CODER2_SELLER)
  expect(source).toContain(CODER2_CLOTH)
  await ui.unmount()
})

test('without the swarm log, the backdrop is one Svg and no market', async ($, on) => {
  engine(on, null)
  await $.session.start({ cwd: '/w/demo', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(BACKDROP)
  const all = await svgs(ui)
  expect(all.length).toBe(1)
  expect(all[0]).not.toContain('Coder 1')
  await ui.unmount()
})

test('a log that cannot be read shows no market and keeps the scene', async ($, on) => {
  engine(on, LOG, true)
  await $.session.start({ cwd: '/w/demo', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(BACKDROP)
  const all = await svgs(ui)
  expect(all.length).toBe(1)
  expect(all[0]).not.toContain('Coder 1')
  await ui.unmount()
})

test('busy slots follow the log by swarm-board build() rules', () => {
  const events = LOG.trim().split('\n').map(l => JSON.parse(l))
  expect(busySlots(events, NOW)).toEqual(['Lead', 'Coder 2', 'Coder 3'])
  // Six hours on, whatever still runs is lost.
  expect(busySlots(events, NOW + 6 * 3600e3)).toEqual([])
  // The same fixture as swarm-board's build() parity test: the slots its running tasks hold.
  const parity = parityLog.split('\n').filter(Boolean).map(l => JSON.parse(l))
  const running = new Set(expected.tasks.filter(t => t.status === 'running').map(t => t.agent))
  expect(new Set(busySlots(parity, expected.now))).toEqual(running)
})

test('an idle stall has its seller and goods; a busy one has the goods under a cloth', () => {
  expect(marketSvg([])).toContain(CODER2_SELLER)
  expect(marketSvg([])).not.toContain(CODER2_CLOTH)
  expect(marketSvg(['Coder 2'])).not.toContain(CODER2_SELLER)
  expect(marketSvg(['Coder 2'])).toContain(CODER2_CLOTH)
})

test('the backdrop stays within the engine\'s 131,072 characters at its longest', () => {
  const crowds = [CALM, ...(Object.keys(HOME) as (keyof typeof HOME)[]).flatMap(id => {
    const held = click(CALM, ...HOME[id])
    return [held, click(held, 0.123, 0.456)]
  })]
  let longest = 0
  for (const shown of ['normal', 'out', 'back'] as const) {
    for (const people of crowds) {
      for (const busy of [[], ['Lead', 'Coder 1', 'Coder 2', 'Coder 3', 'Researcher', 'Reviewer 1', 'Reviewer 2', 'Tester', 'UX']]) {
        longest = Math.max(longest, backdrop(shown, people, busy).source.length)
      }
    }
  }
  expect(longest).toBeLessThanOrEqual(131_072)
})

test('the scene\'s CSS and the cast\'s share no class names', () => {
  const { source } = backdrop('normal', CALM, [])
  const [scene, cast] = [...source.matchAll(/<style>(.*?)<\/style>/g)].map(m => new Set(m[1]!.match(/\.-?[_a-zA-Z][\w-]*/g)))
  expect(cast?.size).toBeGreaterThan(0)
  expect([...cast!].filter(c => scene!.has(c))).toEqual([])
})
