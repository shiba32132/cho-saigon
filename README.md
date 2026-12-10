# cho-saigon

A pixel-art Saigon market theme for the Claude desktop app. A lively market seen from above sits behind the chat: stalls selling fruit, candy, fish, phở, vegetables, flowers, clothes and iced coffee, and little stories that play out on their own (haggling and paying, a kid begging for candy, a dog biting a passer-by, a cat stealing a fish, a runaway chicken, grandma napping in a hammock, kids skipping rope, old men at Chinese chess, scooter traffic on the road). Characters face the way they walk, and there are day (light mode) and night-market (dark mode) looks.

While text appears in the chat (you send a message, Claude runs a tool or replies), the people in the middle step aside to the edges; about 10 seconds after the last text they walk back and the market carries on.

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

This repository is private: it installs only for people who can read it on GitHub and whose machine already holds a git credential for github.com (an SSH key, or `gh auth login` then `gh auth setup-git`).

### Cloud sessions

To have the theme in every cloud session of a repository, add this to that repository's `.claude/settings.json` (the cloud environment needs read access to this private repository):

```json
{
  "extraKnownMarketplaces": {
    "cho-saigon-local": { "source": { "source": "github", "repo": "shiba32132/cho-saigon" } }
  },
  "enabledPlugins": { "cho-saigon@cho-saigon-local": true }
}
```

## Changing the scene

The scene is generated: edit `tools/build-scene.mjs` and run `node tools/build-scene.mjs` to rewrite `hooks/scene.ts`. `LEFT_SHIFT` and `CHAT_MID` near the top fit the layout to the app's sidebar and chat column.
