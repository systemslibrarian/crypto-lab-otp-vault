import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import 'crypto-lab-hidden-bit/experiments/style.css';
import { createEavChallenge, type PadMode } from './otp/eav-challenge.ts';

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

const starter = `async function attack(oracle) {
  // await oracle.challenge({ m0, m1 }): two Uint8Array messages of the same
  // length (1-64 bytes). The challenger encrypts ONE of them and returns the
  // ciphertext. Return 0 if you think m0 was encrypted, 1 for m1.
  const m0 = new Uint8Array([0]), m1 = new Uint8Array([1]);
  const c = await oracle.challenge({ m0, m1 });
  return c[0] & 1;   // replace this guess with your own test
}`;

const apiHint = 'async function attack(oracle) → 0 or 1. await oracle.challenge({ m0, m1 }) → the ciphertext of m0 or of m1 (Uint8Array, same length).';

function exercise(id: string, mode: PadMode, label: string, description: string, inputHint: string, worked: StudentExercise<0 | 1>['worked']): StudentExercise<0 | 1> {
  return { id, label, description, inputHint, apiHint, metric: { kind: 'distinguishing' }, starter, worked, createGame: () => createEavChallenge(mode) };
}

export const eavExercises: readonly StudentExercise<0 | 1>[] = [
  exercise(
    'eav-fresh', 'fresh',
    'Perfect pad: a fresh uniform key, used once',
    'The one-time pad as the proof assumes it: each game draws a fair bit and a uniform key from crypto.getRandomValues, as long as your message, and uses it once.',
    'One challenge per game. You choose both messages (1–64 bytes, equal length). The key and the bit are never revealed to your program. Every game samples a new key and a new bit.',
    {
      source: POPCOUNT_ATTACK,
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
    {
      source: POPCOUNT_ATTACK,
      title: 'All zeros versus all ones, then count',
      prediction: 'With 16-byte messages and threshold 64: success = 1 − 6.95 × 10⁻¹⁰, advantage ≈ 1. Exact: an error needs at least 64 of 128 key bits to be 1, against an expected 32.',
      explanation: 'A ciphertext of all zeros reveals the key; of all ones, its complement. A key that leans toward 0 makes the ciphertext lean toward the message, and 128 bits of lean add up to near certainty. Perfect secrecy needs the key to be uniform, not merely secret.',
      extension: {
        source: ONE_BYTE_POPCOUNT_ATTACK,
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
    {
      source: REUSE_ATTACK,
      title: 'Make the two worlds differ only in whether two ciphertexts match',
      prediction: 'Success exactly 1, advantage exactly 1: in world 0 both challenges encrypt a, so c1 = c2; in world 1 the second encrypts b ≠ a, so c1 ≠ c2.',
      explanation: 'Reusing the pad makes c1 ⊕ c2 equal the XOR of the two plaintexts, with the key cancelled out. This is the two-time pad that the lab’s crib-dragging panel exploits, reduced to its one-line core.',
    },
  ),
];

export function mountEavChallenge(parent: HTMLElement): void {
  const panel = document.createElement('section');
  panel.id = 'attack-challenge';
  panel.setAttribute('aria-label', 'Student Attack Challenge');
  parent.append(panel);
  mountStudentWorkspace(panel, {
    exercises: eavExercises,
    heading: 'Attack Challenge: tell which message was encrypted',
    kicker: 'WRITE, PREDICT, TEST',
    intro: 'Write a JavaScript program that plays the eavesdropper game: pick two messages, see one of them encrypted, and guess which. Predict your success first, then measure it against a perfect pad, a biased pad and a reused pad.',
    rules: 'Each game draws a fair bit b and a key. Your program sends { m0, m1 } and receives the encryption of m_b; it returns its guess for b. A perfect pad makes every program’s success exactly 1/2. An invalid message, an extra challenge, a missing answer, an exception or a timeout aborts the batch; it is not counted as a loss.',
    worlds: [
      { label: 'b = 0', title: 'm0 is encrypted', description: 'The returned ciphertext is m0 ⊕ k.' },
      { label: 'b = 1', title: 'm1 is encrypted', description: 'The returned ciphertext is m1 ⊕ k.' },
    ],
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
    exportFilename: 'otp-vault-eavesdropper-experiment.json',
  });
}
