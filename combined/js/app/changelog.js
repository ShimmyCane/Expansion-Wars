// Expansion Wars — the version log, shown in ⚙️. Newest first. Before each merge: bump A.VERSION (js/app/modes.js) to the new
// number, and add its entry here with what changed (see CLAUDE.md, "Before each merge"). tests/modes.test.js checks they agree.
(function () {
  'use strict';
  var A = window.XW.app;
  A.changelog = [
    {
      version: '3.7', date: '2 Jan 2027',
      notes: ['The story of the world has grown: what the land wants, the five nations, and what is to come. The game plays the same.']
    },
    {
      version: '3.6', date: '1 Jan 2027',
      notes: ['Notes on how the world is being built, and a first story draft, in research/lore. The game plays the same.']
    },
    {
      version: '3.5', date: '1 Jan 2027',
      notes: ['The story of the world has begun, in the lore folder. The game plays the same.']
    },
    {
      version: '3.4', date: '23 Dec 2026',
      notes: [
        'The speed button cycles ×1, ×2, ×4 and ×8, on the country and province maps.',
        'Taking land takes time. An attack or claim takes at most 2 provinces, and the nation that took land consolidates for 2 turns before it attacks or claims again.',
        'Captured empty land is settled for 3 turns before a village can be built on it.'
      ]
    },
    {
      version: '3.3', date: '22 Dec 2026',
      notes: [
        'Every village, town, city and fortress has a tower with a retinue (2, 5, 14 and 40 soldiers). It joins the defence, and it is back every turn.',
        'A cloud of war: you see your own land, what your settlements and generals reach, and the borders of trade partners. The rest of the map is unseen, and a nation you cannot see shows no numbers.',
        'An army marches up to 3 steps a turn. A longer march takes another turn, and fights when it arrives.',
        'A lock on the zoom (🔒): pinch and wheel are off, and the buttons on the right still zoom in steps. Dragging still pans.',
        'The edges of the world show as a frame, and the map can rest in the margin around them.'
      ]
    },
    {
      version: '3.2', date: '22 Dec 2026',
      notes: [
        'Zoom needs two fingers: a finger on its own only pans. A finger that has lifted no longer takes part in a pinch.',
        'The map can be dragged a little past its edges, so the parts under the buttons can be moved out from under them. Let go, and it eases back.'
      ]
    },
    {
      version: '3.1', date: '22 Dec 2026',
      notes: [
        'The speed of time is set in ⚙️, from 1/10 to 2 times. It starts at half speed on every scale, battles included.',
        'Battles seen from the country map run at a share of the country pace.',
        'Full screen fills the screen in landscape and portrait.',
        'Zoom between the country, province and battle scales; battle units that move, hold and fight more sensibly; a 3D battlefield (turn it off in ⚙️).',
        'Difficulty for fair battles and country play: easy, medium and hard.',
        'Saves that cannot be read are kept, not written over: ⚙️ can open, save or remove them.',
        'High scores and Map creator record again, on this device.',
        'A ceasefire holds for 10 turns, for you and for the computer.',
        'Restarting a level asks first.'
      ]
    },
    {
      version: '3.0', date: 'the first combined version',
      notes: ['The campaign and the battle modes in one game, with a version log from here on.']
    }
  ];
})();
