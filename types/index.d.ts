// What the market is doing: going about its day, clearing the middle for the chat, or coming back.
export type MarketMode = 'normal' | 'out' | 'back'

// The cast a click can pick up, and how one feels just after being put down.
export type CastId = 'anh' | 'chi' | 'ong'
export type Mood = 'happy' | 'dizzy'

// Who is held up (scared), who is reacting to being put down, and where each stands, as fractions
// of the backdrop from its left and top edges.
export type Crowd = {
  held: CastId | null
  react: { who: CastId; mood: Mood } | null
  at: Record<CastId, [number, number]>
}

declare module 'claude-code' {
  interface PluginState {
    // market: the swarm's busy agent slots, or null with no swarm log.
    'cho-saigon': { mode: MarketMode; crowd: Crowd; market: string[] | null }
  }
}
