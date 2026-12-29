# Reefbreak

**Status: Finished (v1.0, December 2026).** Playable on desktop and phones, installable, plays offline.

Bounce a pearl off a clam-shell paddle and crack the coral, sea glass and shell rock across ten sunlit reefs. Catch the gifts that sea creatures drop: a starfish widens your shell, bubbles split the pearl into three, a jellyfish slows the tide, and a turtle brings an extra pearl. After reef 10 the tide rises and every reef comes back faster.

**Play:** https://reefbreak.vercel.app · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Reefbreak: two pearls and a starfish gift on the Starfish reef](docs/screenshot.png)

## How to play

- Mouse: the shell follows the cursor; click to launch. Keyboard: ← → or A / D to move, Space / ↑ / W to launch. Touch: drag anywhere on the screen; tap to launch.
- Where the pearl lands on the shell sets its angle: the middle sends it straight up, the edges send it sideways.
- Coral breaks in 1 hit, sea glass in 2, shell rock in 3. Grey stone never breaks. Purple oysters always drop a gift.
- Breaking blocks in a row without touching the shell multiplies their points (up to ×8). Clearing a reef gives 100 points per pearl left.
- Every 10 blocks fill a wave, shown under the shell. Click, tap or press Space to send it: it sweeps every pearl to the nearest block it can reach. Use it to save a pearl you're about to miss, to keep a combo going or to get the last block.
- You start with 3 pearls. P or Esc pauses, and Enter continues on the end screen. Your best score and the furthest reef you've reached are saved, and the Reefs screen lets you start from any reef you've reached.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5421
npm test
npm run build      # base "/"
BASE_PATH=/play/reefbreak/ npm run build   # or: npx vite build --base=/play/reefbreak/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`.

## How it works

Vite and TypeScript, drawn on a 2D canvas, with no runtime dependencies. `src/engine.ts` is the physics and rules, kept apart from drawing. The pearl moves in small sub-steps so it can't pass through a block at speed. It bounces off blocks on the side it actually hit, and it is never allowed to travel almost sideways forever. `src/reefs.ts` holds the ten reef layouts as text maps. `src/render.ts` paints the light rays, bubbles, swaying kelp and each block type. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original steel-pan groove, plus block sounds that climb with your combo. `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (24 tests): launching, wall and paddle bounces, paddle angle, block hits for each block type, losing pearls and game over, every gift, the wave, and clearing a reef into the next tide. A paddle bot that follows the pearl also clears each of the ten reefs, which shows no reef traps the pearl in an endless loop or hides a block it can't reach.
- Headless Chromium (Playwright): how-to and menu, a mouse-driven bot clearing reef 1 by itself with no pearls lost, moving to the next reef, pause (Space can't press a button by accident and Enter resumes), game over and restart, the best score being saved, keyboard movement, every reef's opening view, gifts, touch dragging in 390×844 and 812×375 layouts, and an offline reload under `/play/reefbreak/` served by the service worker. No console errors.
- A separate AI agent play-tested the live site in a browser.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- Scores are stored per device (localStorage). There's no online leaderboard.
- Built for portrait. On a phone held sideways the reef is smaller.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Bouncing a ball into rows of blocks is a familiar idea. Reefbreak's own pieces are the reef, the pearl and clam shell, the sea-creature gifts, the rising tides and all ten reef layouts.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, reefs, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
