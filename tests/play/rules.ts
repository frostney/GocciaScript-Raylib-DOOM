// SPDX-License-Identifier: GPL-2.0-only

// Saves new rules while a recorded level runs: the next shot has to use them,
// and rules that do not work must leave the last good ones in place.

import engine from "../../.cache/goccia-engine/registry.ts";
import replay from "./e1m1.lmp" with { type: "bytes" };
import { IsWindowReady, SaveFileText, WaitTime } from "@frostney/gocciascript-raylib";
import { check, finish } from "./driver.ts";

const { state } = engine.g_game;
const { MT } = engine.info;
const { thinkercap } = engine.p_tick;
const player = () => state.players[0];

const file = decodeURIComponent(
  new URL("../../.cache/test-rules.ts", import.meta.url).pathname,
);
// GocciaScript 0.23.0 tells two saves apart when they are a second apart
const secondsBetweenSaves = 1.1;
const save = (pistol: string, monsterSpeed: string): void => {
  // raylib's clock starts with the window
  if (IsWindowReady()) WaitTime(secondsBetweenSaves);
  SaveFileText(
    file,
    `export const pistol = ${pistol};\nexport const monsterSpeed = ${monsterSpeed};\n`,
  );
};
const bullet = '(fire) => fire("bullet")';
const rockets =
  '(fire) => { for (const turn of [-10, 0, 10]) fire("rocket", turn); }';

const flying = (type: number): number => {
  let count = 0;
  for (let thing = thinkercap.next; thing !== thinkercap; thing = thing.next) {
    if (thing.type === type && thing.target === player().mo) count += 1;
  }
  return count;
};

let shown = "";
const watchMessages = (): void =>
  engine.hu_stuff.setTranslation((text: string): string => {
    shown = text;
    return text;
  });

// the recorded player fires all the time between these tics
const steps = new Map([
  [1010, (): void => {
    check(flying(MT.MT_ROCKET) === 0, "the pistol starts with bullets");
    watchMessages();
    save(rockets, "0");
  }],
  [1060, (): void => {
    check(shown === "new rules.", "the game says when it has new rules");
    check(flying(MT.MT_ROCKET) >= 3, "which give the pistol three rockets");
    check(
      engine.info.mobjinfo.speed[MT.MT_TROOP] === 0,
      "and stop the monsters",
    );
    check(engine.info.mobjinfo.speed[MT.MT_SKULL] === 0, "Lost Souls too");
    save("(fire) => {", "1");
  }],
  [1090, (): void => {
    check(
      shown === "rules.ts: SyntaxError, see the terminal.",
      `the game says so when the rules have a mistake: ${shown}`,
    );
    check(flying(MT.MT_ROCKET) >= 3, "and the rockets stay");
    save('(fire) => { fire("rocket"); fire("rokcet"); }', "1");
  }],
  [1130, (): void => {
    check(
      shown === "rules.ts: TypeError, see the terminal.",
      `and when they fail as the pistol fires: ${shown}`,
    );
    check(flying(MT.MT_ROCKET) >= 3, "and the rockets stay then too");
    check(
      engine.info.mobjinfo.speed[MT.MT_TROOP] === 0,
      "with the monsters' speed that belongs to them",
    );
    save(bullet, "1");
  }],
  [1180, (): void => {
    check(flying(MT.MT_ROCKET) === 0, "the next rules bring the bullets back");
    check(engine.info.mobjinfo.speed[MT.MT_TROOP] > 0, "and the monsters");
  }],
]);
const lastTic = 1181;

save(bullet, "1");
let seen = -1;
globalThis.DOOM_OPTIONS = {
  hidden: true,
  fast: true,
  sound: false,
  game: "test-rules",
  replay,
  loadRules: () => import("../../.cache/test-rules.ts"),
  drive: (): boolean => {
    if (state.leveltime !== seen && player().mo) {
      seen = state.leveltime;
      steps.get(seen)?.();
      steps.delete(seen);
    }
    return seen < lastTic;
  },
};
await import("../../run.ts");
check(steps.size === 0, "every step of the level ran");
finish();
