# Expansion Wars — Campaign (schematic)

**Status:** version 3.0. Not device-tested. Numbers are carried over from the three scales and not rebalanced.
**Files:** see `README.md` for the file map and where to change what.

## Goal

One game in three zoom levels. Zoom in from the country to a province, and from a province to a battle. What you do at any level changes the same world, so it shows at every other level. Each level runs at its own speed (time dilation).

## Zoom: one camera

One camera (`js/app/zoom.js`) looks at the map in map units, from the whole country down to a fifth of a battlefield. Every scale shows what the camera sees, so crossing from one to the next is a change of detail, not of picture. A battlefield lies at its place in its province, with the province drawn round it.

- **Wheel or two fingers** zoom about that point. **Dragging open ground** (or two fingers) moves the map. In a battle a one-finger drag is for orders. The **rail** on the map has + and −, a stop for each scale, full screen, and how fast time goes.
- The scale changes when the view gets narrower than 500 (province) or 84 (battle) map units, and changes back at 600 and 104, so it does not flicker at the line.
- **Zooming into a fight of yours joins it.** Without a fight there, a province is as deep as it goes.
- Moving about at province scale makes the province nearest the middle the one you are in.
- The battle modes keep the camera inside their one scale.

## Modes (version 3.0)

The campaign is the whole game: all three scales in one world. Three battle modes use the same rules and views, each showing one scale, with a world and a save of their own (`js/app/modes.js`):

| Mode | Page | Shows | Country turns |
|---|---|---|---|
| Campaign | `index.html` | country, province, unit | yes |
| Unit battles | `index.html?mode=unit` | unit: a new battle between two of your provinces each time | no |
| Province battles | `index.html?mode=province` | province, as a ladder of levels (a small map and one opponent first); the whole map; played like the first draft (provinces grow their own soldiers, tap or drag to send, 3, 2, 1, Go); phased fights, no battles to join | no |
| Country battles | `index.html?mode=country` | country: turns, diplomacy, war, fights in rounds | yes |

Every mode settles a province fight in **waves** (`FIGHT` in `js/province/config.js`): as many rounds as the ground's grade gives (3 at a village to 10 at a tower), each round each side commits its share, and the committed soldiers strike in turn (attackers 20%, defenders 50%, attackers 50%, defenders 50%, attackers 30%), with routing. The ground (`GRADE`) cuts the attackers' kills and raises the defenders'. Province battles run a round a real second; the campaign a round every 2 world seconds. Province battles also split towns, cities and fortresses into 2, 3 and 5 provinces (`js/province/split.js`).

## One world (single source of truth)

Everything that matters lives in one plain JSON object, the world (`js/world/state.js` documents every field). The country map, the province close-up and the battle all read it and write it. Views keep only their drawing; reload the page and the world brings you back to the same scale, province and battle.

What the world holds:

- **Nations:** stocks, research, direction, and the **field army** (`soldiers`), as at country scale.
- **Provinces:** the country map's cells, each with an owner, a tier (empty dot, village, town, city, fortress) and a **garrison** (`gar`): the soldiers stationed there. New.
- **Marches:** soldiers on the road at province scale.
- **The battle being fought:** its request and every order given, with the step it was given on. The engine is deterministic, so the battle is rebuilt exactly from these after a reload.
- **Finished battles, relations, the order queue, the log, the clock, and where you are looking.**

A soldier is always in exactly one place: a field army, a garrison, a march, or a battle. The tests check that province play neither makes nor loses soldiers.

## The three scales

| Scale | What you see | Time | What you do |
|---|---|---|---|
| Country | the whole map | turns of 60 world seconds | diplomacy, economy, research, claims and attacks (resolved at the end of the turn) |
| Province | the province you zoomed into and the provinces up to two steps from it | real time | station soldiers (muster from the field army), send them along roads, take neutral land or land of a nation you are at war with |
| Unit | one battle between two neighbouring provinces | the engine's fixed steps | order your units; pause; ½×, 1×, 2×, 4× (the whole world keeps that pace) |

The province close-up is the same map as the country, zoomed in, so they cannot disagree. Roads run between provinces that share a border. Lakes, forests and mountains are drawn but have no roads at province scale.

## Links between the scales

- **Country → province.** A province's garrison grows in real time while you watch, drawn from its nation's field army up to the tier's cap. Peace and war come from the country: you can only march into neutral land, or land of a nation you are at war with.
- **Province → country.** A capture at province scale changes the owner at once, through the one capture rule (`world/rules.js`): taking a nation's land drops it one grade and leaves it occupied, as at country scale. Garrisons join the defence when a country attack reaches that province; survivors of a lost garrison fall back to the field army.
- **Province → unit.** Select one of your provinces and a neighbour, then **⚔️ Battle**. The soldiers sent and the defending garrison become the two armies: at most 10 dots a side, up to two of each type, so one dot stands for several soldiers (the battle's grain). The settlement is the province's tier. There is no town bell: no defenders appear from outside the garrison.
- **Unit → province.** The winner holds the province with what it has left. Losing attackers go back to the province they came from. The result goes into the world the moment the battle ends, wherever you are looking.
- **Leaving a battle.** It goes on, under its captains, at the pace of the world: as fast as real time up close, twice that at province scale, four times from the country. You see it at its place on the map, and can zoom back in to take command. **Let the captains finish** ends it at once.
- **Leaving a province.** Marches walk on, and are drawn on the country map too. Soldiers who reach a province with a battle on it wait outside until it is over.

## Captains: units that think

Every unit in a world battle has a captain (`js/unit/engine/sim/captain.js`, numbers in `CAPTAIN` in `js/unit/engine/config.js`; `gen.brain: 'captain'` in the request). It does what you order first, and thinks for itself the rest of the time:

- **Orders.** *Go* walks there without stopping and then guards the spot. *Go and fight* stops for enemies on the way. A drag onto an enemy attacks it, and goes to where it was last seen if it hides. *Hold* fights only what is in reach. *Captain decides* lets the unit go.
- **Formation.** March column while the enemy is far off, scattered under arrows, shield wall face to face, line for a charge. A formation you choose stands until *Captain decides*.
- **Targets** by match-up, distance, weakness and who else is on it. **Ways** by road and ford, clear of enemies that beat it. Shooters step back from slower attackers. Someone always stands on the flag. The general leads from behind the line. Shaken units fall back to recover.
- It only knows what its side can see, and draws no random numbers, so battles still rebuild exactly.

Bots test this: `node tests/unit-bots.js` plays captains against the old brain, each battle twice with the sides swapped. On ground cut from the map, captains win 76% of 160 battles on seeds they were not tuned on, and when only one brain wins a battle from both sides it is always the captains (42 to 0).

### The battlefield is a piece of the map

A battlefield is the ground round its province, 110 map units wide (`js/unit/land.js`): the same lakes, forests, mountains and rivers, the roads to its neighbours with bridges over water, and the attackers on the road they came by. The ground is kept in the battle's request (`land`), so a saved battle rebuilds the same. The engine (`js/unit/engine/land.js`) puts the place on it by tier (`PLACE`): crossroads, an open village of houses, a walled town, a bigger city, a castle with two gates. Copses and tall grass are added, the same every time for the same place. Requests without `land` still get a generated field.

### The 3D battlefield

A battle is drawn with three.js (`vendor/three.min.js`, r160, MIT; kept in the repo, since the page has no build step and must open from disk). `js/unit/view/scene.js` makes the ground, water, trees, houses, walls and bridges from the same data as the flat drawing; `troops.js` shows each unit as a squad of figures that shrinks as it loses men; `three.js` holds the camera and the drawing.

The camera looks down at 50 degrees without perspective, and the picture is stretched so the ground falls exactly on the flat map. So the zoom from the country stays seamless, and taps, drags and routes work as on the flat map, which still lies under the picture and takes the touches. Rings, bars and badges are drawn over it.

The flat map is used without WebGL, with 3D off in ⚙️, on battles saved before the ground was cut from the map, and when a device cannot keep up: first the picture gets coarser, then the shadows go, then the flat map comes back. The small battle on the province and country maps is always flat.

### Fair battles and difficulty

A defender on its own ground strikes harder and is hurt less, by tier (`HOME`). An even match between equal captains takes about 1.6 attackers for each defender at a crossroads or village, 1.8 at a town, 1.95 at a city and 2.1 at a castle. That size is a **fair battle**. The difficulty sets how hard the computer's units strike in a battle you are in (`battle` in `DIFFICULTY`): with your captains left to themselves you win about 100% of fair battles on Easy, 80% on Medium and 50% on Hard. `node tests/unit-fair.js` measures it.

A fight of yours you do **not** zoom into takes 25% more soldiers for the same 100, 80 and 50 in 100 (`ZOOM_OUT` in `js/country/config.js`, `W.zoomedOut`). A province fight is weighed so that its even size is the fair battle's (`FAIR` and `WAVES` in `js/province/config.js`), and then luck and the penalty are drawn once, when it starts. Attacks and claims ordered on the country map get the same penalty and luck on that map's own sums. Fights between computers are unchanged, and so are the modes with nothing to zoom into (province battles, country battles).

## Time dilation

One world clock, in world seconds (`js/world/clock.js`). Each real second adds the rate of the scale on screen (`js/world/config.js` RATE):

| Scale | Rate | A country turn takes |
|---|---|---|
| Country | ×0.5 | 2 min |
| Province | ×0.1 | 10 min |
| Unit | ×0.05 | 20 min |

In the campaign the rate slides between these as the camera moves (`world.view.depth`), and everything in the world follows it: the turn clock, marches, garrisons and the battle. Pause or 4× in a battle holds for the whole world. Province fights still run a round every 3 real seconds at any scale. Garrisons grow only in the window you look at. Ready (country map) ends the turn at once.

Taking land takes time. An attack or claim takes at most two provinces (`TAKE_PER_ATTACK`). The nation that took land consolidates for two turns (`CONSOLIDATE_TURNS`) before it attacks or claims again. Captured empty land is settled for three turns (`W.SETTLE_TURNS`) before a village can be built on it. The speed button on the country and province maps cycles ×1, ×2, ×4, ×8 (`view.speedUp`), so a long war can be watched quickly.

## Saving

- **This device:** after every turn, scale change and battle, every 10 s, and when the page is hidden.
- **A save this version cannot read** (damaged, or from a newer version) is set aside before anything is written, up to five; ⚙️ opens it, saves it as a file or removes it. With no room for a copy, the game does not save over it.
- **Records:** province battle wins and finished battles are kept on the device for the High scores and Map creator pages (`js/app/records.js`). They are not sent to the family database.
- **Family database:** the whole world as one row in `xw_worlds` (migration `supabase/004_xw_worlds.sql`), written whole each time, at once after a turn or a battle and otherwise at most once a minute. Sign in from ⚙️ (the shared notes sign-in). ⚙️ also loads the latest world from the database. Not signed in, or the table not there yet: the game carries on, saved on the device, and ⚙️ says so.

## Country rules: towers, the cloud of war, marches

- **Towers.** Every settlement (village, town, city, fortress) has a tower with a retinue: village 2, town 5, city 14,
  fortress 40 soldiers (`RETINUE`). The retinue is not stored: it is worked out from the tier, so it is replenished every
  turn. It joins the province's defence in a battle or a claim; what survives a fight is kept as the garrison, less the
  retinue. Empty dots and terrain have none.
- **Cloud of war.** A nation sees its own provinces; the provinces within its sight of each of its provinces (`SIGHT`:
  village 1, town 2, city 2, fortress 3 hops; an empty dot sees none); one more hop for a nation with generals; and the
  provinces within 1 hop of each nation it has a trade route with. Anything else is unseen land: it shows no owner,
  garrison or tower.
- **Marches.** An army covers 3 steps (`MARCH_HOPS`) in a turn. An attack further than that sets out and fights at the
  end of the turn it arrives (4 to 6 steps: the next turn; 7 to 9: the one after). While it is on the road, that nation
  can order no other attack.
- **Food.** An attack costs food per soldier sent (`MARCH`), as before.

## Open decisions

1. **Time dilation values.** ×0.5, ×0.1 and ×0.05 are first guesses.
2. **Where soldiers live.** Field army and garrisons are separate pools. Should country attacks also draw on garrisons, or should recruits go straight to garrisons?
3. **Country attacks as battles.** Attacks queued on the country map still resolve at once at the end of the turn. Should you be able to zoom into one and fight it?
4. **Province scale outside the window.** Garrisons grow only in the province you are looking at. Should they also grow a little each turn everywhere?
5. **Battle size.** 10 dots a side at most, with grain set by the bigger army. Bigger battles (the large field) are possible.
6. **The database migration** is written and has a rollback test, but is not applied to the Family project.
7. **Rebalance** everything once played: the numbers come from three games built separately.

## Not carried over

The province scale's shop and saved-map records; the unit scale's custom battle setup screen and replays to `xw_replays`. They stay in the original scales.
