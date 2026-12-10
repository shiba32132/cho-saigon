import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeMessageRule, ThemeSetArgs, Timer } from 'claude-code'

import type { MarketMode } from '../types'
import { CALM, click, layer } from './crowd.js'
import { makeColors } from './make-colors.js'
import { DEF } from './palette.js'
import { SCENE_BACK, SCENE_MS, SCENE_NORMAL, SCENE_OUT } from './scene.js'

// Warm market daylight, and a lantern-lit night market in dark mode.
const made = makeColors(DEF)
const { problems } = made
// The person's bubble: mango by day, a lantern-lit brown at night (makeColors doesn't take these four).
const theme = {
  ...made.theme,
  inputs: {
    light: { ...made.theme.inputs.light, 'bg-user-message': '#f7d98b', 'text-user-message': '#2a1c14' },
    dark: { ...made.theme.inputs.dark, 'bg-user-message': '#3d3226', 'text-user-message': '#f3ead8' },
  },
} as const

// The person's message as a calico cat: a rounded bubble with an orange-patched ear and a
// black-patched ear on top and a curled tail at the bottom right. Cut in nine (`slice`: top, right,
// bottom, left), the ears sit in the top corners and the tail in the bottom-right one, so they draw
// once whatever the message's size; the outline is in the words' color so it shows in both modes.
const BODY = 'M14 22H110A12 12 0 0 1 122 34V94A12 12 0 0 1 110 106H14A12 12 0 0 1 2 94V34A12 12 0 0 1 14 22Z'
const EARS = 'M6 24L10 2L28 22ZM118 24L114 2L96 22Z'
const TAIL = 'M120 100C131 100 137 94 137 84C137 78 132 76 128 78C131 82 131 92 120 92Z'
const CAT_BUBBLE: ThemeMessageRule = {
  backgroundColor: 'bg-user-message',
  color: 'text-user-message',
  paddingTop: 32,
  paddingBottom: 14,
  paddingLeft: 16,
  paddingRight: 34,
  shadow: { x: 3, y: 3, blur: 0, color: '#2a1c1455' },
  fill: {
    vector: {
      viewBox: [140, 110],
      slice: [36, 44, 34, 30],
      paths: [
        { d: EARS, color: '#f6f1e6' },
        { d: 'M6 24L10 2L15 13L12 24Z', color: '#e07a2a' }, // orange patch
        { d: 'M118 24L114 2L109 13L112 24Z', color: '#2a1c14' }, // black patch
        { d: 'M11 21L12 10L22 21ZM113 21L112 10L102 21Z', color: '#f4b6c8' }, // inner ears
        { d: TAIL, color: '#f6f1e6' },
        { d: 'M137 84C137 78 132 76 128 78C129.5 80 130.5 82 130.8 84Z', color: '#e07a2a' }, // tail tip
        { d: BODY, color: 'bg-user-message' },
        { d: BODY + EARS + TAIL, strokeWidth: 2, color: 'text-user-message' },
      ],
    },
  },
}

const BASE: ThemeSetArgs = {
  colors: theme,
  // Keep the scene sharp and visible everywhere, sidebar included: clear glass, no blur.
  backdrop: { scene: 'cho-saigon', glass: { blur: 0, opacity: 0 } },
}

const LOOK: ThemeSetArgs = {
  ...BASE,
  style: {
    Heading: { fontFamily: ['mono'], fontWeight: 'bold' },
    UserMessage: CAT_BUBBLE,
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

    // The scene fills the window out of the flow; what plugins beneath draw stays in the flow, from the
    // top-left, painted after it and so over it. (The engine refuses their node under a positioned Box.)
    return (
      <Box>
        <Box position="absolute" top={0} left={0} right={0} bottom={0}>
          <Svg source={SCENES[shown]} alt={ALT[shown]} isInteractive />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            {/* An image, not a frame: clicks reach ui.pointer anyway, and one frame (the scene) is enough. */}
            <Svg source={layer(await read($, crowd))} alt="A few shoppers a click can pick up and put down" />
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

  // Above the prompt box: a faint button that shoos the crowd from the middle for a while.
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.hasSurvey) {
      return next(e)
    }
    const { Button } = $.ui.resolve(e)

    return <Button key="shoo" label="shoo" plain dimColor onPress={async () => { await clear($); await settle($, SHOO_MS) }} />
  })
}
