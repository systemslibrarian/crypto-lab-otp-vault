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
game/checker mutations. The production build is
`npm run reading:check && tsc --noEmit && vite build`.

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

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Panel 1 · Encrypt and decrypt.** G. S. Vernam, “Cipher Printing Telegraph Systems: For Secret Wire and Radio Telegraphic Communications,” Journal of the A.I.E.E., vol. 45, no. 2, 1926, pp. 109–115. [doi:10.1109/jaiee.1926.6534724](https://doi.org/10.1109/jaiee.1926.6534724). Panel 1 · Encrypt and decrypt: Describes the printing-telegraph cipher system built for the U.S. Army Signal Corps during the First World War, in which messages stay enciphered from sender to addressee and are deciphered automatically, and claims that a copied message cannot be read even by an enemy who knows the methods and apparatus; Panel 1 likewise keeps only the pad secret, not the method.
- **Panel 1 · Encrypt and decrypt, Panel 2 · Perfect secrecy, Panel 2b · Limits of perfect secrecy, Challenge.** C. E. Shannon, “Communication Theory of Secrecy Systems*,” Bell System Technical Journal, vol. 28, no. 4, 1949, pp. 656–715. [doi:10.1002/j.1538-7305.1949.tb00928.x](https://doi.org/10.1002/j.1538-7305.1949.tb00928.x). Panel 1 · Encrypt and decrypt: The introduction and Section 10 state the perfect-secrecy setting and its key-space requirement; the browser’s random bytes are an illustration, not a proof that its environment meets those assumptions. Panel 2 · Perfect secrecy: Section 10 gives the equal-size characterization behind the one-key-per-candidate display at a fixed message length. Panel 2b · Limits of perfect secrecy: Section 10 supplies the fixed-message-length key-space lower bound modeled by the exhaustive finite table. Challenge: The perfect-pad exercise: every program wins exactly half of the games because of the perfect-secrecy theorem, not because of a batch of games.
- **Panel 1 · Encrypt and decrypt.** Akinori Kawachi, Christopher Portmann and Keisuke Tanaka, “Characterization of the Relations between Information-Theoretic Non-malleability, Secrecy, and Authenticity,” Information Theoretic Security, 2011, pp. 6–24. [doi:10.1007/978-3-642-20728-0_2](https://doi.org/10.1007/978-3-642-20728-0_2). Panel 1 · Encrypt and decrypt: The introduction’s bit-flip example shows why perfect secrecy alone does not provide ciphertext integrity.
- **Panel 2b · Limits of perfect secrecy, Panel 3 · Two-time pad, Challenge.** Junji Shikata, “Formalization of Information-Theoretic Security for Encryption and Key Agreement, Revisited,” Cryptology ePrint Archive, Report 2012/383, revised 2012. [Official source (no DOI)](https://eprint.iacr.org/2012/383). Panel 2b · Limits of perfect secrecy: Sections 3.1–3.4 distinguish exact one-use secrecy over all allowed message distributions from repeated-use security. Panel 3 · Two-time pad: Section 3.4 explains why a one-use statement does not automatically cover repeated encryption under one key. Challenge: The reused-pad exercise leaves the one-use setting on purpose: two challenges under one key.
- **Panel 2b · Prior and posterior, Challenge.** Yevgeniy Dodis and Yanqing Yao, “Privacy with Imperfect Randomness,” Advances in Cryptology – CRYPTO 2015, 2015, pp. 463–482. [doi:10.1007/978-3-662-48000-7_23](https://doi.org/10.1007/978-3-662-48000-7_23). Panel 2b · Prior and posterior: The introduction and Section 3.1 frame privacy with imperfect sources; this lab’s independent one-quarter-bit posterior is a specific exact example, not a theorem about every weak source. Challenge: The biased-pad exercise uses one weak key only: independent key bits that are 1 with probability one quarter. Its predictions are worked out for that key alone.
- **Panel 3 · Two-time pad, Panel 4 · Keystream reuse.** Joshua Mason, Kathryn Watkins, Jason Eisner and Adam Stubblefield, “A Natural Language Approach to Automated Cryptanalysis of Two-time Pads,” Proceedings of the 13th ACM Conference on Computer and Communications Security (CCS ’06), 2006, pp. 235–244. [doi:10.1145/1180405.1180435](https://doi.org/10.1145/1180405.1180435). Panel 3 · Two-time pad: Where crib dragging needs guessed words, this attack recovers messages encrypted under one reused pad automatically, knowing only the type of each message (for example an English HTML page), with a statistical language model and dynamic programming, at up to 99% accuracy on realistic data. Panel 4 · Keystream reuse: The paper treats keystream reuse in stream ciphers as the same problem and uses its tool to recover documents encrypted by Microsoft Word 2002.
- **Panel 4 · Keystream reuse.** Mathy Vanhoef and Frank Piessens, “Key Reinstallation Attacks: Forcing Nonce Reuse in WPA2,” Proceedings of the 2017 ACM SIGSAC Conference on Computer and Communications Security (CCS ’17), 2017, pp. 1313–1328. [doi:10.1145/3133956.3134027](https://doi.org/10.1145/3133956.3134027). Panel 4 · Keystream reuse: Replayed Wi-Fi handshake messages trick a victim into reinstalling a key already in use, which resets its transmit nonce to the initial value; packets can then be replayed and decrypted, and under WPA-TKIP and GCMP also forged. It is a forced nonce reuse in a deployed protocol, the failure this panel shows with a reused stream-cipher nonce.

<!-- END GENERATED FURTHER READING -->

The list lives in `src/reading.json` and is written here and into the page by
`npm run reading:write`; `docs/doi-verification.json` holds one bibliographic
record per DOI.

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [ChaCha20 Stream](https://systemslibrarian.github.io/crypto-lab-chacha20-stream/)
- [Nonce Guard](https://systemslibrarian.github.io/crypto-lab-nonce-guard/)
- [Poly1305 MAC](https://systemslibrarian.github.io/crypto-lab-poly1305-mac/)
- [Vigenère Break](https://systemslibrarian.github.io/crypto-lab-vigenere-break/)

<!-- END GENERATED RELATED DEMOS -->
