# Rules review: Dot's Road against the game code

Read-only check of `dots-road.md` and `lore/world.md` against `combined/js`. Nothing here is Canon.

## 1. Contradictions

- **"Soldiers leave when there is no food"** (world.md; dots-road rule 4). Code: a starving nation loses 3% of its soldiers a turn and gains 2 unrest (`country/economy.js:32-34`). Nobody leaves.
- **"An army consolidates for 2"** (world.md). Code: the nation consolidates, `CONSOLIDATE_TURNS` (`country/config.js:52`).
- **"A captured spot drops one grade"** (world.md). True only for a nation's land. Neutral land keeps its grade (`world/rules.js:52-60`). The occupation lasts `W.OCCUPIED_TURNS`.
- **"The name is a job"** (world.md). Code names a general by creation number (`world/generals.js:38`), so "Moss" is never reused. A new general forms only at `W.GEN.ONE` (100).
- **Revolt as "the ground shrugs" after an army eats the bowl** (dots-road p.4). Revolt is a nation-wide unrest meter (`economy.js:48-55`), raised by war, food under 20, no trade and allies at war. One camped army does not feed it. Food is pooled for the whole nation (`economy.js:30`).
- **Fog lifts "for trust"** (world.md; dots-road p.1). Code: sight is set by tier, `SIGHT` (`country/config.js:96`). Growth lifts fog, and growth is paid (`GROW`, `config.js:17`). No trust exists.
- **Recruits, a duckling** (world.md companies). No such unit type: `TYPES` (`unit/engine/config.js:21`) has seven, and `insignia.js:7` has seven animals.

Matches: Oakfield and Riverton at war, Stonevale, Mirewood and Highmoor neutral (`mapgen.js:156-159`, `NEUTRAL_FROM: 3`); stars at 2/4/8/16 (`generals.js:25`); army under 25 loses its general (`KEEP: 25`); 24 names; animals for the seven types (`insignia.js:7`); settling 3 turns (`world/rules.js:19`); magic only from fortresses (`MAGIC_PER_FORT`).

## 2. Needs a rule (the draft relies on it, the code lacks it)

- The land's **likes** (growing for people who stay); a **trust** meter.
- **Pots, Dot, the big bowl**; a camped army eating from the bowl; Highmoor keeping supper; the bison sleeping because it is full.
- **Rain** greening the hills; land nobody fought over growing a grade.
- **Mirewood** sinking and sprouting; **Stonevale** rings from a bucket of sand.
- **Homes that tilt**, soldiers going home for supper, shoes, leaving bags.
- **The general's name as a job** (see 1).
- **Recruits** as a unit type.
- **One brown trace** on the map (no history is stored).

## 3. Three smallest additions that make the likes real

1. Held land gets cheaper to grow: after `STAY_TURNS` (new, 5) with no `lostTurn`, cut `CONFIG.GROW` costs (`country/config.js:17`).
2. Staying calms unrest: each province held `STAY_TURNS` adds to the `down` term (`country/economy.js:53`), via a new `CONFIG.STAY_CALM`.
3. Staying sees further: a province held `STAY_TURNS` adds one hop to `CONFIG.SIGHT` (`country/config.js:96`).

## 4. Not visible in the game at all

The pots and Dot; the bowl and the bison's sleep; rain and green hills; the shrug, hot wind and tilting homes (the card shows only an "Unrest" number, `country/view/card.js:103`); trust; the coat and the general's look (the bar shows a name and ⭐, `unit/view/bar.js:80`); shoes, rings, leaving bags, the brown trace, the land's name, and what a fortress remembers.

Not checked: how `C.revolt` changes the map, `TIERS` in `world/rules.js`, and how fog is drawn. These were not read.
