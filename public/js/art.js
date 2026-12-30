// Skystone tiles use the rendered stone artwork in public/skystones (all 80 Skylanders: Giants
// Skystones, sourced from darkSpyro's Skystones archive): carved stone tablet, parchment portrait,
// cyan blade pips and element medallion are baked into each image. This module layers the game's
// own markings on top: the owner-coloured rim and corner gems (Ember red / Azure blue), a golden
// +1 crystal well mark, and number medallions for the "numbers instead of blades" setting.
import { DATA } from './engine.js';

export const ELEMENT = {
  none:   { name: 'None',   color: '#c9b27a', ink: '#5a4a26' },
  air:    { name: 'Air',    color: '#7fd0ee', ink: '#1c4a5e' },
  water:  { name: 'Water',  color: '#2f7fe0', ink: '#0f2c5e' },
  earth:  { name: 'Earth',  color: '#7fae3a', ink: '#2a3d10' },
  fire:   { name: 'Fire',   color: '#ec5426', ink: '#571408' },
  life:   { name: 'Life',   color: '#4fbf5a', ink: '#123f1a' },
  undead: { name: 'Undead', color: '#8a5cc7', ink: '#2c1449' },
  magic:  { name: 'Magic',  color: '#b45bd6', ink: '#3a1149' },
  tech:   { name: 'Tech',   color: '#e2a63a', ink: '#4a3007' },
};

/** Number medallions for the "numbers instead of blades" setting; kept upright as the stone turns. */
function nums(n, dir, rot, gold) {
  return `<g transform="rotate(${dir * 90} 60 60)"><circle class="numplate" cx="60" cy="10" r="9"/>`
    + `<text class="num${gold ? ' gold' : ''}" x="60" y="14.2" text-anchor="middle" transform="rotate(${(-dir - rot) * 90} 60 10)">${n}</text></g>`;
}

/** One Skystone. `bonus` (from a crystal well) adds a blade to every side and shows a golden +1 seal. */
export function blockSVG(id, owner, { bonus = 0, rot = 0 } = {}) {
  const block = DATA.blocks[id], sides = block.sides;
  const numbers = sides.map((n, d) => nums(n + bonus, d, rot, bonus)).join('');
  const well = bonus ? `<g class="wellmark"><circle cx="90" cy="90" r="9" fill="url(#gg)" stroke="#6b4210" stroke-width="1.8"/>`
    + `<text x="90" y="94" text-anchor="middle" transform="rotate(${-rot * 90} 90 90)">+1</text></g>` : '';
  return `<svg class="block o${owner}" viewBox="0 0 120 120" aria-hidden="true"><defs>`
    + `<linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8"/><stop offset="1" stop-color="#e8a52a"/></linearGradient>`
    + `</defs>`
    + `<image class="art" href="skystones/${block.art}" x="0" y="0" width="120" height="120" preserveAspectRatio="xMidYMid meet"/>`
    + `<path class="rim" d="M22 13.6H98L106.4 20V100L98 106.4H22L13.6 100V20Z"/>`
    + `<path class="gem" d="M17 19.5L22.5 25L17 30.5L11.5 25ZM103 19.5L108.5 25L103 30.5L97.5 25ZM17 89.5L22.5 95L17 100.5L11.5 95ZM103 89.5L108.5 95L103 100.5L97.5 95Z"/>`
    + well + numbers + `</svg>`;
}
export const describe = (id, rot = 0, bonus = 0) => {
  const b = DATA.blocks[id], s = b.sides, e = [0, 1, 2, 3].map(d => s[(d - rot + 4) % 4] + bonus);
  const el = b.element && b.element !== 'none' ? `${ELEMENT[b.element]?.name || 'Magic'} element` : 'no element';
  return `${b.name}, ${el}: top ${e[0]}, right ${e[1]}, bottom ${e[2]}, left ${e[3]} blades`;
};
