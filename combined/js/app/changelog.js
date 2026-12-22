// Expansion Wars — the version log, shown in ⚙️. Newest first. Before each merge: bump A.VERSION (js/app/modes.js) to the new
// number, and add its entry here with what changed (see CLAUDE.md, "Before each merge"). tests/modes.test.js checks they agree.
(function () {
  'use strict';
  var A = window.XW.app;
  A.changelog = [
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
