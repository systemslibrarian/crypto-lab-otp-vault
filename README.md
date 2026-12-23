# crypto-lab-otp-vault

## What It Is

This is an interactive demonstration of the **one-time pad (OTP)** and the **two-time-pad
(key-reuse) attack**. The one-time pad encrypts a message by XOR-ing its bytes with a
secret, uniformly sampled key independent of the message, the same byte length as the message, and used exactly once; decryption is the same
XOR, since XOR is its own inverse. It solves the problem of confidentiality with the
strongest possible guarantee — Shannon's *perfect secrecy*, meaning a ciphertext reveals
nothing about its plaintext beyond length. The security model is symmetric (one shared
secret key) and information-theoretic, not computational: it assumes nothing about an
attacker's computing power. Its fatal practical weakness, shown here in full, is that the
guarantee collapses the instant a key is reused, the key must be as long as the message,
and it must be exchanged securely in advance.

Panel 2b shows why the key space must be at least as large as the message space
(Katz–Lindell Theorem 2.11), exact indistinguishability games, and Shannon's
characterisation of perfect secrecy (Theorem 2.12). Under a uniform message
distribution, shortened repeating-key XOR can produce uniformly distributed
ciphertexts while ruling out most messages.
Its new **prior/posterior comparison** makes the definition concrete when some
messages are more likely than others: a fresh, independent, uniform one-time pad
leaves those prior odds unchanged after observing a ciphertext. A biased fresh
pad changes the odds; reusing a pad after a known first plaintext/ciphertext pair
reveals the pad and pins down a second message. These are separate two-bit toy
models with exact probabilities, not claims that a fresh uniform pad leaks the
prior or that an unobserved first plaintext would reveal its key.

The final **Challenge** lets students write the eavesdropper in Python, run it
against ideal, biased and reused pads, and compare each measured result with an
independently derived prediction.

## When to Use It

- **Theoretical baseline / teaching.** The OTP is the reference point for what "perfect
  secrecy" means — a useful baseline for comparing security definitions and
  building intuition.
- **Ultra-high-value, low-volume channels with pre-shared key material.** When two parties
  can securely exchange truly random key material in advance (historically, diplomatic and
  intelligence links), the OTP offers provable secrecy no computer can break.
- **Reasoning about stream ciphers.** ChaCha20, AES-CTR, and AES-GCM are "OTP with a
  generated keystream," so understanding OTP key reuse directly explains why nonce reuse in
  those ciphers is catastrophic.
- **Do NOT use it for general-purpose encryption.** The key must be as long as the message,
  never reused, and securely distributed — impractical for most real systems, and it
  provides no integrity/authentication, so use a modern AEAD cipher instead.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-otp-vault](https://systemslibrarian.github.io/crypto-lab-otp-vault/)**

Encrypt and decrypt a message byte-by-byte with a freshly generated random key; type any
target plaintext to see a valid key derived for a fixed ciphertext (the perfect-secrecy
"aha"); then flip the **key-reuse toggle** and use the **crib-dragging** interface — slide a
guessed word across `C1 ⊕ C2` and pin confirmed cribs — to peel two key-reused messages
apart at once. Further panels recreate the same break from a reused stream-cipher nonce and
let you import two ciphertexts (or load built-in challenges) and attack them yourself. All
XOR is computed over real bytes in your browser; keys come from `crypto.getRandomValues` and
are never stored or sent. Web Crypto provides cryptographically strong demonstration bytes.
Perfect secrecy is the theorem for an ideal independent, uniform secret pad.

In **Panel 2b, section D**, edit four positive message-prior weights and the
observed two-bit ciphertext. A table compares the prior with three exact
posteriors: independent uniform pad weights `(1,1,1,1)`, independent biased pad
weights `(4,1,1,1)`, and reuse after a known first pair `P₁=0, C₁=0`, which
reveals `K=0`. For the default prior `(8,4,2,1)` and observation `C₂=0`,
the fresh uniform posterior remains `(8,4,2,1)/15`, the biased posterior is
`(32,4,2,1)/39`, and the known-pad reuse posterior is `(1,0,0,0)`.
This extends the conditional-probability treatment in [Boneh and Shoup,
*A Graduate Course in Applied Cryptography*, version 0.6 (January 2023),
§2.1.2](https://crypto.stanford.edu/~dabo/cryptobook/BonehShoup_0_6.pdf).
The biased and reused pad cases are this lab's own examples.

## Exhibits

1. **Encrypt and decrypt.** XOR UTF-8 bytes with a same-length demonstration pad and verify exact recovery.
2. **Perfect secrecy.** Derive the one pad that maps a fixed ciphertext to each same-length candidate plaintext.
3. **Limits and priors.** Exhaust tiny key/message spaces and compare prior and posterior distributions exactly.
4. **Two-time pad.** Reuse a pad, cancel it by XORing ciphertexts, and crib-drag both messages.
5. **Keystream reuse.** Repeat the same structural failure with a stream-cipher stand-in.
6. **Import workbench.** Parse and compare supplied ciphertext pairs without hiding invalid input.
7. **Challenge.** Write `def adversary(oracle) -> int:` in Python and measure three eavesdropper games.

## What Can Go Wrong

- Key reuse (the two-time pad): XOR of two ciphertexts equals XOR of the two plaintexts, and crib dragging then peels both messages apart — the perfect-secrecy guarantee is gone instantly.
- Non-random or short keys — reusing a passphrase, or treating PRNG output as a true pad — break the information-theoretic guarantee.
- A biased key distribution can change the posterior odds even with one use. A nonuniform *message* distribution alone does not do so under a fresh independent uniform pad: perfect secrecy preserves the prior, rather than making all messages equally likely.
- The same nonce-reuse failure carries directly into stream ciphers (ChaCha20, AES-CTR/GCM), which are an OTP over a generated keystream.
- No integrity or authentication: an attacker who knows part of the plaintext can flip ciphertext bits to make controlled, undetected changes.
- Key distribution and storage are the practical killers — the key must be as long as the message, exchanged securely in advance, and destroyed after one use.

## Real-World Usage

- Historically used for the highest-value diplomatic and intelligence links, including one-time-pad systems and the Moscow–Washington hotline.
- A reference example of perfect secrecy; the addition-mod-4 preset also achieves it.
- Understanding OTP key reuse directly explains nonce-reuse disasters in modern stream ciphers and AEAD.
- Crib dragging and key-reuse analysis remain practical cryptanalysis techniques against misused keystream ciphers.

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-otp-vault
cd crypto-lab-otp-vault
npm install
npm run dev
```

### Build & Verify

Run `npm test` for the arithmetic and source-data checks, `npm run test:python`
for the native Python kit contract, `npm run test:a11y`
for the production browser and accessibility gate, `npm run test:mutations`
for the existing claim mutations, and `npm run test:student-mutations` for the
Challenge game/scorer mutations (from a clean committed baseline).

The current baseline is 99 unit tests, 24 native Python kit tests, 8 workflow-control
tests, 43 production browser tests, 9 existing claim mutations, and 25 Challenge
game/checker mutations. The production build is `tsc --noEmit && vite build`.

## Related Demos

- [crypto-lab-chacha20-stream](https://systemslibrarian.github.io/crypto-lab-chacha20-stream/) — a real stream cipher and the nonce-reuse failure that mirrors two-time-pad.
- [crypto-lab-nonce-guard](https://systemslibrarian.github.io/crypto-lab-nonce-guard/) — AES-GCM nonce reuse and the SIV construction that defends against it.
- [crypto-lab-poly1305-mac](https://systemslibrarian.github.io/crypto-lab-poly1305-mac/) — the key-reuse attack on a polynomial MAC.
- [crypto-lab-vigenere-break](https://systemslibrarian.github.io/crypto-lab-vigenere-break/) — classical crib and frequency analysis, the ancestor of crib dragging.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Challenge

Students write the eavesdropper themselves in Python: a program that picks two
messages, receives the encryption of one of them, and guesses which. It runs in
the shared Crypto Lab student runner, pinned to release `2026.12.10.1` at commit
`b70969fc88ded0ca8c983a9d1874f720072fbbd8`, against three pads.

The program `def adversary(oracle) -> int:` calls
`oracle.challenge({"m0": m0, "m1": m1})` with two messages of the same length
(1 to 64 bytes) and gets back `m_b XOR key` for a hidden fair bit `b`. It
returns its guess for `b` and wins the game when the guess is right. A wrong
message, an extra challenge, an error or a game longer than 4 seconds stops the
batch and is never counted as a loss.

- **A perfect pad.** A uniform key, one challenge. Every program's success is
  exactly 1/2.
- **A biased pad.** Each key bit is 1 with probability 1/4, one challenge.
  Counting the 1 bits of the ciphertext of 16 zero bytes against 16 bytes of
  0xff wins with probability 1 − 6.95 × 10⁻¹⁰; with one byte, 3807/4096.
- **A reused pad.** Two challenges under one key. Asking `(x, x)` and then
  `(x, y)` wins every game; the control, `(x, y)` twice, wins half.

The game, the exact predictions and the checker's 25 tested mutations are in
[docs/attack-challenge.md](docs/attack-challenge.md).

The panel links a downloadable `python/` kit containing `oracle.py`,
`run_game.py`, the page's starter and worked solutions, fixtures that the page
and the kit both reproduce, and tests. `run_game.py` runs the program in a
separate Python process that gets only `oracle.challenge`, with the page's
rules, limits, refusal texts, 4-second time limit, success rate, signed
advantage and Wilson interval.

## Primary Sources

- **Panels 1–2, limits, and the ideal-pad Challenge.** C. E. Shannon, “Communication Theory of Secrecy Systems*,” *Bell System Technical Journal*, vol. 28, no. 4, 1949, pp. 656–715. [doi:10.1002/j.1538-7305.1949.tb00928.x](https://doi.org/10.1002/j.1538-7305.1949.tb00928.x).
- **Panel 1 integrity boundary.** Akinori Kawachi, Christopher Portmann and Keisuke Tanaka, “Characterization of the Relations between Information-Theoretic Non-malleability, Secrecy, and Authenticity,” *Information Theoretic Security*, 2011, pp. 6–24. [doi:10.1007/978-3-642-20728-0_2](https://doi.org/10.1007/978-3-642-20728-0_2).
- **Limits, two-time pad, and the reused-pad Challenge.** Junji Shikata, “Formalization of Information-Theoretic Security for Encryption and Key Agreement, Revisited,” *Cryptology ePrint Archive*, Report 2012/383, revised 2012. [Official source (no DOI)](https://eprint.iacr.org/2012/383).
- **Prior comparison and biased-pad Challenge scope.** Yevgeniy Dodis and Yanqing Yao, “Privacy with Imperfect Randomness,” *Advances in Cryptology – CRYPTO 2015*, 2015, pp. 463–482. [doi:10.1007/978-3-662-48000-7_23](https://doi.org/10.1007/978-3-662-48000-7_23).
