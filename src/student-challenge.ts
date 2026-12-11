import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import 'crypto-lab-hidden-bit/experiments/style.css';
import { createEavChallenge, type PadMode } from './otp/eav-challenge.ts';
import { withReading } from './reading.ts';

/** All-zero versus all-one messages, then count one-bits in the ciphertext. */
export const POPCOUNT_ATTACK = `async function attack(oracle) {
  const m0 = new Uint8Array(16);             // 128 zero bits
  const m1 = new Uint8Array(16).fill(255);   // 128 one bits
  const c = await oracle.challenge({ m0, m1 });
  let ones = 0;
  for (const byte of c) for (let i = 0; i < 8; i++) ones += (byte >> i) & 1;
  // c = m XOR k. If key bits lean toward 0, c looks like the message.
  return ones > 64 ? 1 : 0;
}`;

export const ONE_BYTE_POPCOUNT_ATTACK = POPCOUNT_ATTACK
  .replace('new Uint8Array(16);             // 128 zero bits', 'new Uint8Array(1);              // 8 zero bits')
  .replace('new Uint8Array(16).fill(255);   // 128 one bits', 'new Uint8Array(1).fill(255);    // 8 one bits')
  .replace('ones > 64', 'ones > 4');

export const PYTHON_POPCOUNT_ATTACK = `def adversary(oracle) -> int:
    m0 = bytes(16)
    m1 = bytes([0xff] * 16)
    ciphertext = oracle.challenge({"m0": m0, "m1": m1})
    one_bits = sum(byte.bit_count() for byte in ciphertext)
    return 1 if one_bits > 64 else 0
`;

export const PYTHON_ONE_BYTE_POPCOUNT_ATTACK = PYTHON_POPCOUNT_ATTACK
  .replace('bytes(16)', 'bytes(1)')
  .replace('bytes([0xff] * 16)', 'bytes([0xff])')
  .replace('one_bits > 64', 'one_bits > 4');

/** Two challenges under one key: the second differs only in the m1 world. */
export const REUSE_ATTACK = `async function attack(oracle) {
  const a = new Uint8Array(16).fill(0x41);   // "AAAA…"
  const b = new Uint8Array(16).fill(0x42);   // "BBBB…"
  const c1 = await oracle.challenge({ m0: a, m1: a });   // both worlds encrypt a
  const c2 = await oracle.challenge({ m0: a, m1: b });
  // Same key twice: c1 XOR c2 = first message XOR second message.
  for (let i = 0; i < a.length; i++) if (c1[i] !== c2[i]) return 1;
  return 0;
}`;

export const PYTHON_REUSE_ATTACK = `def adversary(oracle) -> int:
    a = bytes([0x41] * 16)
    b = bytes([0x42] * 16)
    c1 = oracle.challenge({"m0": a, "m1": a})
    c2 = oracle.challenge({"m0": a, "m1": b})
    return 0 if equal(c1, c2) else 1
`;

const starter = `async function attack(oracle) {
  // await oracle.challenge({ m0, m1 }): two Uint8Array messages of the same
  // length (1-64 bytes). The challenger encrypts ONE of them and returns the
  // ciphertext. Return 0 if you think m0 was encrypted, 1 for m1.
  const m0 = new Uint8Array([0]), m1 = new Uint8Array([1]);
  const c = await oracle.challenge({ m0, m1 });
  return c[0] & 1;   // replace this guess with your own test
}`;

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    # oracle.challenge accepts two equal-length byte strings, each 1–64 bytes.
    # It returns the encryption of one of them. Return 0 for m0 or 1 for m1.
    m0 = bytes([0])
    m1 = bytes([1])
    ciphertext = oracle.challenge({"m0": m0, "m1": m1})
    # TODO: inspect ciphertext and replace this fixed guess with your test.
    return 0
`;

const apiHint = 'async function attack(oracle) → 0 or 1. await oracle.challenge({ m0, m1 }) → the ciphertext of m0 or of m1 (Uint8Array, same length).';
const pythonApiHint = 'def adversary(oracle) -> int returns 0 for m0 or 1 for m1. oracle.challenge({"m0": bytes, "m1": bytes}) returns bytes; messages must have the same length from 1 through 64 bytes.';

function exercise(
  id: string,
  mode: PadMode,
  label: string,
  description: string,
  inputHint: string,
  prediction: string,
  worked: NonNullable<StudentExercise<0 | 1>['worked']>,
): StudentExercise<0 | 1> {
  return {
    id,
    label,
    description,
    inputHint,
    apiHint,
    metric: { kind: 'distinguishing' },
    card: withReading('challenge', {
      construction: label,
      game: 'A fair hidden bit selects which of two equal-length messages is XORed with the selected pad. Return the hidden bit.',
      budget: mode === 'reused' ? 'Exactly two challenge queries are available per game.' : 'Exactly one challenge query is available per game.',
      predict: prediction,
    }),
    starter,
    python: { starter: PYTHON_STARTER, apiHint: pythonApiHint },
    worked,
    createGame: () => createEavChallenge(mode),
  };
}

export const eavExercises: readonly StudentExercise<0 | 1>[] = [
  exercise(
    'eav-fresh', 'fresh',
    'Perfect pad: a fresh uniform key, used once',
    'The one-time pad as the proof assumes it: each game draws a fair bit and a uniform key from crypto.getRandomValues, as long as your message, and uses it once.',
    'One challenge per game. You choose both messages (1–64 bytes, equal length). The key and the bit are never revealed to your program. Every game samples a new key and a new bit.',
    'Every adversary succeeds with probability exactly 1/2, so signed distinguishing advantage is exactly 0.',
    {
      source: POPCOUNT_ATTACK,
      pythonSource: PYTHON_POPCOUNT_ATTACK,
      title: 'Try the bit-counting attack on a perfect pad',
      prediction: 'Success exactly 1/2, signed advantage exactly 0, for this program and for every other one. Batches will scatter around zero; that scatter is sampling noise, not leakage.',
      explanation: 'With a uniform key used once, m0 ⊕ k and m1 ⊕ k are both uniform: the ciphertext has the same distribution whichever message was encrypted. That is Shannon’s perfect secrecy, and it is why no program, however clever, can do better than a coin.',
    },
  ),
  exercise(
    'eav-biased', 'biased',
    'Biased pad: each key bit is 1 with probability 1/4',
    'The same game, but the pad comes from a broken generator: every key bit is independently 1 with probability 1/4 instead of 1/2. The key is still secret, still message-length, and still used once.',
    'One challenge per game, messages of 1–64 bytes. The key and the bit are never revealed. Every game samples a new key and a new bit.',
    'For the 16-byte bit-counting program, success is 1 − 6.948626 × 10⁻¹⁰ and signed advantage is approximately 1.',
    {
      source: POPCOUNT_ATTACK,
      pythonSource: PYTHON_POPCOUNT_ATTACK,
      title: 'All zeros versus all ones, then count',
      prediction: 'With 16-byte messages and threshold 64: success = 1 − 6.95 × 10⁻¹⁰, advantage ≈ 1. Exact: an error needs at least 64 of 128 key bits to be 1, against an expected 32.',
      explanation: 'A ciphertext of all zeros reveals the key; of all ones, its complement. A key that leans toward 0 makes the ciphertext lean toward the message, and 128 bits of lean add up to near certainty. Perfect secrecy needs the key to be uniform, not merely secret.',
      extension: {
        source: ONE_BYTE_POPCOUNT_ATTACK,
        pythonSource: PYTHON_ONE_BYTE_POPCOUNT_ATTACK,
        title: 'One byte instead of sixteen',
        prediction: 'Success exactly 3807/4096 ≈ 0.9294, advantage 1759/2048 ≈ 0.8589. A single bit would give success 3/4, advantage 1/2.',
        explanation: 'Fewer key bits means less evidence. Run both and compare your measured advantage with the exact values; the 1-byte figure is resolvable in a batch of a few hundred games.',
      },
    },
  ),
  exercise(
    'eav-reused', 'reused',
    'Reused pad: two challenges under one key',
    'A uniform key, but used twice: the game answers two challenges with the same key and the same hidden bit. This is the multiple-message setting, where the one-time pad promises nothing.',
    'Two challenges per game, each a pair of equal-length messages (1–64 bytes). Both use the same key and the same bit. Every game samples a new key and a new bit.',
    'The equality-test program succeeds with probability exactly 1 and signed advantage exactly 1.',
    {
      source: REUSE_ATTACK,
      pythonSource: PYTHON_REUSE_ATTACK,
      title: 'Make the two worlds differ only in whether two ciphertexts match',
      prediction: 'Success exactly 1, advantage exactly 1: in world 0 both challenges encrypt a, so c1 = c2; in world 1 the second encrypts b ≠ a, so c1 ≠ c2.',
      explanation: 'Reusing the pad makes c1 ⊕ c2 equal the XOR of the two plaintexts, with the key cancelled out. This is the two-time pad that the lab’s crib-dragging panel exploits, reduced to its one-line core.',
    },
  ),
];

export function mountEavChallenge(parent: HTMLElement): void {
  const panel = parent.querySelector<HTMLElement>('#challenge');
  if (!panel) throw new Error('The Challenge section is missing.');
  mountStudentWorkspace(panel, {
    exercises: eavExercises,
    kind: 'Distinguish',
    level: 'Beginner',
    goal: 'Write a Python eavesdropper and measure how often it identifies which message the one-time-pad oracle encrypted.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro: 'Choose two messages, receive the encryption of one, and write a program that decides which message was used. Compare the ideal one-use pad with a biased generator and a reused pad. The measurements expose those two assumption failures; a finite run does not prove perfect secrecy.',
    rules: 'Each game draws a fair bit b and a key. Your program sends { m0, m1 } and receives the encryption of m_b; it returns its guess for b. A perfect pad makes every program’s success exactly 1/2. An invalid message, an extra challenge, a missing answer, an exception or a timeout aborts the batch; it is not counted as a loss.',
    worlds: [
      { label: 'b = 0', title: 'm0 is encrypted', description: 'The returned ciphertext is m0 ⊕ k.' },
      { label: 'b = 1', title: 'm1 is encrypted', description: 'The returned ciphertext is m1 ⊕ k.' },
    ],
    runtimeHint: 'Each game gets a fresh Python namespace, hidden bit and pad state. Python runs in a dedicated worker with an external deadline; a timeout terminates that worker, and a later Run starts clean.',
    traceHint: 'Only oracle inputs and returned ciphertexts appear in the transcript. The hidden bit and pad are revealed only after the program commits its answer.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Before running anything, write down the best success rate you think any program can reach against the perfect pad, and why.',
        'Run the bit-counting attack against the perfect pad, then the biased pad. Explain the difference in one sentence about the key.',
        'Work out the exact one-byte advantage against the biased pad and compare it with a batch of a few hundred games.',
        'Break the reused pad with two challenges, and connect it to the crib-dragging panel above.',
      ],
      handIn: 'Submit your programs, predictions, exported JSON, batch history and Wilson intervals, and a paragraph on why a sample can never prove perfect secrecy.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-otp-vault/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 100,
    maxTrials: 1000,
    pythonKit: { href: 'otp-vault-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'otp-vault-eavesdropper-experiment.json',
  });
}
