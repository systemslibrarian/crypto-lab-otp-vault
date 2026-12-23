/**
 * Eavesdropper indistinguishability game for the student Challenge.
 *
 * PrivK^eav (Katz and Lindell, Introduction to Modern Cryptography,
 * revised third edition, Definition 2.6):
 * the program submits two messages of equal length; the challenger draws a fair
 * bit b and a key, and returns the encryption of m_b; the program guesses b.
 * Perfect secrecy is exactly the statement that every program guesses with
 * probability 1/2 (KL Lemma 2.7).
 *
 * Three pads, one interface:
 *   fresh      a uniform key, used once           — advantage 0 for ANY program
 *   biased     each key bit is 1 with probability 1/4, independently
 *   reused     one uniform key for two challenges  — the multiple-message game
 *              PrivK^mult (KL Definition 3.18 and Proposition 3.19); the
 *              one-time pad is not secure in it
 */
import type { StudentGame, StudentQuery } from 'crypto-lab-hidden-bit/experiments';

export type PadMode = 'fresh' | 'biased' | 'reused';
export const MAX_MESSAGE_BYTES = 64;
export const CHALLENGES: Readonly<Record<PadMode, number>> = { fresh: 1, biased: 1, reused: 2 };
/** A key bit is 1 when a uniform byte is below this: probability 64/256 = 1/4. */
export const BIAS_THRESHOLD = 64;

export interface EavPlatform {
  randomBytes(length: number): Uint8Array;
}

const webPlatform: EavPlatform = {
  randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
};

/**
 * The refusals a student sees. The kit (python/labkit/game.py) uses the same
 * words; python/fixtures/messages.json holds them once and both test suites
 * read it.
 */
export const REFUSALS = {
  notPair: 'challenge expects one dictionary with two messages: {"m0": bytes, "m1": bytes}.',
  notBytes: (name: string): string => `${name} must be bytes (a Uint8Array in JavaScript).`,
  length: (name: string): string => `${name} must have 1 to ${MAX_MESSAGE_BYTES} bytes.`,
  sameLength: 'm0 and m1 must have the same length.',
  limit: (limit: number): string => `This game allows ${limit} challenge${limit === 1 ? '' : 's'}.`,
  answer: 'Return exactly 0 (m0 was encrypted) or 1 (m1 was encrypted).',
  closed: 'This game is already closed.',
} as const;

function messageBytes(raw: unknown, name: string): Uint8Array {
  if (!(raw instanceof Uint8Array)) throw new TypeError(REFUSALS.notBytes(name));
  if (raw.length < 1 || raw.length > MAX_MESSAGE_BYTES) throw new RangeError(REFUSALS.length(name));
  return raw.slice();
}

function parsePair(raw: unknown): { m0: Uint8Array; m1: Uint8Array } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw instanceof Uint8Array) {
    throw new TypeError(REFUSALS.notPair);
  }
  const record = raw as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 2 || !keys.includes('m0') || !keys.includes('m1')) {
    throw new TypeError(REFUSALS.notPair);
  }
  const m0 = messageBytes(record.m0, 'm0');
  const m1 = messageBytes(record.m1, 'm1');
  if (m0.length !== m1.length) throw new RangeError(REFUSALS.sameLength);
  return { m0, m1 };
}

const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** One independent game; the bit and every key stay inside this closure. */
export async function createEavChallenge(mode: PadMode, platform: EavPlatform = webPlatform): Promise<StudentGame<0 | 1>> {
  if (!Object.hasOwn(CHALLENGES, mode)) throw new TypeError('Unknown pad.');
  const fresh = (n: number): Uint8Array => {
    const b = platform.randomBytes(n);
    if (!(b instanceof Uint8Array) || b.length !== n) throw new Error('Random source returned an invalid byte string.');
    return b.slice();
  };
  const bit = (fresh(1)[0] & 1) as 0 | 1;
  // One key for the whole game, sampled at the maximum length and truncated to
  // each message. For 'reused' the same key encrypts both challenges.
  let key: Uint8Array;
  if (mode === 'biased') {
    const draws = fresh(8 * MAX_MESSAGE_BYTES);
    key = new Uint8Array(MAX_MESSAGE_BYTES);
    for (let i = 0; i < 8 * MAX_MESSAGE_BYTES; i++) if (draws[i] < BIAS_THRESHOLD) key[i >> 3] |= 0x80 >> (i & 7);
  } else {
    key = fresh(MAX_MESSAGE_BYTES);
  }
  const transcript: StudentQuery[] = [];
  let used = 0;
  let pending = 0;
  let closed = false;
  let failure: Error | undefined;
  const fail = (cause: unknown): never => {
    failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');
    throw failure;
  };
  const checkOpen = (): void => {
    if (failure) throw failure;
    if (closed) throw new Error(REFUSALS.closed);
  };
  const parseResult = (raw: unknown): 0 | 1 => {
    checkOpen();
    if (raw !== 0 && raw !== 1) return fail(new TypeError(REFUSALS.answer));
    return raw;
  };
  const limit = CHALLENGES[mode];

  return {
    oracles: Object.freeze({
      challenge: async (raw: unknown): Promise<Uint8Array> => {
        checkOpen();
        let pair: { m0: Uint8Array; m1: Uint8Array };
        try {
          pair = parsePair(raw);
          if (used >= limit) throw new RangeError(REFUSALS.limit(limit));
          used += 1;
        } catch (error) {
          return fail(error);
        }
        pending += 1;
        try {
          await Promise.resolve();
          checkOpen();
          // Both messages are encrypted in both worlds; only which one is
          // returned depends on b, so the work done never reveals the bit.
          const c0 = pair.m0.map((v, i) => v ^ key[i]);
          const c1 = pair.m1.map((v, i) => v ^ key[i]);
          const response = (bit === 1 ? c1 : c0).slice();
          transcript.push({ method: 'challenge', input: `m0=${hex(pair.m0)} m1=${hex(pair.m1)}`, output: hex(response) });
          return response;
        } catch (error) {
          return fail(error);
        } finally {
          pending -= 1;
        }
      },
    }),
    parseResult,
    finish: (answer: 0 | 1) => {
      const guess = parseResult(answer);
      if (pending !== 0) return fail(new Error('Await every oracle query before returning an answer.'));
      closed = true;
      key.fill(0);
      return {
        won: guess === bit,
        title: guess === bit ? 'Correct guess' : 'Incorrect guess',
        detail: `Your guess was ${guess}; the challenger encrypted m${bit}.`,
        queries: transcript.map((q) => ({ ...q })),
        distinguishing: { bit, guess },
        record: { pad: mode, challenges: used },
      };
    },
    dispose: () => {
      closed = true;
      key.fill(0);
    },
  };
}
