# The lore on one page

A picture of [`world.md`](world.md) after convo v0.24. Solid lines are **Canon**, dotted lines **Proposed**.

```mermaid
flowchart TD
  LAND["The land is awake<br/>wants tending, dislikes death"]
  FOG["Morning fog<br/>lifts where trusted"]
  PEACE["Peace wins: fortresses become<br/>homes, science, culture"]
  BREAK["Fear and greed break peace"]
  LAND --> FOG
  LAND --> PEACE
  BREAK --> WAR["War: a decay that only grows"]
  WAR --> TRIBES["Poorer tribes rise"]
  TRIBES --> BREAK

  subgraph NATIONS["Five nations"]
    OAK["Oakfield: one oak"]
    RIV["Riverton: a bridge"]
    STO["Stonevale: rings"]
    MIR["Mirewood: a town on legs"]
    HIG["Highmoor: a sleeping bison"]
  end

  LAND --> NATIONS
  OAK <-->|war| RIV
  HIG --> DEBT["A fair debt, now forgotten"]
  DOT["Dot carries the supper pots"] -.-> DEBT

  HIRED["Hired companies, by region<br/>leave when unpaid, rebel if mistreated"] --> NATIONS
  ELITE["An elite for each nation"] --> NATIONS
  KEEP["Those who keep out of it<br/>the land curses their attackers"] --- LAND

  MAP["Every map: terrain first, then its<br/>people add lore before play"] --> PAGE["A short page to read,<br/>a deep backstory behind it"]
```
