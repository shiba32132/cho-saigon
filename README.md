# cho-saigon

A pixel-art Saigon market theme for the Claude desktop app. A lively market seen from above sits behind the chat: stalls selling fruit, candy, fish, phở, vegetables, flowers, clothes and iced coffee, and little stories that play out on their own (haggling and paying, a kid begging for candy, a dog biting a passer-by, a cat stealing a fish, a runaway chicken, grandma napping in a hammock, kids skipping rope, old men at Chinese chess, scooter traffic on the road). Characters face the way they walk, and there are day (light mode) and night-market (dark mode) looks.

While text appears in the chat (you send a message, Claude runs a tool or replies), the people in the middle step aside to the edges; about 10 seconds after the last text they walk back and the market carries on.

- **shoo**: a faint button just above the prompt box sends the crowd out of the middle for 20 seconds, then they come back by themselves.
- **Readable words**: every color a person or animal wears keeps at least 3:1 contrast from the chat's text in the mode it shows (dark hair and clothes are lifted by day, light ones dimmed at night), so passers-by never read as part of a line.
- **Pick someone up**: three shoppers stand in the strips beside the chat. Click one to pick them up (wide white eyes, mouth open, shaking), then click anywhere on the market to put them down there: some hop happily under a heart, one is dizzy under circling stars for a moment. The app reports only clicks on the bare backdrop, never a held press or a drag, so it's click to pick up and click to put down.
- **Cat bubble**: your own messages sit in a rounded bubble with a calico cat's ears (white, orange and black patches) on top and a curled tail; mango by day, lantern brown at night.
- **Agent market**: with the [claude-swarm](https://github.com/shiba32132/claude-swarm) hooks installed, the top-left corner holds a stall for each of the swarm's agents (Lead, Coder 1–3, Researcher, Reviewer 1–2, Tester, UX). While an agent works its seller is away and its goods sit under a cloth. It reads the swarm hooks' log at `~/.claude/swarm/events.jsonl` (or `$SWARM_HOME/events.jsonl`), plus other machines' events in `remote-events.jsonl` while that copy is under 90 seconds old, checking every 2 seconds. With no log there is no market. The whole backdrop (scene, market and the cast you can pick up) is one SVG, which keeps its animation smooth.

## Install

At the prompt of a terminal session:

```
/plugin install cho-saigon --marketplace shiba32132/cho-saigon
```

From a shell:

```
claude plugin install cho-saigon --marketplace shiba32132/cho-saigon
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `shiba32132/cho-saigon`, then Add plugin.

This repository is public: anyone can install the mod, with no GitHub sign-in or invitation needed, and cloud sessions can install it too.

### Cloud sessions

To have the theme in every cloud session of a repository, add this to that repository's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "cho-saigon-local": { "source": { "source": "github", "repo": "shiba32132/cho-saigon" } }
  },
  "enabledPlugins": { "cho-saigon@cho-saigon-local": true }
}
```

## Changing the scene

The scene is generated: edit `tools/build-scene.mjs` and run `node tools/build-scene.mjs` to rewrite `hooks/scene.ts`. It also writes the pickable cast, and prints each scene's length and how far the characters' colors stand from the text. `LEFT_SHIFT` and `CHAT_MID` near the top fit the layout to the app's sidebar and chat column.

## Checks

```
node tools/build-scene.mjs   # regenerates hooks/scene.ts; scenes stay under ~78,000 characters
claude plugin validate .
claude plugin test .         # hooks/*.test.tsx
```

Type-check with `tsc` against a `tsconfig.json` that includes the engine's `claude-code` types (the engine lays them in `.claude-plugin/types/` once it has loaded the mod), `hooks` and `types`.
