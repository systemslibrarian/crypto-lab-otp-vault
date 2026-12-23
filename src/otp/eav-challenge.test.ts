/**
 * Eavesdropper-game challenger. Expected values are written from the definition
 * (XOR with the key; a fair bit) and from exact binomial calculations done
 * separately, never read back from the challenger.
 */
import { describe, expect, it } from 'vitest';
import { BIAS_THRESHOLD, CHALLENGES, createEavChallenge, MAX_MESSAGE_BYTES, REFUSALS, type EavPlatform, type PadMode } from './eav-challenge';
import { seededBytes } from './test-platform';
import { ONE_BYTE_POPCOUNT_ATTACK, POPCOUNT_ATTACK, REUSE_ATTACK } from '../student-challenge';

type Program = (oracle: { challenge: (x: unknown) => Promise<unknown> }) => Promise<0 | 1>;
const compile = (source: string): Program => new Function(`return (${source});`)() as Program;

/** A platform whose draws are scripted: first the bit byte, then the key material. */
function scripted(bitByte: number, keyMaterial: Uint8Array): EavPlatform {
  let call = 0;
  return {
    randomBytes(n) {
      call += 1;
      if (call === 1) return new Uint8Array([bitByte]);
      if (keyMaterial.length !== n) throw new Error(`test expected a draw of ${keyMaterial.length}, got ${n}`);
      return keyMaterial.slice();
    },
  };
}

async function rate(mode: PadMode, source: string, games: number, seed: string): Promise<number> {
  const program = compile(source);
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const draw = seededBytes(`${seed}/${g}`);
    const game = await createEavChallenge(mode, { randomBytes: draw });
    const outcome = await game.finish(game.parseResult(await program(game.oracles as never)));
    wins += Number(outcome.won);
  }
  return wins / games;
}

describe('eavesdropper game mechanics', () => {
  it('returns m_b XOR key for the bit drawn from the low bit of one random byte', async () => {
    const key = Uint8Array.from({ length: MAX_MESSAGE_BYTES }, (_, i) => (i * 37 + 11) & 255);
    const m0 = Uint8Array.from([1, 2, 3, 4]), m1 = Uint8Array.from([250, 251, 252, 253]);
    for (const [bitByte, expectedBit] of [[0x10, 0], [0x11, 1]] as const) {
      const game = await createEavChallenge('fresh', scripted(bitByte, key));
      const c = (await game.oracles.challenge({ m0, m1 })) as Uint8Array;
      const m = expectedBit === 0 ? m0 : m1;
      expect(Array.from(c)).toEqual(Array.from(m, (v, i) => v ^ key[i]));
      expect((await game.finish(expectedBit)).won).toBe(true);
    }
  });

  it('biased key bits are 1 exactly when a draw is below 64 (probability 1/4)', async () => {
    expect(BIAS_THRESHOLD / 256).toBe(1 / 4);
    const low = new Uint8Array(8 * MAX_MESSAGE_BYTES).fill(63);
    const high = new Uint8Array(8 * MAX_MESSAGE_BYTES).fill(64);
    const zero = new Uint8Array(4);
    for (const [draws, expected] of [[low, 0xff], [high, 0x00]] as const) {
      const game = await createEavChallenge('biased', scripted(0, draws));
      const c = (await game.oracles.challenge({ m0: zero, m1: zero })) as Uint8Array;
      expect(Array.from(c)).toEqual([expected, expected, expected, expected]);
    }
  });

  it('the reused pad encrypts both challenges under one key', async () => {
    const key = Uint8Array.from({ length: MAX_MESSAGE_BYTES }, (_, i) => (i * 91 + 7) & 255);
    const game = await createEavChallenge('reused', scripted(0, key));
    const a = Uint8Array.from([9, 9, 9]);
    const c1 = (await game.oracles.challenge({ m0: a, m1: a })) as Uint8Array;
    const c2 = (await game.oracles.challenge({ m0: a, m1: Uint8Array.from([1, 1, 1]) })) as Uint8Array;
    expect(Array.from(c1)).toEqual(Array.from(c2));
    expect(Array.from(c1)).toEqual(Array.from(a, (v, i) => v ^ key[i]));
  });

  it('the fresh and biased pads allow exactly one challenge, the reused pad two', async () => {
    const m = { m0: new Uint8Array(1), m1: new Uint8Array(1) };
    for (const [mode, n] of [['fresh', 1], ['biased', 1], ['reused', 2]] as const) {
      const game = await createEavChallenge(mode);
      for (let i = 0; i < n; i++) await game.oracles.challenge(m);
      await expect(game.oracles.challenge(m)).rejects.toThrow(RangeError);
      expect(() => game.parseResult(0)).toThrow(RangeError);
    }
  });

  it('rejects messages of unequal length, and the failure stays fatal', async () => {
    const game = await createEavChallenge('fresh');
    await expect(game.oracles.challenge({ m0: new Uint8Array(2), m1: new Uint8Array(3) })).rejects.toThrow('m0 and m1 must have the same length.');
    await expect(game.oracles.challenge({ m0: new Uint8Array(2), m1: new Uint8Array(2) })).rejects.toThrow('m0 and m1 must have the same length.');
  });

  it('rejects a result while a challenge is outstanding', async () => {
    const game = await createEavChallenge('fresh');
    const call = game.oracles.challenge({ m0: new Uint8Array(1), m1: new Uint8Array(1) });
    expect(() => game.finish(0)).toThrow('Await every oracle query before returning an answer.');
    await call.catch(() => undefined);
  });

  it('both worlds give identical representations and identical exact errors', async () => {
    const bads: unknown[] = [null, [1], { m0: new Uint8Array(0), m1: new Uint8Array(0) }, { m0: new Uint8Array(65), m1: new Uint8Array(65) }, { m0: new Uint8Array(1) }, { m0: [1], m1: [1] }];
    const seen: string[][] = [[], []];
    for (const bit of [0, 1] as const) {
      const ok = await createEavChallenge('fresh', scripted(bit, new Uint8Array(MAX_MESSAGE_BYTES)));
      const c = await ok.oracles.challenge({ m0: new Uint8Array(3), m1: new Uint8Array(3).fill(1) });
      seen[bit].push(Object.prototype.toString.call(c), String((c as Uint8Array).length));
      for (const bad of bads) {
        const game = await createEavChallenge('fresh', scripted(bit, new Uint8Array(MAX_MESSAGE_BYTES)));
        seen[bit].push(await game.oracles.challenge(bad).then(() => 'accepted', (e: Error) => `${e.name}: ${e.message}`));
      }
    }
    expect(seen[0]).toEqual(seen[1]);
  });
});

describe('eavesdropper game rules, texts and record', () => {
  const pair = (m0: unknown, m1: unknown) => ({ m0, m1 });
  const bytesOf = (n: number) => new Uint8Array(n);

  it('constants: one challenge for the perfect and biased pads, two for the reused pad, messages of 1 to 64 bytes', () => {
    expect(CHALLENGES).toEqual({ fresh: 1, biased: 1, reused: 2 });
    expect(MAX_MESSAGE_BYTES).toBe(64);
  });

  it('message rules in the page order, each with its exact text, and every refusal ends the game', async () => {
    const cases: [unknown, string][] = [
      [null, REFUSALS.notPair], [[bytesOf(1), bytesOf(1)], REFUSALS.notPair], [[], REFUSALS.notPair], [bytesOf(2), REFUSALS.notPair],
      ['ab', REFUSALS.notPair], [{}, REFUSALS.notPair], [{ m0: bytesOf(1) }, REFUSALS.notPair],
      [{ m0: bytesOf(1), m1: bytesOf(1), bit: 1 }, REFUSALS.notPair], [{ m0: bytesOf(1), x: bytesOf(1) }, REFUSALS.notPair],
      [pair([0], [1]), REFUSALS.notBytes('m0')], [pair('a', 'b'), REFUSALS.notBytes('m0')], [pair(bytesOf(1), true), REFUSALS.notBytes('m1')],
      [pair(bytesOf(0), bytesOf(0)), REFUSALS.length('m0')], [pair(bytesOf(65), bytesOf(65)), REFUSALS.length('m0')],
      [pair(bytesOf(1), bytesOf(65)), REFUSALS.length('m1')], [pair(bytesOf(65), [1]), REFUSALS.length('m0')],
      [pair(bytesOf(1), bytesOf(2)), REFUSALS.sameLength],
    ];
    expect(REFUSALS.notBytes('m0')).toBe('m0 must be bytes (a Uint8Array in JavaScript).');
    expect(REFUSALS.length('m1')).toBe('m1 must have 1 to 64 bytes.');
    for (const [value, message] of cases) {
      const game = await createEavChallenge('reused', scripted(1, new Uint8Array(MAX_MESSAGE_BYTES)));
      await expect(game.oracles.challenge(value), JSON.stringify(value)).rejects.toThrow(message);
      await expect(game.oracles.challenge(pair(bytesOf(1), bytesOf(1)))).rejects.toThrow(message);
      expect(() => game.finish(1)).toThrow(message);
    }
  });

  it('accepts messages of exactly 1 and exactly 64 bytes', async () => {
    const key = Uint8Array.from({ length: MAX_MESSAGE_BYTES }, (_, i) => (i * 37 + 11) & 255);
    const game = await createEavChallenge('reused', scripted(0, key));
    // A refusal becomes its message here, so that it fails the comparison instead of throwing.
    const reply = (value: unknown) => game.oracles.challenge(value).then((c) => Array.from(c as Uint8Array), (e: Error) => e.message);
    expect(await reply(pair(bytesOf(1), bytesOf(1)))).toEqual([key[0]]);
    expect(await reply(pair(bytesOf(64), bytesOf(64)))).toEqual(Array.from(key));
  });

  it('biased key bits fill each byte from the most significant bit', async () => {
    const draws = new Uint8Array(8 * MAX_MESSAGE_BYTES).fill(255);
    draws[0] = 0;
    draws[9] = BIAS_THRESHOLD - 1;
    const game = await createEavChallenge('biased', scripted(0, draws));
    expect(Array.from((await game.oracles.challenge(pair(bytesOf(2), bytesOf(2)))) as Uint8Array)).toEqual([0x80, 0x40]);
  });

  it('every game draws a new key and a new bit from the random source', async () => {
    for (const mode of ['fresh', 'biased', 'reused'] as const) {
      const keys = new Set<string>();
      const wins = new Set<boolean>();
      for (let g = 0; g < 40; g++) {
        const game = await createEavChallenge(mode);
        const zeros = bytesOf(MAX_MESSAGE_BYTES);
        keys.add(Array.from((await game.oracles.challenge(pair(zeros, zeros))) as Uint8Array).join(','));
        wins.add((await game.finish(0)).won);
      }
      expect(keys.size, mode).toBe(40);
      expect(wins, mode).toEqual(new Set([true, false])); // fails with chance 2^-39
    }
  });

  it('only 0 and 1 are answers, and a finished game is closed', async () => {
    for (const answer of [2, -1, '1', true, null, undefined, 1.5, [1]]) {
      const game = await createEavChallenge('fresh', scripted(1, new Uint8Array(MAX_MESSAGE_BYTES)));
      expect(() => game.parseResult(answer), String(answer)).toThrow(REFUSALS.answer);
    }
    const game = await createEavChallenge('fresh', scripted(1, new Uint8Array(MAX_MESSAGE_BYTES)));
    expect(game.parseResult(1)).toBe(1);
    await game.finish(1);
    expect(() => game.finish(1)).toThrow(REFUSALS.closed);
    await expect(game.oracles.challenge(pair(bytesOf(1), bytesOf(1)))).rejects.toThrow(REFUSALS.closed);
  });

  it('the outcome names the encrypted message, and the record keeps the pad, the challenges and the transcript', async () => {
    const key = Uint8Array.from({ length: MAX_MESSAGE_BYTES }, (_, i) => (i * 91 + 7) & 255);
    const game = await createEavChallenge('reused', scripted(1, key));
    await game.oracles.challenge(pair(Uint8Array.of(1), Uint8Array.of(2)));
    const won = await game.finish(1);
    expect(won).toMatchObject({ won: true, title: 'Correct guess', detail: 'Your guess was 1; the challenger encrypted m1.' });
    expect(won.distinguishing).toEqual({ bit: 1, guess: 1 });
    expect(won.record).toEqual({ pad: 'reused', challenges: 1 });
    expect(won.queries).toEqual([{ method: 'challenge', input: 'm0=01 m1=02', output: (2 ^ key[0]).toString(16).padStart(2, '0') }]);
    const lost = await (await createEavChallenge('fresh', scripted(0, key))).finish(1);
    expect(lost).toMatchObject({ won: false, title: 'Incorrect guess', detail: 'Your guess was 1; the challenger encrypted m0.' });
    expect(lost.distinguishing).toEqual({ bit: 0, guess: 1 });
    expect(lost.record).toEqual({ pad: 'fresh', challenges: 0 });
  });
});

describe('worked programs meet the exact predictions', () => {
  it('perfect pad: the bit-counting program wins about half the time', async () => {
    // Exactly 1/2 for any program; 2000 seeded games, band of about 4.5 sd.
    const s = await rate('fresh', POPCOUNT_ATTACK, 2000, 'fresh');
    expect(s).toBeGreaterThan(0.45);
    expect(s).toBeLessThan(0.55);
  });

  it('biased pad, 16 bytes: the bit-counting program wins every game', async () => {
    // Predicted error 6.95e-10 per game.
    expect(await rate('biased', POPCOUNT_ATTACK, 400, 'biased16')).toBe(1);
  });

  it('biased pad, 1 byte: success about 3807/4096', async () => {
    // 0.9294; 1200 seeded games, sd 0.0074, band about 4 sd.
    const s = await rate('biased', ONE_BYTE_POPCOUNT_ATTACK, 1200, 'biased1');
    expect(s).toBeGreaterThan(0.9);
    expect(s).toBeLessThan(0.96);
  });

  it('reused pad: the two-challenge program wins every game', async () => {
    expect(await rate('reused', REUSE_ATTACK, 200, 'reused')).toBe(1);
  });

  it('reused pad, control: the same program with two identical challenges is at chance', async () => {
    // Without the idea (a in the first challenge in both worlds), c1 = c2 always: exactly 1/2.
    const control = REUSE_ATTACK.replace('oracle.challenge({ m0: a, m1: a })', 'oracle.challenge({ m0: a, m1: b })');
    expect(control).not.toBe(REUSE_ATTACK);
    // 1000 seeded games, standard deviation 0.016, band about 6 standard deviations.
    const s = await rate('reused', control, 1000, 'reused-control');
    expect(s).toBeGreaterThan(0.4);
    expect(s).toBeLessThan(0.6);
  });
});
