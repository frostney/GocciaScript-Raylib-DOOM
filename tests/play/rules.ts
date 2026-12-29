// SPDX-License-Identifier: GPL-2.0-only

// Saves new rules while a recorded level runs: the next shot has to use them,
// and rules that do not work must leave the last good ones in place.

import engine from "../../.cache/goccia-engine/registry.ts";
import replay from "./e1m1.lmp" with { type: "bytes" };
import { IsWindowReady, SaveFileText, WaitTime } from "@frostney/gocciascript-raylib";
import { check, finish } from "./driver.ts";

const { state } = engine.g_game;
const { MT } = engine.info;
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

const { p_mobj, p_pspr } = engine;

// what left the pistol, shot by shot
let fired: string[][] = [];
const { P_SetPistolShot, P_FireBullet } = p_pspr;
const { P_SpawnPlayerMissile } = p_mobj;
p_pspr.P_SetPistolShot = (shoot): void =>
  P_SetPistolShot((player, angle: number): void => {
    fired.push([]);
    shoot(player, angle);
  });
p_pspr.P_FireBullet = (player, angle: number): void => {
  fired.at(-1).push("bullet");
  P_FireBullet(player, angle);
};
p_mobj.P_SpawnPlayerMissile = (source, type: number, angle: number) => {
  fired.at(-1)?.push(type === MT.MT_ROCKET ? "rocket" : "plasma");
  return P_SpawnPlayerMissile(source, type, angle);
};
const shotsSoFar = (): string => {
  const shots = fired.map((shot) => shot.join(" ")).join(", ");
  fired = [];
  return shots;
};
const only = (shot: string, shots: string): boolean =>
  shots !== "" && shots.split(", ").every((one) => one === shot);

let shown = "";
const watchMessages = (): void =>
  engine.hu_stuff.setTranslation((text: string): string => {
    shown = text;
    return text;
  });

const speedOf = (type: number): number => engine.info.mobjinfo.speed[type];

// the recorded player fires all the time between these tics
const steps = new Map([
  [1010, (): void => {
    check(only("bullet", shotsSoFar()), "the pistol starts with bullets");
    watchMessages();
    save(rockets, "0");
  }],
  [1050, (): void => {
    check(shown === "new rules.", "the game says when it has new rules");
    check(
      only("rocket rocket rocket", shotsSoFar()),
      "which give the pistol three rockets",
    );
    check(speedOf(MT.MT_TROOP) === 0, "and stop the monsters");
    check(speedOf(MT.MT_SKULL) === 0, "Lost Souls too");
    save("(fire) => {", "1");
  }],
  [1080, (): void => {
    check(
      shown === "rules.ts: SyntaxError, see the terminal.",
      `the game says so when the rules have a mistake: ${shown}`,
    );
    check(
      only("rocket rocket rocket", shotsSoFar()),
      "and the rockets stay",
    );
    save('(fire) => { fire("plasma"); fire("rokcet"); }', "1");
  }],
  [1110, (): void => {
    check(
      shown === "rules.ts: TypeError, see the terminal.",
      `and when they fail as the pistol fires: ${shown}`,
    );
    check(
      only("rocket rocket rocket", shotsSoFar()),
      "that shot and the next ones are rockets still",
    );
    check(
      speedOf(MT.MT_TROOP) === 0,
      "with the monsters' speed that belongs to them",
    );
    save(
      '((shots) => (fire) => { if ((shots += 1) > 1) throw null; fire("plasma"); })(0)',
      "0",
    );
  }],
  [1150, (): void => {
    const shots = shotsSoFar();
    check(
      shots.startsWith("plasma, bullet"),
      `rules that fail later give way to DOOM's own: ${shots}`,
    );
    check(speedOf(MT.MT_TROOP) > 0, "and the monsters walk again");
    save(rockets, "1");
  }],
  [1180, (): void => {
    check(
      only("rocket rocket rocket", shotsSoFar()),
      "until the next rules come",
    );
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
