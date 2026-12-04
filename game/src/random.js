// A small seeded random number generator (mulberry32). Every star system, planet surface, star
// field and screenshot scene is built from one of these, so the same seed always gives the same
// universe and the same screenshots.
// Determinism matters: shot renders and gameplay generation both rely on this PRNG only.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function between(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max]. */
export function intBetween(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One element of `list`, chosen by `random`. */
export function pick(random, list) {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}
