# Design

## Decisions

- **Two levels**, as agreed with the user: Normal stays untouched, Hard asks for more in the same time. The practice level of the first draft is dropped: Normal is easy enough to learn on.
- **Hard** is a setting of the round (`toughness`) that the pure cleaning rules read: a pass takes only a share of loosened dirt, and more marks are generated. Numbers are tuned with the scripted stops; Normal must give bit-identical results.
- **Screens** are plain DOM like the results. One small state (menu, instructions, playing, paused, results) outside the round decides what is shown and whether time runs; the round itself knows nothing about it.
- **Start**: pressing play is also the touch that iOS needs before sound may start. "Next stop" and "Same again" start arriving at once; there is no "Tap to start" any more.
- **Menu background**: the idle scene, not dimmed so much that the pit lane is lost.
- **Service worker** built like that of Sudoku Vibes (own small Vite plugin, precache of the build, no dependency). It waits until the page tells it to take over, which the menu's button does; then the page reloads.
- **Home-screen mode on iOS** reports a viewport shorter than the screen. The canvas follows its element; what Sudoku Vibes learned about this (its archived change on full screen) applies here.
- **Icon**: the user supplies it. Until then a simple drawn placeholder, made to be replaced by swapping files.
- **Address parameters** `seed`, `dirt`, `stop` and `debug` keep working and mark a round as not counting.

## Risks

- Cached old versions while the user tests: hence the button. The first installed version still comes from the browser.
