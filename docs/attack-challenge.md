# Attack Challenge: tell which message was encrypted

Worksheet for instructors and students. The challenge is the **Attack Challenge**
section at the end of the live page. It runs in the shared Crypto Lab student
runner (`crypto-lab-hidden-bit`), pinned at a reviewed commit.

## The game

PrivK^eav from Katz and Lindell, *Introduction to Modern Cryptography*, Def. 2.5.

1. The challenger draws a fair bit b and a key.
2. Your program sends two messages of equal length, { m0, m1 }.
3. The challenger returns the encryption of m_b, and your program guesses b.

Perfect secrecy is equivalent to every program winning with probability exactly
1/2 (KL Lemma 2.6). The page reports the success rate, the signed advantage
2p − 1, and a Wilson interval.

| Exercise | Pad | Challenges per game |
|---|---|---|
| Perfect pad | uniform key, used once | 1 |
| Biased pad | each key bit is 1 with probability 1/4, independently | 1 |
| Reused pad | one uniform key for both challenges (the multiple-message setting) | 2 |

## Predictions, worked out before the code

| Program | Pad | Predicted success | Advantage |
|---|---|---|---|
| any program at all | perfect | exactly 1/2 | 0 |
| bit counting: 16 zero bytes vs 16 0xff bytes, threshold 64 | biased | 1 − 6.95 × 10⁻¹⁰ | ≈ 1 |
| bit counting with 1-byte messages, threshold 4 | biased | 3807/4096 ≈ 0.9294 | 1759/2048 ≈ 0.8589 |
| (a single bit) | biased | 3/4 | 1/2 |
| two challenges (a, a) then (a, b) | reused | exactly 1 | 1 |

All figures are exact binomial calculations. In the 16-byte case, an error
needs 64 or more of the 128 key bits to be 1, against an expected 32.

## How the checker is tested

`src/otp/eav-challenge.test.ts` checks:

- **Encryption.** The returned ciphertext is m_b ⊕ k for scripted keys and bits.
- **The biased pad.** A key bit is 1 exactly when a draw falls below 64.
- **The reused pad.** It really reuses one key.
- **Game limits.** Each pad allows exactly as many challenges as the table says.
  Unequal message lengths are rejected, because a length difference would reveal b.
- **Failures.** Errors are fatal, and no answer is scored while a challenge is
  outstanding.
- **World equivalence.** Both worlds return identical representations and
  identical exact error strings.
- **Predictions.** The worked programs meet the predictions above on seeded games.

`npm run test:student-mutations` applies 12 mutations to the challenger. Each
breaks the success check, not the display, and each must be caught by its named
owning assertion. The evidence is in
`docs/evidence/student-challenge-mutations.json` and in each CI run's artifact.

## What a sample cannot show

A batch against the perfect pad scatters around zero advantage. No batch, however
large, proves perfect secrecy. The proof is Shannon's.
