// SPDX-License-Identifier: GPL-2.0-only

// Puts the rules of rules.ts into the engine, and again each time that file is
// saved. Importing a file again gives the same module until the file changes.

const unitsPerDegree = 2 ** 32 / 360;

// The rules of DOOM itself, for when no others work.
const doomRules = {
  pistol: (fire): void => fire("bullet"),
  monsterSpeed: 1,
};

/**
 * `load` imports the rules, and `say` tells the player something. Rules that
 * do not load, or that fail when the pistol fires, give way to the last ones
 * that worked, and those to DOOM's own should they fail later.
 */
export const createLiveRules = (engine, load, say) => {
  const { mobjinfo, MF, MT } = engine.info;
  const missiles = { rocket: MT.MT_ROCKET, plasma: MT.MT_PLASMA };
  const walkingSpeed = [...mobjinfo.speed];
  // a Lost Soul does not count as a kill
  const isMonster = (type: number): boolean =>
    type === MT.MT_SKULL || (mobjinfo.flags[type] & MF.MF_COUNTKILL) !== 0;

  let seen = null;
  let rules = doomRules;
  let proven = doomRules;
  let failure = "";

  // A script can throw anything.
  const fail = (error): void => {
    const { name = "Error", message = String(error) } = Object(error);
    const [text] = `${name}: ${message}`.split("\n");
    if (text === failure) return;
    failure = text;
    // the screen has room for some 40 letters
    say(`rules.ts: ${name}, see the terminal.`);
    console.error(`DOOM: rules.ts: ${text}`);
  };

  const use = (next): void => {
    const speed = Number(next.monsterSpeed);
    if (typeof next.pistol !== "function" || !(speed >= 0)) {
      throw new TypeError("pistol is a function and monsterSpeed a number from 0");
    }
    for (const [type, usual] of walkingSpeed.entries()) {
      if (isMonster(type)) mobjinfo.speed[type] = Math.round(usual * speed);
    }
    rules = next;
  };

  // What the pistol fires, all of it before the first shot leaves: a rule that
  // fails halfway fires nothing.
  const shotsOf = ({ pistol }): [string, number][] => {
    const shots: [string, number][] = [];
    pistol((what: string, degrees: number = 0): void => {
      if (what !== "bullet" && !(what in missiles)) {
        throw new TypeError(`the pistol cannot fire ${what}`);
      }
      shots.push([what, degrees * unitsPerDegree]);
    });
    return shots;
  };

  const nextShots = (): [string, number][] => {
    for (const one of new Set([rules, proven, doomRules])) {
      try {
        const shots = shotsOf(one);
        if (one !== rules) use(one);
        proven = one;
        return shots;
      } catch (error) {
        fail(error);
      }
    }
  };

  engine.p_pspr.P_SetPistolShot((player, angle: number): void => {
    for (const [what, turn] of nextShots()) {
      const aim = (angle + turn) | 0;
      if (what === "bullet") engine.p_pspr.P_FireBullet(player, aim);
      else engine.p_mobj.P_SpawnPlayerMissile(player.mo, missiles[what], aim);
    }
  });

  return {
    refresh: async (): Promise<void> => {
      try {
        const next = await load();
        if (next === seen) return;
        const isNews = seen !== null || failure !== "";
        seen = next;
        use(next);
        failure = "";
        if (isNews) say("new rules.");
      } catch (error) {
        fail(error);
      }
    },
  };
};
