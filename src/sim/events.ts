import type { Game } from "./types";
export function startStory(g: Game): void {}
export function runEvents(g: Game): void {}
export function resolveCard(g: Game, index: number, option: number): void { const c = g.cards[index]; if (c && c.t === "rescue") { g.airlines[0].rescued = true; g.airlines[0].cash += 500000; g.airlines[0].debt += 500000; g.airlines[0].redWeeks = 0; } g.cards.splice(index, 1); }
