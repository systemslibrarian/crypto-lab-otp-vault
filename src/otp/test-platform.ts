/**
 * Test-only: a reproducible byte source. Not cryptographic and not meant to be;
 * it only makes seeded statistical tests repeatable. (No Node types here: this
 * lab's tsconfig typechecks src/ for the browser.)
 */
export function seededBytes(seed: string): (n: number) => Uint8Array {
  let h = 2166136261 >>> 0; // FNV-1a over the seed, then mulberry32
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  let s = h;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return (n) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i += 4) {
      const v = next();
      for (let j = 0; j < 4 && i + j < n; j++) out[i + j] = (v >>> (8 * j)) & 255;
    }
    return out;
  };
}
