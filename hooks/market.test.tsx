import type { ThemeMessageRule, ThemeSetArgs } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { CALM, HOME, click, layer, pose } from './crowd.js'
import { checkColors, makeColors } from './make-colors.js'
import { DEF } from './palette.js'
import { CAST, SCENE_MS } from './scene.js'

const BAND = {
  plugin: 'cho-saigon',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 80, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const
const BACKDROP = {
  plugin: 'cho-saigon',
  component: 'Backdrop',
  props: { scene: 'cho-saigon', plugin: 'cho-saigon', glass: false },
} as const

// What the market shows, read off the scene's alt text.
async function market(ui: { findAll: (q: { type: string }) => Promise<{ props: Record<string, unknown> }[]> }) {
  const [scene] = await ui.findAll({ type: 'Svg' })
  const alt = String(scene?.props.alt)

  return alt.includes('steps aside') ? 'out' : alt.includes('walks back') ? 'back' : 'normal'
}

test('the shoo button clears the middle for 20 s, then the crowd comes back', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['desktop', 'mobile'] as const) {
    const band = await $.ui.mount({ ...BAND, surface })
    const backdrop = await $.ui.mount({ ...BACKDROP, surface })
    expect(await market(backdrop)).toBe('normal')

    await band.press({ key: 'shoo' })
    expect(await market(backdrop)).toBe('out')

    // Text in the meantime does not cut the 20 s short.
    await clock.advance(5_000)
    await $.prompt.submit({ text: 'hi' } as never)
    await clock.advance(14_900)
    expect(await market(backdrop)).toBe('out')

    await clock.advance(200)
    expect(await market(backdrop)).toBe('back')
    await clock.advance(SCENE_MS + 300)
    expect(await market(backdrop)).toBe('normal')
    await band.unmount()
    await backdrop.unmount()
  }
})

test('the band stays out of the terminal and out of a survey', async $ => {
  const terminal = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await terminal.find({ key: 'shoo' })).toBeUndefined()
  await terminal.unmount()

  const survey = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, hasSurvey: true } })
  expect(await survey.find({ key: 'shoo' })).toBeUndefined()
  await survey.unmount()
})

test('a click picks someone up, scared, and the next puts them down happy or dizzy', () => {
  const [x, y] = HOME.anh
  // A click on the bare ground picks no one up.
  expect(click(CALM, 0.6, 0.1)).toBe(CALM)

  const held = click(CALM, x, y - 0.03)
  expect(held.held).toBe('anh')
  expect(pose(held, 'anh')).toBe('held')
  expect(pose(held, 'ong')).toBe('calm')
  expect(layer(held)).toContain(CAST.anh.held)

  const dropped = click(held, 0.5, 0.5)
  expect(dropped.held).toBeNull()
  expect(dropped.at.anh).toEqual([0.5, 0.5])
  expect(pose(dropped, 'anh')).toBe('happy')
  expect(layer(dropped)).toContain('x="50%" y="50%"')

  const old = click(click(CALM, ...HOME.ong), 0.2, 0.9)
  expect(pose(old, 'ong')).toBe('dizzy')
  expect(layer(old)).toContain(CAST.ong.dizzy)
})

test('the scared face has white eyes and an open mouth; the backdrop draws whoever is held', async ($, on) => {
  expect(CAST.chi.held).toContain('#ffffff')
  expect(CAST.chi.calm).not.toContain('#ffffff')

  const held = click(CALM, ...HOME.chi)
  on('state.get', (_, e, next) => ((e as { key: string }).key === 'crowd' ? ({ value: { value: held, version: 1 } } as never) : next(e)))
  const backdrop = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  // The cast is drawn in the scene's one Svg.
  const svgs = await backdrop.findAll({ type: 'Svg' })
  expect(svgs.length).toBe(1)
  expect(String(svgs[0]?.props.source)).toContain(CAST.chi.held)
  await backdrop.unmount()
})

test('the person\'s message is a calico cat bubble, readable in both modes', async ($, on) => {
  const sets: ThemeSetArgs[] = []
  on('theme.set', (_, e) => (sets.push(e), { value: { isDrawn: true, requestId: 'r' } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const look = sets.at(-1)
  const rule = look?.style?.UserMessage as ThemeMessageRule
  const vector = rule.fill?.vector
  expect(vector?.slice).toEqual([36, 44, 34, 30])
  expect(vector?.paths.length).toBeGreaterThan(4)
  expect(rule.backgroundColor).toBe('bg-user-message')
  expect(rule.color).toBe('text-user-message')
  // The words stand at least 3:1 on the bubble in each mode, and the palette still paints.
  const inputs = look?.colors?.inputs as Record<'light' | 'dark', Record<string, string>>
  for (const mode of ['light', 'dark'] as const) {
    expect(contrast(inputs[mode]['bg-user-message'] ?? '', inputs[mode]['text-user-message'] ?? '')).toBeGreaterThan(3)
  }
  expect(checkColors(look?.colors).filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
})

const lum = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)

test('the theme colors paint on Desktop', () => {
  const { problems } = makeColors(DEF)
  expect(problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
})
