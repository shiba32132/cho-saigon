// What the market is doing: going about its day, clearing the middle for the chat, or coming back.
export type MarketMode = 'normal' | 'out' | 'back'

declare module 'claude-code' {
  interface PluginState {
    'cho-saigon': { mode: MarketMode }
  }
}
