// The cast a click picks up and puts down, drawn as a small layer over the market. Backdrop clicks are
// all the engine reports (no moves, no hold), so a first click on someone picks them up and the next
// click anywhere on the backdrop puts them down there.
import type { CastId, Crowd, Mood } from '../types'
import { CAST, CAST_CSS } from './scene.js'

type Pose = 'calm' | 'held' | Mood

// Where each stands at first: in the strips beside the chat column, clear of the words.
export const HOME: Crowd['at'] = { anh: [0.27, 0.6], chi: [0.31, 0.8], ong: [0.91, 0.7] }
// How each takes being put down.
export const MOOD: Record<CastId, Mood> = { anh: 'happy', chi: 'happy', ong: 'dizzy' }
export const CALM: Crowd = { held: null, react: null, at: HOME }

// How near a click must land to pick someone up: across, and up from their feet (they stand ~40px tall).
const REACH_X = 0.035
const REACH_UP = 0.09

const IDS = Object.keys(HOME) as CastId[]

// A click on the backdrop: put down whoever is held, there; else pick up whoever is under it.
export function click(crowd: Crowd, x: number, y: number): Crowd {
  if (crowd.held !== null) {
    const who = crowd.held

    return { held: null, react: { who, mood: MOOD[who] }, at: { ...crowd.at, [who]: [x, y] } }
  }
  const hit = IDS.map(id => ({ id, dx: Math.abs(crowd.at[id][0] - x), up: crowd.at[id][1] - y }))
    .filter(h => h.dx <= REACH_X && h.up >= -0.02 && h.up <= REACH_UP)
    .sort((m, n) => m.dx - n.dx)[0]

  return hit === undefined ? crowd : { ...crowd, held: hit.id, react: null }
}

export function pose(crowd: Crowd, id: CastId): Pose {
  if (crowd.held === id) {
    return 'held'
  }

  return crowd.react?.who === id ? crowd.react.mood : 'calm'
}

// The layer: each of the cast in its pose, three screen pixels to a pixel, as the market is drawn.
export function layer(crowd: Crowd): string {
  const people = IDS.map(id => {
    const [x, y] = crowd.at[id]

    return `<svg x="${+(x * 100).toFixed(2)}%" y="${+(y * 100).toFixed(2)}%" overflow="visible"><g transform="scale(3)">${CAST[id][pose(crowd, id)]}</g></svg>`
  })

  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><style>${CAST_CSS}</style>${people.join('')}</svg>`
}
