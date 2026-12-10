import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, Timer } from 'claude-code'

import type { MarketMode } from '../types'
import { CALM, click, layer } from './crowd.js'
import { makeColors } from './make-colors.js'
import { DEF } from './palette.js'
import { EARS, EARS_H, SCENE_BACK, SCENE_MS, SCENE_NORMAL, SCENE_OUT } from './scene.js'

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

// How long the middle stays clear after the last text appears, and after the shoo button.
const QUIET_MS = 10_000
const SHOO_MS = 20_000
// How long someone reacts to being put down, and how long one picked up waits to be put down.
const REACT_MS = 3_000
const HOLD_MS = 15_000

const mode = atom({ plugin: 'cho-saigon', key: 'mode' } as const, 'normal')
const crowd = atom({ plugin: 'cho-saigon', key: 'crowd' } as const, CALM)

// The module's own timers (a reload starts them over, which is harmless: the next text re-arms it).
let timer: Timer | undefined
let poseTimer: Timer | undefined
// When the middle may fill again: the later of the last text's quiet spell and the last shoo.
let clearUntil = 0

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

// No new text: after a quiet spell (or what is left of a shoo) everyone walks back, then the day goes on.
async function settle($: EngineInterface, ms = QUIET_MS) {
  const now = await $.clock.now()
  clearUntil = Math.max(clearUntil, now + ms)
  timer?.cancel()
  timer = $.clock.after(clearUntil - now, () => {
    void setMode($, 'back')
    timer = $.clock.after(SCENE_MS + 300, () => void setMode($, 'normal'))
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    clearUntil = 0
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
    await settle($)

    return next(e)
  }).catch(($, e, next) => next(e))

  // Never in the way: if clearing fails, the tool call goes on untouched.
  on('tool.call', async ($, e, next) => {
    await clear($)
    await settle($)

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    await clear($)
    await settle($)

    return next(e)
  })

  // The market, and over it the small layer of the cast a click picks up: only that layer changes
  // as someone is picked up or put down, so the market's own animation runs on undisturbed.
  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const { Box, Svg } = $.ui.resolve(e)
    const shown = await read($, mode)
    // What plugins beneath draw (e.g. swarm-board's agent market) goes on top, whichever order they load in.
    const beneath = await next(e)

    return (
      <Box>
        <Box width="100%" height="100%">
          <Svg source={SCENES[shown]} alt={ALT[shown]} isInteractive />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Svg source={layer(await read($, crowd))} alt="A few shoppers a click can pick up and put down" isInteractive />
          </Box>
        </Box>
        {beneath}
      </Box>
    )
  })

  // A click on someone picks them up (scared); the next click puts them down there (happy or dizzy).
  on('ui.pointer', async ($, e, next) => {
    const before = await read($, crowd)
    const after = click(before, e.x, e.y)

    if (after !== before) {
      await update($, crowd, () => after)
      poseTimer?.cancel()
      poseTimer = after.held !== null
        ? $.clock.after(HOLD_MS, () => void update($, crowd, c => ({ ...c, held: null })))
        : $.clock.after(REACT_MS, () => void update($, crowd, c => ({ ...c, react: null })))
    }

    return next(e)
  })

  // Above the prompt box: a faint button that shoos the crowd from the middle for a while, and the
  // box's frame, a rounded top edge with a calico cat's ears.
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.hasSurvey) {
      return next(e)
    }
    const { Box, Button, Svg } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        <Button key="shoo" label="shoo" plain dimColor onPress={async () => { await clear($); await settle($, SHOO_MS) }} />
        <Svg source={EARS} alt="Calico cat ears on the prompt box" height={EARS_H} />
      </Box>
    )
  })
}
