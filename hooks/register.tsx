import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, Timer } from 'claude-code'

import type { MarketMode } from '../types'
import { makeColors } from './make-colors.js'
import { DEF } from './palette.js'
import { SCENE_BACK, SCENE_MS, SCENE_NORMAL, SCENE_OUT } from './scene.js'

// Warm market daylight, and a lantern-lit night market in dark mode.
const { theme, problems } = makeColors(DEF)

const ink = '#2a1c14'
const pixelBox = { radius: 0, borderWidth: 2, borderColor: ink, shadow: { x: 3, y: 3, blur: 0, color: '#2a1c1455' } } as const

const BASE: ThemeSetArgs = {
  colors: theme,
  // Keep the scene sharp and visible everywhere, sidebar included: clear glass, no blur.
  backdrop: { scene: 'cho-saigon', glass: { blur: 0, opacity: 0 } },
}

const LOOK: ThemeSetArgs = {
  ...BASE,
  style: {
    Heading: { fontFamily: ['mono'], fontWeight: 'bold' },
    UserMessage: { ...pixelBox, backgroundColor: '#f7d98b', color: ink, paddingX: 14, paddingY: 10 },
    // Claude's words sit straight on the market: the crowd steps aside while they appear.
    ToolUse: { fontFamily: ['mono'], radius: 0, paddingX: 8 },
  },
}

const SCENES: Record<MarketMode, string> = { normal: SCENE_NORMAL, out: SCENE_OUT, back: SCENE_BACK }
const ALT: Record<MarketMode, string> = {
  normal: 'A pixel-art Saigon market seen from above: stalls, shoppers haggling, a dog chasing a man, a kid begging for candy',
  out: 'The market crowd steps aside to the edges to leave the middle clear',
  back: 'The market crowd walks back into the middle',
}

// How long the middle stays clear after the last text appears.
const QUIET_MS = 10_000

const mode = atom({ plugin: 'cho-saigon', key: 'mode' } as const, 'normal')

// The module's own timer (a reload starts it over, which is harmless: the next text re-arms it).
let timer: Timer | undefined

function setMode($: EngineInterface, value: MarketMode) {
  return update($, mode, () => value)
}

// Text is appearing: clear the middle (once) and hold it clear.
async function clear($: EngineInterface) {
  timer?.cancel()
  timer = undefined
  if ((await read($, mode)) !== 'out') {
    await setMode($, 'out')
  }
}

// No new text: after a quiet spell everyone walks back, then the day goes on.
function settle($: EngineInterface) {
  timer?.cancel()
  timer = $.clock.after(QUIET_MS, () => {
    void setMode($, 'back')
    timer = $.clock.after(SCENE_MS + 300, () => void setMode($, 'normal'))
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await setMode($, 'normal')
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    try {
      await $.theme.set(LOOK)
    } catch (error) {
      // An older build may not take `style`: keep the colors and the scene.
      $.ui.log(String(error))
      await $.theme.set(BASE)
    }

    return next(e)
  })

  // Never in the way: if clearing fails, the prompt goes on untouched.
  on('prompt.submit', async ($, e, next) => {
    await clear($)
    settle($)

    return next(e)
  }).catch(($, e, next) => next(e))

  // Never in the way: if clearing fails, the tool call goes on untouched.
  on('tool.call', async ($, e, next) => {
    await clear($)
    settle($)

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    await clear($)
    settle($)

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)
    const shown = await read($, mode)

    return <Svg source={SCENES[shown]} alt={ALT[shown]} isInteractive />
  })
}
