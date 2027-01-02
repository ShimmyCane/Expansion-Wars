# The lore on one page

Where things stand on `main`. Nothing is **Canon** yet. Each box has a mark: **Game** (true in the rules now), **Proposed** (waiting for Jimmy). The drafts behind the Proposed boxes are in [`research/lore/`](../research/lore/).

```mermaid
flowchart TD
  U["The land is awake, and it decides<br/>(Proposed)"]
  U --> LIKE["It likes people who stay<br/>(Proposed, Dot's Road)"]
  U --> RULES

  subgraph RULES["What the rules already do (Game)"]
    G1["Mushroom grows: village, town, city, fortress"]
    G2["A captured spot drops a grade"]
    G3["Empty land settles 3 turns; an army consolidates 2"]
    G4["Cloud of war: you see only near your land"]
    G5["Occupied land can revolt"]
    G6["Soldiers leave without food"]
    G7["Army under 25 loses its general"]
  end

  RULES --> FOG["The cloud is the land's morning fog<br/>(Proposed: it lifts where the land trusts you)"]

  subgraph NATIONS["Nations (Proposed homes and sides)"]
    OAK["Oakfield: one oak, a family branch"]
    RIV["Riverton: bridge town over a dry riverbed"]
    STO["Stonevale: rings of sandstone, one per fright"]
    MIR["Mirewood: marsh town that sinks and sprouts"]
    HIG["Highmoor: a bison asleep, full of supper"]
  end

  OAK <-->|"at war in a new campaign (Game)<br/>over the bridge and one branch (Proposed)"| RIV
  STO -. neutral (Game) .- MIR
  MIR -. neutral (Game) .- HIG

  HIG --> BOWL["Every nation leaves a lidded pot at its door<br/>Highmoor keeps the big bowl (Proposed)"]
  BOWL --> SLEEP["The bison sleeps because it is full<br/>(Proposed; what is in the pots stays open)"]
  DOT["Dot, a quail who never fights, carries the pots<br/>The dotted line on the map is Dot's road (Proposed)"] --> BOWL

  COMP["Companies (Game, animal per kind)<br/>boar pikes, rabbit archers, fox slingers, bear catapults,<br/>horse scouts, wolf swords, bison heavy cavalry, duckling recruits"]

  TRACE["One round brown patch that never greens<br/>(Proposed trace on the map)"]

  subgraph STORY["Dot's Road: five picture pages (Proposed)"]
    P1["1 Claim: fog, one flag, three turns to decide"] --> P2["2 Trust: the fog lifts, a pot on the step"]
    P2 --> P3["3 War: Oakfield takes the bridge; a hot wind"]
    P3 --> P4["4 The empty bowl: an army eats the bison's supper"]
    P4 --> P5["5 Sharing: a boar and a rabbit carry one pot"]
  end

  STORY -.-> NATIONS
  STORY -.-> DOT

  OPEN["Still empty, on purpose:<br/>what is under the fog, what a fortress remembers,<br/>what soldiers sing, what is in the pots, the name of this land"]
```

## In words

- **Underneath:** the land is awake, and it decides. Proposed: it likes people who stay.
- **The rules** already give it moods (taken land sulks, occupied land revolts, the fog hides what does not trust you). Those moods are Game.
- **Five nations.** Oakfield and Riverton are at war in a new campaign (Game). Stonevale, Mirewood and Highmoor start neutral (Game). Their homes and their side of the quarrel are Proposed.
- **Dot and the bowl** are the thread that links the nations: everyone feeds the bison, and the bison's sleep keeps the land quiet.
- **Open gaps** stay open on purpose.

## What is still missing (from the method in research/lore)

1. Nobody eats, works or trades yet, so nations do not need each other.
2. The land has moods but no likes (the draft adds one).
3. Each nation tells only its own side; no shared fact is told two ways.
