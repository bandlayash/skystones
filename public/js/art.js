// Every Skystone in the game is drawn here as vector art in the style of the Skylanders: Giants
// Skystones: a chamfered carved-stone tablet with a parchment portrait panel, a painted creature,
// cyan crystal "blade" pips on each side (gold when an elemental well adds one), an element
// medallion, and an owner-coloured rim (Ember red or Azure blue).
import { DATA } from './engine.js';

export const ELEMENT = {
  air:    { name: 'Air',    color: '#7fd0ee', ink: '#1c4a5e' },
  water:  { name: 'Water',  color: '#2f7fe0', ink: '#0f2c5e' },
  earth:  { name: 'Earth',  color: '#7fae3a', ink: '#2a3d10' },
  fire:   { name: 'Fire',   color: '#ec5426', ink: '#571408' },
  life:   { name: 'Life',   color: '#4fbf5a', ink: '#123f1a' },
  undead: { name: 'Undead', color: '#8a5cc7', ink: '#2c1449' },
  magic:  { name: 'Magic',  color: '#b45bd6', ink: '#3a1149' },
  tech:   { name: 'Tech',   color: '#e2a63a', ink: '#4a3007' },
};

const glyph = {
  air: '<path d="M-5 1C-5-5 4-7 5-1C6 4 0 6-3 3M-4-2C-2-4 2-4 2-1M2 3C0 4-2 3-2 1" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  water: '<path d="M0-7C3-3 6 0 5 3C4 6-4 6-5 3C-6 0-3-3 0-7Z" fill="#fff"/>',
  earth: '<path d="M-6 4L-1-5L2-1L4-3L6 4Z" fill="#fff"/>',
  fire: '<path d="M0-7C3-3 6-1 5 3C4 6 1 7-1 6C-4 5-6 3-5 0C-4-2-2-2-1-4C0-5 0-6 0-7Z" fill="#fff"/>',
  life: '<path fill-rule="evenodd" d="M-5 5C-5-2 0-7 6-6C6 1 2 6-5 5ZM-2 4L3-2L4-1L-1 5Z" fill="#fff"/>',
  undead: '<path fill-rule="evenodd" d="M-4-6C-1-8 1-8 4-6C6-4 6 0 4 2L3 2V4H-3V2L-4 2C-6 0-6-4-4-6ZM-2.5-2A1.2 1.2 0 1 0 -2.5 0A1.2 1.2 0 1 0 -2.5-2ZM2.5-2A1.2 1.2 0 1 0 2.5 0A1.2 1.2 0 1 0 2.5-2Z" fill="#fff"/>',
  magic: '<path d="M0-7L1.8-1.8L7 0L1.8 1.8L0 7L-1.8 1.8L-7 0L-1.8-1.8Z" fill="#fff"/>',
  tech: '<path fill-rule="evenodd" d="M-2-7H2V-4H4V-2H7V2H4V4H2V7H-2V4H-4V2H-7V-2H-4V-4H-2ZM-2-2H2V2H-2Z" fill="#fff"/>',
};

// Painted portrait helpers: F = filled shape with dark outline, S = stroked line, E = eye.
const F = (fill, d) => `<path class="ol" fill="${fill}" d="${d}"/>`;
const S = (stroke, w, d) => `<path class="ol" d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const E = (x, y, r, fill = '#fff', pr = 0.48, px = 0, py = 0, dark = '#1b1410') =>
  `<circle class="ol" cx="${x}" cy="${y}" r="${r}" fill="${fill}"/><circle cx="${x + px}" cy="${y + py}" r="${r * pr}" fill="${dark}"/><circle cx="${x + px - r * 0.18}" cy="${y + py - r * 0.22}" r="${Math.max(0.5, r * 0.14)}" fill="#fff"/>`;
const C = (fill, x, y, r) => `<circle class="ol" cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const pair = x => `${x}<g transform="scale(-1 1)">${x}</g>`;

const ART = {
  // Dragonet — Air: a teal hatchling with amber horns and a spread wing.
  hare: F('#2f8f9e', 'M8-8C18-24 32-30 37-24C35-16 37-9 33-3C27 1 18 1 10 2Z')
    + S('#1f6672', 1.6, 'M14-4C22-12 28-18 34-23M33-4C28-8 22-10 16-9')
    + F('#f2a33a', 'M-10-23C-13-32-9-37-3-38C-5-31-2-26 1-23Z')
    + F('#e8862a', 'M-2-25C-3-33 1-37 7-38C5-31 7-26 9-23Z')
    + F('#57c7b8', 'M-26-5C-26-20-12-29 3-27C18-25 27-15 27 0C27 15 16 27 1 27C-15 27-27 15-26-5Z')
    + F('#9be6d4', 'M0 1C14-1 27 3 27 12C25 21 12 23 1 19C-5 15-5 5 0 1Z')
    + E(6, -9, 5.4, '#ffe66b', .5, 1.2, .6)
    + C('#1f5a66', 22, 8, 1.5)
    + S('#1f5a66', 1.8, 'M8 13C14 16 20 15 24 11')
    + F('#ffe66b', 'M-18 9L-13 21L-9 11L-5 23L1 13Z'),

  // Frigid Chompy — Water: a round ice-blue chompy with a huge toothy mouth.
  carp: F('#3f78ba', 'M-17 18L-24 34L-10 34L-6 24Z') + `<g transform="scale(-1 1)">${F('#3f78ba', 'M-17 18L-24 34L-10 34L-6 24Z')}</g>`
    + S('#2b5f9e', 2.6, 'M-12-23C-14-32-12-37-7-39') + `<g transform="scale(-1 1)">${S('#2b5f9e', 2.6, 'M-12-23C-14-32-12-37-7-39')}</g>`
    + C('#bfe6f8', -7, -39, 3.2) + C('#bfe6f8', 7, -39, 3.2)
    + F('#c8f2ff', 'M-24-12L-21-25L-14-18L-10-29L-4-20L2-31L8-20L14-27L19-17L25-12Z')
    + F('#6fb4e6', 'M0-25C21-25 37-8 37 10C37 27 21 37 0 37C-21 37-37 27-37 10C-37-8-21-25 0-25Z')
    + F('#e3f5ff', 'M-28 14C-16 8 16 8 28 14C25 26 15 35 0 35C-15 35-25 26-28 14Z')
    + F('#1d2a52', 'M-24 1C-12-3 12-3 24 1C25 17 14 28 0 28C-14 28-25 17-24 1Z')
    + F('#e8657a', 'M-9 22C-4 17 4 17 9 22C6 27-6 27-9 22Z')
    + F('#fff8e6', 'M-21 3L-16 10L-12 3L-7 10L-3 3L2 10L6 3L11 10L15 3L19 9L23 3ZM-19 25L-14 18L-9 25L-4 18L1 25L6 18L11 25L16 18L20 24L18 27L-18 27Z')
    + E(-27, -9, 4, '#fff', .5, 0, 0, '#1d2a52') + E(27, -9, 4, '#fff', .5, 0, 0, '#1d2a52'),

  // Buzzer Beak — Air: a gold-and-black stinger with crystal-glass wings.
  wasp: pair(F('#bfe9f7', 'M4-10C16-32 34-36 38-28C40-18 22-6 5-4Z')
      + F('#9fd8f0', 'M5-2C18-6 32 0 31 7C28 13 14 8 5 3Z')
      + S('#3f9fc4', 1.6, 'M9-10C18-18 26-24 33-27M10 0C17 0 23 3 27 6')
      + S('#2b2b33', 1.9, 'M3-27C7-34 12-36 16-37M5 6C13 12 14 18 20 22'))
    + C('#2b2b33', 0, -22, 7.5) + pair(E(4, -23, 2.6, '#ff5a3c', .5, 0, 0))
    + `<ellipse class="ol" cx="0" cy="-8" rx="8" ry="9.5" fill="#f4c531"/>`
    + F('#f4c531', 'M-8 3C-14 14-9 27 0 38C9 27 14 14 8 3C4 0-4 0-8 3Z')
    + F('#2b2b33', 'M-11.5 10Q0 15 11.5 10L11.8 15Q0 20-11.8 15ZM-10 21Q0 26 10 21L8 26Q0 30-8 26Z')
    + S('#2b2b33', 2.4, 'M0 37L0 42'),

  // Life Spell Punk — Magic: a hooded purple owl-mage with glowing green eyes.
  owl: F('#6b4aa8', 'M-24-36C-16-34-8-31 0-31C8-31 16-34 24-36C27-24 28-14 28 0C28 22 16 36 0 36C-16 36-28 22-28 0C-28-14-27-24-24-36Z')
    + F('#9a7ad0', 'M-15 4C-8-4 8-4 15 4C16 22 9 32 0 32C-9 32-16 22-15 4Z')
    + pair(C('#3b2a5e', 11, -14, 10) + C('#bff77a', 11, -14, 6.5) + `<circle class="ol" cx="10" cy="-14" r="3.2" fill="#1b1410"/>` + S('#3b2a5e', 2, 'M22 2C16 8 14 18 16 26M24 10L19 13'))
    + F('#ffc93c', 'M-4-8L4-8L0 2Z')
    + S('#3b2a5e', 1.8, 'M-9 8Q-6 12-3 8Q0 12 3 8Q6 12 9 8M-10 17Q-7 21-4 17Q-1 21 2 17Q5 21 8 17')
    + F('#7fe06a', 'M0-42C6-39 8-33 4-29C0-31 0-36 0-42Z')
    + S('#ffc93c', 3, 'M-10 38L-6 38M10 38L6 38'),

  // Trog Wanderer — Undead: a swamp toad with purple warts and a bone charm.
  toad: pair(F('#6fae4f', 'M14 10C28 6 38 16 36 26C34 34 26 35 20 34Z') + F('#5c9442', 'M10 28C16 30 20 34 22 38L4 38Z'))
    + F('#6fae4f', 'M-25-10C-26-24-14-28-9-20C-4-23 4-23 9-20C14-28 26-24 25-10C34 4 28 32 0 32C-28 32-34 4-25-10Z')
    + F('#cfe08a', 'M-17 6C-8 1 8 1 17 6C15 20 9 28 0 28C-9 28-15 20-17 6Z')
    + pair(C('#ffe66b', 17, -16, 5.4) + `<circle class="ol" cx="17" cy="-16" r="2.2" fill="#1b1410"/>` + C('#8a5cc7', 20, 13, 2.6) + C('#8a5cc7', 25, 5, 1.8) + C('#8a5cc7', 13, 20, 2) + S('#4a7a3a', 1.8, 'M28 18C24 22 22 27 23 33'))
    + S('#2f4a22', 2.4, 'M-24-2C-12 8 12 8 24-2')
    + pair(C('#f6f1dc', 3, 12, 2.2)) + pair(C('#f6f1dc', 9, 15, 2.2)) + C('#f6f1dc', 0, 19, 2.4),

  // Boulder Bowler — Earth: a tan Molekin lugging a cracked stone boulder.
  snail: F('#cf9354', 'M-34 32C-36 26-28 22-20 22L14 20C18 10 18 2 22-6C25-13 35-12 35-3C35 12 32 32 14 32Z')
    + F('#9aa0a8', 'M-30 4C-30-20-8-32 8-26C24-20 28 0 20 14C12 26-28 26-30 4Z')
    + F('#6fae4f', 'M-24-10C-18-20-6-24 4-22C2-14-8-10-18-8Z')
    + S('#5f656e', 2.4, 'M-18 2L-6 8L-10 18M-4 8L6-2L14-4M6 8L14 16M-20-4L-12-10')
    + S('#8a5a2e', 3, 'M25-13C25-20 23-24 21-28M31-12C33-19 36-22 38-24')
    + C('#fff8e6', 21, -29, 2.8) + C('#fff8e6', 38, -25, 2.8)
    + `<circle cx="21" cy="-29" r="1.2" fill="#1b1410"/><circle cx="38" cy="-25" r="1.2" fill="#1b1410"/>`
    + S('#8a5a2e', 1.8, 'M-26 28L-20 28M-12 28L-6 28M2 28L8 27'),

  // Enfuego Chompy — Fire: a hot-headed chompy with a blazing crest.
  fox: F('#ffd23a', 'M-34 16C-42 8-44 18-38 26C-46 26-44 34-34 32C-28 28-28 20-34 16Z')
    + F('#ec5426', 'M-32 22C-38 18-38 26-34 30C-30 28-28 24-32 22Z')
    + F('#ffb03a', 'M-16-20C-20-30-14-36-8-34C-8-40 0-42 4-36C10-40 18-34 16-24C20-26 24-22 22-16Z')
    + F('#ec5426', 'M-8-24C-8-30 0-32 4-27C8-30 14-26 13-20Z')
    + F('#e85a2a', 'M0-25C21-25 37-8 37 10C37 27 21 37 0 37C-21 37-37 27-37 10C-37-8-21-25 0-25Z')
    + F('#ffb03a', 'M-28 14C-16 8 16 8 28 14C25 26 15 35 0 35C-15 35-25 26-28 14Z')
    + F('#3a1410', 'M-24 2C-12-2 12-2 24 2C25 17 14 27 0 27C-14 27-25 17-24 2Z')
    + F('#fff8e6', 'M-20 3L-15 10L-11 3L-6 10L-2 3L3 10L7 3L12 10L16 3L20 9L22 3ZM-18 24L-13 18L-8 25L-3 18L2 25L7 18L12 25L16 19L19 24L17 26L-17 26Z')
    + pair(E(19, -9, 4.6, '#fff', .5, 0, 0, '#3a1410')) + pair(S('#7a2410', 2.4, 'M12-16L25-12')),

  // Arkeyan Sniper — Tech: a bronze-and-teal clockwork heron with a crystal scope eye.
  heron: S('#8a6a2a', 2.8, 'M-4 16L-6 38L-12 38M4 14L6 38L0 38')
    + F('#e2a63a', 'M-30 4C-28 12-26 18-22 22L-14 18C-20 12-22 8-22 0Z')
    + F('#4f9aa8', 'M-36 20C-28 6-14-4 2-2C8-2 10-8 6-14C0-22 2-35 13-36C18-36 21-34 22-31L40-24L21-24C14-24 13-20 16-14C22-4 18 12 6 18C-8 24-20 16-36 20Z')
    + F('#e2a63a', 'M-20 12C-10 6-2 4 6 6L6 16C-4 18-12 14-20 12ZM8-22L20-22L26-18L20-14L8-16Z')
    + C('#8ff2ff', 15, -30, 3.6) + S('#1c4a5e', 1.2, 'M15-35V-25M10-30H20')
    + S('#2f6a78', 2, 'M10-36C2-39-6-38-12-34')
    + S('#2f6a78', 1.8, 'M-28 16C-18 8-8 4 4 4M-18 16C-10 12-4 10 4 10')
    + C('#e2a63a', 14, -44, 2.4),

  // Arkeyan Shield Juggernaut — Tech: an armoured bronze crab with crystal eyes.
  crab: pair(S('#4a5a66', 3.4, 'M18 14L32 12L37 20M16 19L28 22L31 31M12 23L20 29L20 37')
      + S('#4a5a66', 5, 'M20 2C28 0 30-6 29-10')
      + F('#3f8a9a', 'M22-10C16-22 22-35 34-36C30-30 30-27 32-24C35-26 38-29 39-32C42-18 35-8 28-7Z')
      + F('#e2a63a', 'M25-11C20-20 25-30 34-32C32-26 34-20 38-15C35-9 30-8 25-11Z')
      + S('#2b5f6b', 2.6, 'M7-3L8-13') + C('#8ff2ff', 8, -15, 3.8) + `<circle cx="8" cy="-15" r="1.7" fill="#1b1410"/>`)
    + F('#b8743a', 'M-25 6C-22-6-10-8 0-8C10-8 22-6 25 6C24 18 12 26 0 26C-12 26-24 18-25 6Z')
    + F('#e2a63a', 'M-18 2C-10-4 10-4 18 2L16 8C8 3-8 3-16 8Z')
    + S('#5c3816', 1.8, 'M-17 9C-10 15 10 15 17 9M-9 19L-5 19M5 19L9 19M0 21V26'),

  // Spiderlings — Air: violet spider-moths with glowing web spots.
  moth: pair(F('#6b5bc7', 'M4-10C14-32 34-36 39-26C41-12 28 2 6 4Z')
      + F('#8f82e0', 'M5 3C20 0 31 8 28 20C25 33 11 32 5 14Z')
      + C('#7fe9f0', 26, -18, 6.5) + C('#2f8f9e', 26, -18, 3.6) + C('#7fe9f0', 19, 15, 3.6)
      + S('#3f338a', 1.8, 'M9-9L18-22M11-3L22-8M38-14C32-6 24 0 14 2')
      + S('#2b2358', 2, 'M2-21C5-32 10-35 16-38M6-29L11-29M9-33L14-32')
      + S('#2b2358', 2.4, 'M14 20L24 28L20 36M8 14L16 30L8 38'))
    + F('#2f2a55', 'M-6-17C-6-24 6-24 6-17C9-4 7 18 0 34C-7 18-9-4-6-17Z')
    + S('#6b5bc7', 1.6, 'M-6 0L6 0M-6 7L6 7M-5 14L5 14M-3 21L3 21')
    + pair(C('#7fe9f0', 3.4, -17, 2) + C('#7fe9f0', 3, -8, 1.6)),

  // Goliath Drow — Life: a mossy stone-armoured brute with ivory tusks.
  bear: pair(C('#6b8f5a', 24, -24, 11) + C('#8d8f96', 24, -24, 5))
    + F('#6b8f5a', 'M0-31C22-31 35-16 34 4C33 24 18 37 0 37C-18 37-33 24-34 4C-35-16-22-31 0-31Z')
    + F('#8d8f96', 'M-30 4C-26-8-14-14-4-10C-8-2-18 6-30 4ZM30 4C26-8 14-14 4-10C8-2 18 6 30 4Z')
    + F('#5fbf4a', 'M-24-20C-18-26-10-24-10-18C-16-14-22-14-24-20Z')
    + F('#f6f1dc', 'M-13 14L-11 6L-8 14ZM13 14L11 6L8 14Z')
    + pair(E(14, -7, 3.6, '#ffb03a', .5, 0, 0)) + pair(S('#2a3d10', 2.6, 'M8-15L17-17') + S('#2a3d10', 2, 'M30 0L25 3M30 9L24 11M27 18L21 18'))
    + S('#2a3d10', 2.4, 'M-17 16C-17 2 17 2 17 16C17 30-17 30-17 16Z')
    + F('#1b2a10', 'M-9 9C-6 4 6 4 9 9C8 16-8 16-9 9Z')
    + S('#2a3d10', 2.2, 'M0 15L0 21M-8 23C-5 26-2 25 0 21C2 25 5 26 8 23'),

  // Trogmander — Magic: a violet marsh serpent with teal diamonds.
  adder: S('#4a2a7a', 17, 'M-34 30C-10 38 34 34 30 18C26 4-28 14-30-3C-31-17-6-18 8-18')
    + S('#7b4fc7', 11.5, 'M-34 30C-10 38 34 34 30 18C26 4-28 14-30-3C-31-17-6-18 8-18')
    + S('#4fc7b1', 11.5, 'M-27 32L-21 33M-10 34L-4 33M8 32L14 29M25 25L27 20M25 10L22 6M12 8L5 11M-10 11L-18 10M-28 6L-29 0M-24-12L-17-13M-6-16L1-16')
    + F('#7b4fc7', 'M4-26C14-34 32-32 37-20C33-9 14-8 4-12Z')
    + F('#4fc7b1', 'M12-30L18-36L20-28L28-32L26-24L34-22L24-18Z')
    + E(24, -23, 3.2, '#ffe66b', .5, 0, 0, '#1b1410')
    + S('#fff', 1.8, 'M37-19L41-17M38-19L42-22') + S('#2a1449', 2, 'M8-18L6-14'),

  // Slobbering Mutticus — Water: a grinning sea-beast with a spout and drips.
  whale: S('#2f9fb5', 3, 'M10-14C10-24 4-30-2-30M10-14C10-26 18-32 24-29')
    + F('#2f9fb5', 'M-22 12C-34 8-34-6-40-14C-32-16-27-12-25-7C-22-14-16-18-9-17C-10-8-14-2-16 2C-8 2-8-12 10-13C28-14 38-2 37 12C36 27 18 32 2 30C-10 29-17 22-22 12Z')
    + F('#bfe6d8', 'M-10 22C0 16 22 16 36 20C34 28 18 32 2 30C-4 29-8 26-10 22Z')
    + F('#1f6f84', 'M4 24C2 32-4 37-10 36C-8 30-6 26-4 22Z')
    + S('#fff', 2.6, 'M36 13C24 20 8 17 0 11')
    + E(21, 5, 2.8, '#fff', .5, 0, 0, '#12303a')
    + S('#1f6f84', 1.8, 'M14 22L15 27M21 21L22 27M28 19L30 24')
    + C('#7fe9f0', 10, 36, 2.6) + C('#7fe9f0', 16, 39, 1.8)
    + S('#7fe9f0', 2, 'M-38 28C-34 24-30 30-26 27'),

  // Drow Lance Master — Magic: a slate-cloaked lancer with silver armour.
  cat: S('#8a6a3a', 3.2, 'M-30 34L29-33') + F('#c9d2dc', 'M26-30L40-42L37-28L42-24L28-27Z')
    + F('#5b4a8f', 'M14 28C30 34 38 20 32 8C30 3 24 5 26 10C29 18 24 23 16 18Z')
    + F('#5b4a8f', 'M-17-37L-6-29C-2-30 2-30 6-29L17-37C20-28 20-20 16-13C22-2 26 14 21 36L-21 36C-26 14-22-2-16-13C-20-20-20-28-17-37Z')
    + F('#c9d2dc', 'M-15 8C-8 2 8 2 15 8L17 24L0 30L-17 24Z')
    + F('#e2a63a', 'M0 14L5 20L0 26L-5 20Z')
    + pair(F('#c9d2dc', 'M4-20C7-25 12-25 14-21C11-17 7-17 4-20Z') + S('#2b2358', 1.8, 'M14-11L27-14M14-9L26-7') + S('#2b2358', 1.8, 'M20 8L13 10M21 15L14 16') + S('#c9d2dc', 1.8, 'M7 36L7 22C7 16 3 12 3 6'))
    + F('#e2a63a', 'M-3-14L3-14L0-10Z') + S('#2b2358', 1.8, 'M-3-28L-3-23M3-28L3-23')
    + pair(E(9, -13, 1.9, '#ff5a3c', .55, 0, 0)),

  // Chompy Bot 9000 — Tech: a riveted steel chompy-bot with a glowing lens.
  beetle: pair(S('#4a5a66', 3.2, 'M18-4L30-12L36-8M20 8L34 8L38 15M17 20L29 26L30 35')
      + S('#4a5a66', 4.6, 'M5-26C18-28 18-38 8-39') + C('#8ff2ff', 8, -39, 3.4)
      + S('#2b3a44', 1.8, 'M6 0C9 12 8 24 4 32M13 0C16 10 14 22 9 29'))
    + F('#9aa7b8', 'M-17-7C-16-20 16-20 17-7Z') + F('#c9d2dc', 'M-10-20C-10-30 10-30 10-20Z')
    + F('#9aa7b8', 'M-20-6L20-6C26 10 20 32 0 37C-20 32-26 10-20-6Z')
    + F('#e2a63a', 'M0-6L3 0L0 35L-3 0Z')
    + S('#5c6a78', 2.6, 'M0-6L0 36') + C('#e2a63a', -14, 10, 2.2) + C('#e2a63a', 14, 10, 2.2)
    + E(5, -23, 3, '#8ff2ff', .55, 0, 0, '#14262e') + pair(E(5, -23, 2.6, '#8ff2ff', .55, 0, 0, '#14262e'))
    + S('#5c6a78', 1.8, 'M6-14L10-12'),

  // Root Runner — Life: a bark-skinned forest spirit with sprouting antlers.
  stag: pair(S('#6b4423', 4.2, 'M7-14C10-24 22-22 27-38M13-22C12-28 10-32 9-37M22-24C28-24 34-26 37-31')
      + F('#5fbf4a', 'M24-36C30-40 35-38 37-33C32-31 27-32 24-36ZM7-37C3-41 5-46 10-46C11-42 10-39 7-37ZM34-27C39-29 43-25 41-20C37-21 34-23 34-27Z')
      + F('#c98d4f', 'M10-9C18-16 28-14 33-9C27-2 18-1 11-3Z') + S('#6b4423', 1.8, 'M16-8L26-9'))
    + F('#8a5a2e', 'M-12-14C-6-19 6-19 12-14C15-4 11 10 9 24C8 38-8 38-9 24C-11 10-15-4-12-14Z')
    + F('#c98d4f', 'M-7 4C-3 0 3 0 7 4C9 14 7 24 4 30C1 34-1 34-4 30C-7 24-9 14-7 4Z')
    + pair(E(7, -4, 2.8, '#bff77a', .5, 0, 0))
    + F('#3f7a2a', 'M-6 26C-4 22 4 22 6 26C5 32-5 32-6 26Z')
    + S('#3f7a2a', 2, 'M0-15L0 2M-4-14L-3-7M4-14L3-7'),

  // Gargantula — Undead: a bone-marked purple spider-octopus.
  squid: pair(S('#3f2a6b', 4.2, 'M3 14C3 26 12 26 9 38M8 12C10 22 22 20 20 34M10 8C18 14 30 10 32 22')
      + F('#4a3278', 'M6-22C18-26 26-20 28-10C20-8 14-8 9-10Z')
      + C('#8a5cc7', 3, 32, 2.4) + C('#8a5cc7', 18, 33, 2.2))
    + F('#6a4a9a', 'M0-40C10-32 14-14 11 2C10 8 13 12 9 16C4 20-4 20-9 16C-13 12-10 8-11 2C-14-14-10-32 0-40Z')
    + F('#f1e6c8', 'M-8-8C-8-18-4-24 0-27C4-24 8-18 8-8C8 2 4 8 0 8C-4 8-8 2-8-8Z')
    + `<circle cx="-3.5" cy="-8" r="2.2" fill="#3a1a5e"/><circle cx="3.5" cy="-8" r="2.2" fill="#3a1a5e"/><path d="M0-4L0-1M-3 2L0 4L3 2" fill="none" stroke="#3a1a5e" stroke-width="1.4" stroke-linecap="round"/>`
    + pair(E(7, 10, 3.2, '#ff5a6a', .5, 0, 0))
    + S('#3f2a6b', 1.8, 'M0-32L0-16M-5-25L-5-14M5-25L5-14'),

  // Mace Major — Earth: a stone ram with heavy golden flail-horns.
  ram: pair(F('#c9a03a', 'M6-22C20-38 40-26 39-6C38 10 22 14 17 4C14-3 21-9 25-5C30-12 22-20 12-12Z')
      + S('#7a5a18', 1.8, 'M18-27L20-18M29-23L26-15M37-12L30-9M36 2L29-1M26 9L24 3')
      + F('#8d8f96', 'M14-26L18-36L21-26ZM28-24L34-32L34-22ZM37-12L44-16L40-8Z'))
    + F('#8d8f96', 'M-13-18C-6-25 6-25 13-18C15-4 12 14 8 28C5 36-5 36-8 28C-12 14-15-4-13-18Z')
    + F('#e2a63a', 'M-9 8C-4 4 4 4 9 8L7 22C4 28-4 28-7 22Z')
    + pair(S('#4a4f56', 3.4, 'M4-4L11-6') + E(9, 11, 2.8, '#ffb03a', .5, 0, 0) + S('#4a4f56', 1.8, 'M8 18L5 19'))
    + S('#4a4f56', 2.4, 'M-6 26L0 30L6 26M0 30L0 34')
    + S('#4a4f56', 2, 'M-6-19C-3-14-3-14 0-19C3-14 3-14 6-19'),

  // Crystal Golem — Earth: a grey stone turtle armoured in glowing sky-crystal.
  turtle: pair(F('#8d8f96', 'M16-14C24-26 36-24 38-16C34-8 26-6 20-6Z') + F('#8d8f96', 'M16 16C22 28 30 30 34 25C33 16 26 12 20 11Z'))
    + F('#8d8f96', 'M-7-20C-10-38 10-38 7-20Z') + F('#8d8f96', 'M-4 28L4 28L0 39Z')
    + F('#8d8f96', 'M0-24C17-24 26-11 26 4C26 20 14 31 0 31C-14 31-26 20-26 4C-26-11-17-24 0-24Z')
    + F('#6fd8e8', 'M0-22C15-22 23-10 23 4C23 18 12 28 0 28C-12 28-23 18-23 4C-23-10-15-22 0-22Z')
    + F('#a8ecf4', 'M0-22L10-10L0 2L-10-10ZM-23 4L-10 2L0 12L-10 22ZM23 4L10 2L0 12L10 22ZM0 12L12 16L8 26L-8 26L-12 16Z')
    + S('#2f8f9e', 1.6, 'M-9-8L9-8L15 4L8 17L-8 17L-15 4Z')
    + C('#fff', 0, 4, 3.4)
    + pair(E(3.6, -30, 1.7, '#7fe9f0', .5, 0, 0) + S('#2f6a78', 1.4, 'M30-18L26-13M29 22L26 18')),

  // Shadow Duke — Undead: a crowned shadow-bat with violet wing membranes.
  bat: pair(F('#3b2f6b', 'M4-6C10-14 14-24 26-29C36-24 41-8 39 12C35 5 30 4 26 8C24 2 18 2 15 9C12 5 8 6 4 12Z')
      + F('#5b4a9a', 'M8-4C14-10 18-18 26-25C30-16 30-4 28 4C24 0 18 2 14 7C12 3 10 2 8-4Z')
      + S('#241a4a', 1.8, 'M10-8C18-14 22-20 26-28M26-28C30-16 28-2 26 7M26-28C22-14 17-2 15 8')
      + F('#241a4a', 'M1-18L10-31L12-14Z'))
    + F('#4a3a85', 'M0-20C8-20 12-14 11-8C10 6 8 18 0 27C-8 18-10 6-11-8C-12-14-8-20 0-20Z')
    + pair(E(4.5, -11, 2.6, '#ff6ad5', .5, 0, 0) + F('#f6f1dc', 'M1-4L4-4L2.6 1Z'))
    + F('#e2a63a', 'M-8-22L-4-30L0-24L4-30L8-22L6-20L-6-20Z')
    + S('#241a4a', 1.8, 'M-5 7L-2 9M5 7L2 9M-3 14L0 16L3 14')
    + S('#241a4a', 2.4, 'M-4 28L-5 33M4 28L5 33'),
};

const hash = s => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
function random(seed) { return () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296; }

/** Warm parchment flecks, deterministic per stone. */
const flecks = {};
function speckle(id) {
  if (flecks[id]) return flecks[id];
  const rnd = random(hash(id)); let out = '';
  for (let i = 0; i < 9; i++) {
    const x = 28 + rnd() * 64, y = 28 + rnd() * 66, r = 0.7 + rnd() * 1.4;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#c9ab6a" opacity=".35"/>`;
  }
  return (flecks[id] = out);
}

/** Cyan crystal blade pips along the four sides, pointing out of the frame. */
function pips(n, dir, extra) {
  let out = `<g transform="rotate(${dir * 90} 60 60)">`;
  for (let i = 0; i < n; i++) {
    const x = (60 + (i - (n - 1) / 2) * 10.5).toFixed(1);
    out += `<path class="${extra && i === n - 1 ? 'bonus' : 'nick'}" fill="url(#${extra && i === n - 1 ? 'gg' : 'cg'})" d="M${x - 5} 12L${x} 1.5L${(x - 0) + 5} 12Z"/>`;
  }
  return out + '</g>';
}

/** Number medallions for the "numbers instead of blades" setting. */
function nums(n, dir, extra) {
  const cls = extra ? 'num gold' : 'num';
  return `<g transform="rotate(${dir * 90} 60 60)"><circle class="numplate" cx="60" cy="9.5" r="8.6"/>`
    + `<text class="${cls}" x="60" y="13.4" text-anchor="middle" transform="rotate(${-dir * 90} 60 9.5)">${n}</text></g>`;
}

/** One Skystone. `bonus` (from a crystal well) adds a golden blade to each side. */
export function blockSVG(id, owner, { bonus = 0, rot = 0 } = {}) {
  const block = DATA.blocks[id], sides = block.sides, el = ELEMENT[block.element] || ELEMENT.magic;
  const blades = sides.map((n, d) => pips(n + bonus, d, bonus)).join('');
  const numbers = sides.map((n, d) => nums(n + bonus, d, bonus)).join('');
  return `<svg class="block o${owner}" viewBox="0 0 120 120" aria-hidden="true"><defs>`
    + `<linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf1cc"/><stop offset=".42" stop-color="#d9b96a"/><stop offset=".72" stop-color="#a9833a"/><stop offset="1" stop-color="#6b4f20"/></linearGradient>`
    + `<radialGradient id="pg" cx=".48" cy=".42" r=".72"><stop offset="0" stop-color="#fffbe8"/><stop offset=".68" stop-color="#f4e8c2"/><stop offset="1" stop-color="#d6bc80"/></radialGradient>`
    + `<linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6fbff"/><stop offset=".5" stop-color="#57cdf0"/><stop offset="1" stop-color="#1f7fc4"/></linearGradient>`
    + `<linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8"/><stop offset="1" stop-color="#e8a52a"/></linearGradient>`
    + `</defs>`
    + `<g transform="rotate(${rot * 90} 60 60)">`
    + `<path class="sheet" fill="url(#sg)" d="M24 12H96L108 24V96L96 108H24L12 96V24Z"/>`
    + `<path class="ink" fill="url(#pg)" d="M31 24H89L96 31V89L89 96H31L24 89V31Z"/>`
    + `<g class="pic">${speckle(id)}<g transform="translate(60 61) scale(.84)">${ART[id]}</g></g>`
    + `<path class="frame" d="M26 17H94L103 26V94L94 103H26L17 94V26Z"/>`
    + `<path class="rim" d="M24 12H96L108 24V96L96 108H24L12 96V24Z"/>`
    + `<path class="gem" d="M24 18L30 24L24 30L18 24ZM96 18L102 24L96 30L90 24ZM24 90L30 96L24 102L18 96ZM96 90L102 96L96 102L90 96Z"/>`
    + blades + numbers
    + `<g class="badge" transform="translate(22 98)"><circle r="12" fill="${el.color}" stroke="#3a2a14" stroke-width="2"/>`
    + `<circle r="8.8" fill="none" stroke="${el.ink}" stroke-width="1.5" opacity=".6"/>`
    + `<g transform="scale(.98)">${glyph[block.element] || glyph.magic}</g></g>`
    + `</g></svg>`;
}
export const describe = (id, rot = 0, bonus = 0) => {
  const b = DATA.blocks[id], s = b.sides, e = [0, 1, 2, 3].map(d => s[(d - rot + 4) % 4] + bonus);
  const el = ELEMENT[b.element]?.name || 'Magic';
  return `${b.name}, ${el} element: top ${e[0]}, right ${e[1]}, bottom ${e[2]}, left ${e[3]} blades`;
};
