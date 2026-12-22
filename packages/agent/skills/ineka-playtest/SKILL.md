---
name: ineka-playtest
description: Checks a change of an Ineka game by playing it with exact steps and values. Use after any change of the gameplay, the controls, a level or the physics, before saying that it works, and when asked to try, tune or verify something in the game.
---

# Play the game to check a change

A game that compiles and shows a picture can still be wrong. Play what changed.

Use the `ineka` MCP tools. Without them, the same exist as commands: `game_advance` is `npx ineka advance '{…}'`. `npx ineka advance --help` says what it takes. No development server? Start it, or write a test with `@ineka/test` (`ineka_docs` page `testing`).

1. `game_status`. Read `problems` and `errors` first: they are mistakes that nothing else shows. Note the names of the nodes and of the actions.
2. Write down what should happen, as numbers: "holding right for 1 second moves the player by 220".
3. `game_set` to start from the right state, instead of playing up to it. After a restart, start again from here.
4. `game_advance` with `hold` or `press`, and `watch` on the values that prove it. Prefer actions (`gameplay.jump`) to keys. Use `until` for "when it lands", with `steps` as a limit.
5. Compare with step 2. Then try what could break: the edge of the level, both directions, a second press in the air, two things at the same step, dying and starting again.
6. `game_control` with `play`, to give the game back.

What to know:

- 60 steps are a second. The game waits between calls: nothing moves while you think.
- `from`, `to`, `min` and `max` of a watched value say more than a picture. Take a `game_screenshot` only for how it looks: something hidden, the wrong size, text that is cut.
- The page loads again when the code changes, and the state is lost. The next call waits for the first scene.
- `reached: false` means that the condition never came true, which is usually the bug.
- Report what you measured, and what you did not try.
