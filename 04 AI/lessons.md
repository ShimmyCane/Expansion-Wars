# Expansion Wars — Lessons

- Start with the smallest playable rules (spots, soldiers, sending, capture). Keep special mechanics for later increments.
- Keep map coordinates in one fixed space (1000 × 640) and scale the board with CSS. Node positions, roads and soldiers then stay aligned on any screen.
- Use pointer events on the board element with `setPointerCapture`, so drags keep working when the finger leaves a spot.
- Create Web Audio contexts on the first tap; iPad Safari suspends audio until a user gesture.
- Redrawing SVG nodes every frame loses browser clicks and touch bubbling. Listen on `window`/`main`, and find what was pressed by its place, not by the event target.
- Test a computer brain by playing it against the old one from both sides of the same battle, on seeds it was not tuned on. A random search over 27 numbers gained 6 to 10 points on its own seeds and nothing on new ones; one missing behaviour (formations) took it from 50% to 82%.
- Measure difficulty at the size of a fair battle, not at equal numbers: win rates go from 0% to 100% over a small change in army size. Fight in many places; one spot on the map gives a number that is only true there.
- To add 3D over an existing flat map, use a tilted camera without perspective and stretch the picture by 1/sin(tilt): the ground then lies exactly on the flat map, and touches, zoom and overlays need no change.
