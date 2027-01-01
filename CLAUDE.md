# Expansion Wars — Claude Code pointer

Purpose: a simple expansion game. Flags own spots, send soldiers along roads, take the whole map. First step toward bigger strategy games.

- Design: `schematic.md`
- Lore: `lore/` (start at `lore/README.md`; nothing is canon until Jimmy says yes)
- Q&A history: `convo/` (never compact; start a new version instead)
- AI notes: `04 AI/Expansion Wars/` (`brief.md`, `lessons.md`)
- Shared conventions: root `CLAUDE.md` (public repo, privacy rules)

How to run: open `index.html` in a browser (no build step, no server). Settings are behind ⚙️ in the lower right.

## Before each merge

The game shows its version log in ⚙️, so every merge to `main` gets a new version:

1. Bump the version: `A.VERSION` in `combined/js/app/modes.js`, and the header of `combined/README.md`. Minor changes go up by 0.1 (3.1, 3.2 …).
2. Add an entry at the top of `A.changelog` in `combined/js/app/changelog.js`: the version, the date, and one line per change a player would notice.
3. Run the three suites from `combined/`: `node tests/unit-engine.test.js`, `node tests/world.test.js`, `node tests/modes.test.js`. `modes.test.js` fails if the log and the version disagree.
4. Commit those with the change, so the merge carries its own version.
