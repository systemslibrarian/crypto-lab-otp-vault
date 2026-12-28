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
    # m0: 128 zero bits, m1: 128 ones.
    m0 = bytes(16)
    m1 = bytes([0xff] * 16)
    pair = {"m0": m0, "m1": m1}
    c = oracle.challenge(pair)
    # c = m XOR key, and most key bits
    # are 0: c keeps most bits of m.
    bits = [b.bit_count() for b in c]
    ones = sum(bits)
    return 1 if ones > 64 else 0
`;

export const PYTHON_ONE_BYTE_POPCOUNT_ATTACK = PYTHON_POPCOUNT_ATTACK
  .replace('# m0: 128 zero bits, m1: 128 ones.', '# m0: 8 zero bits, m1: 8 ones.')
  .replace('bytes(16)', 'bytes(1)')
  .replace('bytes([0xff] * 16)', 'bytes([0xff])')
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

export const PYTHON_REUSE_ATTACK = `def adversary(oracle) -> int:
    x = bytes([0x41] * 16)  # AAAA...
    y = bytes([0x42] * 16)  # BBBB...
    same = {"m0": x, "m1": x}
    differ = {"m0": x, "m1": y}
    # 1st: x in both worlds.
    c1 = oracle.challenge(same)
    # 2nd: x if b = 0, y if b = 1.
    c2 = oracle.challenge(differ)
    # Same key twice: c2 == c1 only
    # if x was encrypted again.
    return 0 if c1 == c2 else 1
`;

/** The reused-pad program without its idea: both challenges differ in the same way in both worlds. */
export const PYTHON_REUSE_CONTROL = PYTHON_REUSE_ATTACK
  .replace('c1 = oracle.challenge(same)', 'c1 = oracle.challenge(differ)');

const starter = `async function attack(oracle) {
  // await oracle.challenge({ m0, m1 }): two Uint8Array messages of the same
  // length (1-64 bytes). The challenger encrypts ONE of them and returns the
  // ciphertext. Return 0 if you think m0 was encrypted, 1 for m1.
  const m0 = new Uint8Array([0]), m1 = new Uint8Array([1]);
  const c = await oracle.challenge({ m0, m1 });
  return c[0] & 1;   // replace this guess with your own test
}`;

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    # Choose two messages of the same
    # length, 1 to 64 bytes each.
    m0 = bytes([0])
    m1 = bytes([1])
    pair = {"m0": m0, "m1": m1}
    # c = (m0 or m1) XOR key
    c = oracle.challenge(pair)
    print("ciphertext:", c.hex())
    # TODO: test c, then return
    # 0 (for m0) or 1 (for m1).
    return 0
`;

const apiHint = 'async function attack(oracle) → 0 or 1. await oracle.challenge({ m0, m1 }) → the ciphertext of m0 or of m1 (Uint8Array, same length).';
const pythonApiHint = 'def adversary(oracle) -> int. c = oracle.challenge({"m0": m0, "m1": m1}) takes two bytes messages of the same length (1 to 64 bytes) and returns c, the encryption of one of them, as bytes. Return 0 if you think m0 was encrypted, or 1 if m1 was.';

/** The shared quick reference shows oracle.encrypt(m) and oracle.lr(m0, m1); this oracle takes one dictionary. */
export const QUICK_REFERENCE = 'Oracle calls return the answer directly: <code>c = oracle.challenge({"m0": m0, "m1": m1})</code>. Pass one dictionary with exactly the keys <code>"m0"</code> and <code>"m1"</code>; two separate arguments are refused. <code>async def adversary</code> also works if you <code>await</code> every call.';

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
      game: 'A fair hidden bit b picks one of your two messages: m0 if b = 0, m1 if b = 1. You get that message XORed with the key. Return b.',
      budget: mode === 'reused' ? 'Two challenges per game, both under the same key.' : 'One challenge per game.',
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
    'The one-time pad as the proof of perfect secrecy assumes it. Every game draws a new random key (each key bit is 1 with probability 1/2) and uses it for one message only.',
    'One challenge per game. You choose both messages: 1 to 64 bytes, the same length. Your program never sees the key or the bit. Every game draws a new key and a new bit.',
    'Can any program be right in more than half of the games? What success rate do you expect for your program?',
    {
      source: POPCOUNT_ATTACK,
      pythonSource: PYTHON_POPCOUNT_ATTACK,
      title: 'Try the bit-counting attack on a perfect pad',
      prediction: 'Success exactly 1/2 and signed advantage exactly 0, for this program and for every other program. The results of a batch scatter around these values. That scatter is chance, not a leak.',
      explanation: 'With a uniform key used once, m0 ⊕ key and m1 ⊕ key are both uniformly random bytes. The ciphertext looks the same in both worlds, so it tells your program nothing about b. This is Shannon’s perfect secrecy: no program can do better than tossing a coin.',
    },
  ),
  exercise(
    'eav-biased', 'biased',
    'Biased pad: each key bit is 1 with probability 1/4',
    'The same game, but the key comes from a broken generator: each key bit is 1 with probability 1/4 instead of 1/2, independently of the other bits. The key is still secret, as long as the message, and used once.',
    'One challenge per game. You choose both messages: 1 to 64 bytes, the same length. Your program never sees the key or the bit. Every game draws a new key and a new bit.',
    'Most key bits are 0. What does that do to the encryption of a message that you chose? How close to 100% can one challenge bring you?',
    {
      source: POPCOUNT_ATTACK,
      pythonSource: PYTHON_POPCOUNT_ATTACK,
      title: 'All zeros against all ones, then count the 1 bits',
      prediction: 'With 16-byte messages and the limit 64: success 1 − 6.95 × 10⁻¹⁰, signed advantage almost exactly 1. A wrong guess needs at least 64 of the 128 key bits to be 1; on average only 32 are.',
      explanation: 'The ciphertext is message ⊕ key. Most key bits are 0, so the ciphertext keeps most bits of the message: about 32 one bits for 16 zero bytes, and about 96 for 16 bytes of 0xff. With 128 key bits, this difference is almost never hidden. The perfect pad differs only in its key: there each key bit is 1 with probability 1/2, and the count tells you nothing. A key must be uniform, not only secret.',
      extension: {
        source: ONE_BYTE_POPCOUNT_ATTACK,
        pythonSource: PYTHON_ONE_BYTE_POPCOUNT_ATTACK,
        title: 'One byte instead of sixteen',
        prediction: 'Success exactly 3807/4096 ≈ 0.9294, signed advantage 1759/2048 ≈ 0.8589. With a single bit: success 3/4, advantage 1/2.',
        explanation: 'Fewer key bits give less evidence. Run both programs and compare your measured advantage with these exact values. To see the one-byte value clearly, run a batch of a few hundred games.',
      },
    },
  ),
  exercise(
    'eav-reused', 'reused',
    'Reused pad: two challenges under one key',
    'A uniform key, but used twice: the game answers two challenges with the same key and the same hidden bit. The proof of perfect secrecy covers one message for each key, not two.',
    'Two challenges per game. Each challenge has two messages of the same length (1 to 64 bytes). Both challenges use the same key and the same bit. Every game draws a new key and a new bit.',
    'The same key encrypts both challenges. Can you choose the messages so that the two worlds give different results? What success rate do you expect?',
    {
      source: REUSE_ATTACK,
      pythonSource: PYTHON_REUSE_ATTACK,
      title: 'Make the two worlds differ in whether two ciphertexts match',
      prediction: 'Success exactly 1, signed advantage exactly 1. When b = 0, both challenges encrypt x, so c1 = c2. When b = 1, the second challenge encrypts y, which differs from x, so c1 ≠ c2.',
      explanation: 'With one key used twice, c1 ⊕ c2 is the XOR of the two messages: the key cancels out. Panel 3 above, “Two-time pad”, uses the same fact for crib dragging. The perfect pad differs: it allows one challenge for each key. With a new key for every message, c1 ⊕ c2 would be random.',
    },
  ),
];

export function mountEavChallenge(parent: HTMLElement): void {
  const panel = parent.querySelector<HTMLElement>('#challenge');
  if (!panel) throw new Error('The Challenge section is missing.');
  mountStudentWorkspace(panel, {
    exercises: eavExercises,
    kind: 'Distinguish',
    level: 'Intermediate',
    goal: 'Write a Python eavesdropper: send two messages, get the encryption of one of them, and decide which one it was.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro: 'Each game hides a bit and encrypts one of your two messages with a one-time pad. A program that only guesses is right in half of the games. Find out when a program can do better: with a perfect pad, with a biased pad, and with a pad that is used twice. A batch of games gives a measurement, not a proof.',
    rules: 'In each game the lab draws a fair hidden bit b (0 or 1) and a secret key. Your program calls oracle.challenge({"m0": m0, "m1": m1}) and gets back the encryption of m0 if b = 0, or of m1 if b = 1. Your program returns its guess for b and wins the game when the guess is right. A wrong message, one challenge too many, no answer, an error, or more than 4 seconds for one game stops the batch; that game is not counted as a loss.',
    worlds: [
      { label: 'b = 0', title: 'm0 is encrypted', description: 'You get back m0 ⊕ key (XOR with the key).' },
      { label: 'b = 1', title: 'm1 is encrypted', description: 'You get back m1 ⊕ key (XOR with the key).' },
    ],
    runtimeHint: 'Every game has a new hidden bit and a new key, and your program starts again with fresh variables. One game may take at most 4 seconds. After a timeout, the next run starts a new Python.',
    traceHint: 'The record shows only your messages and the ciphertexts that you got back. The hidden bit is shown after your program has returned its guess. The key is never shown.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Before you run anything, write down the best success rate that any program can reach against the perfect pad, and why.',
        'Run the bit-counting program from “Show solution” against the perfect pad, then against the biased pad. Explain the difference in one sentence about the key.',
        'Work out the exact advantage of the one-byte version against the biased pad. Then compare it with a batch of a few hundred games.',
        'Win against the reused pad with two challenges. Explain why this is the same failure as in Panel 3, “Two-time pad”.',
      ],
      handIn: 'Hand in your programs, your predictions, the exported JSON file, and one paragraph on why a sample of games can never prove perfect secrecy.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-otp-vault/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 100,
    maxTrials: 1000,
    pythonKit: { href: 'otp-vault-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'otp-vault-eavesdropper-experiment.json',
    onMount: (mounted) => {
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        if ((item.textContent ?? '').includes('oracle.lr(m0, m1)')) item.innerHTML = QUICK_REFERENCE;
      }
    },
  });
}
