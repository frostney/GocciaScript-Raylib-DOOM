// SPDX-License-Identifier: GPL-2.0-only

// The rules of the game that is running. Change them while you play and save
// this file: the level goes on where it is, with the new rules.

/**
 * What a shot of the pistol does. `fire` takes "bullet", "rocket" or "plasma",
 * and the degrees to turn it by: `fire("rocket", -15)`.
 */
export const pistol = (fire): void => {
  fire("bullet");
};

/** How fast the monsters walk: 1 as in DOOM, 0 not at all. */
export const monsterSpeed = 1;
