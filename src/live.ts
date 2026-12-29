// SPDX-License-Identifier: GPL-2.0-only

// Puts the rules of rules.ts into the engine, and again each time that file is
// saved. Importing a file again gives the same module until the file changes.

const unitsPerDegree = 2 ** 32 / 360;

/**
 * `load` imports the rules, and `say` tells the player something. Rules that
 * do not load or do not work leave the last good ones in place.
 */
export const createLiveRules = (engine, load, say) => {
  const { mobjinfo, MF, MT } = engine.info;
  const missiles = { rocket: MT.MT_ROCKET, plasma: MT.MT_PLASMA };
  const walkingSpeed = [...mobjinfo.speed];
  const isMonster = (type: number): boolean =>
    (mobjinfo.flags[type] & MF.MF_COUNTKILL) !== 0;

  let rules = null;
  let failure = "";

  const fail = (error): void => {
    const [text] = `${error.name}: ${error.message}`.split("\n");
    if (text === failure) return;
    failure = text;
    // the screen has room for some 40 letters
    say(`rules.ts: ${error.name}, see the terminal.`);
    console.error(`DOOM: rules.ts: ${text}`);
  };

  const shoot = (player, angle: number): void => {
    const fire = (what: string, degrees: number = 0): void => {
      const aim = (angle + degrees * unitsPerDegree) | 0;
      if (what === "bullet") engine.p_pspr.P_FireBullet(player, aim);
      else if (what in missiles) {
        engine.p_mobj.P_SpawnPlayerMissile(player.mo, missiles[what], aim);
      } else throw new TypeError(`the pistol cannot fire ${what}`);
    };
    try {
      rules.pistol(fire);
    } catch (error) {
      fail(error);
    }
  };

  const use = (next): void => {
    const speed = Number(next.monsterSpeed);
    if (typeof next.pistol !== "function" || !(speed >= 0)) {
      throw new TypeError("pistol is a function and monsterSpeed a number from 0");
    }
    for (const [type, usual] of walkingSpeed.entries()) {
      if (isMonster(type)) mobjinfo.speed[type] = Math.round(usual * speed);
    }
    if (rules !== null) say("new rules.");
    rules = next;
    failure = "";
  };

  engine.p_pspr.P_SetPistolShot(shoot);

  return {
    refresh: async (): Promise<void> => {
      try {
        const next = await load();
        if (next !== rules) use(next);
      } catch (error) {
        fail(error);
      }
    },
  };
};
