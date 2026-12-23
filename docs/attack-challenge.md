# Challenge: tell which message was encrypted

Worksheet for instructors and students. The **Challenge** section at the end of
the live lab runs student-written Python in the shared Crypto Lab runner,
pinned to immutable release `2026.12.10.1`.

## The game

This lab adapts `PrivKᵉᵃᵛ` from Katz and Lindell, *Introduction to Modern
Cryptography*, revised third edition, Definition 2.6.

1. The challenger draws a fair bit `b` and a pad (the key).
2. `adversary(oracle)` calls `oracle.challenge({"m0": m0, "m1": m1})` with two
   byte strings of the same length.
3. The oracle returns `m_b XOR pad`, and the adversary returns its guess for `b`
   (the integer 0 or 1). It wins when the guess is right.

Perfect secrecy is equivalent to every adversary winning with probability
exactly 1/2 (Lemma 2.7). The page reports success, the signed normalized
advantage `2p − 1`, and a Wilson interval from that run.

| Exercise | Pad | Queries per game |
|---|---|---:|
| Perfect pad | uniform, independent and used once | 1 |
| Biased pad | each pad bit is independently 1 with probability 1/4 | 1 |
| Reused pad | one uniform pad for both queries | 2 |

Each game samples a new hidden bit and a new pad. Messages contain 1 to 64
bytes and must have the same length. Invalid input, an extra query, a Python
exception, a game longer than 4 seconds, a missing answer or a return value
other than 0 or 1 (`True` and `False` count as 1 and 0) stops the batch
instead of being counted as a loss.

## Python entry point

```python
def adversary(oracle) -> int:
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
```

The helpers `hex`, `xor`, `blocks`, `concat`, `equal`, `complement` and `fill`
are in scope, next to Python's own `bytes`. The browser runs Python in a
separate worker, and the game stays on the page: the program never sees the
key or the bit. A time limit of 4 seconds per game stops an endless loop, and a
later run starts a new worker. Shared links contain only the source code and
never run it by themselves.

The take-home kit (`python/`, also downloadable from the panel) plays the same
games with `python run_game.py <program> --mode fresh|biased|reused`. It runs
the program in a separate Python process that gets only `oracle.challenge`,
with the same limits, the same refusal texts and the same 4-second limit as
the page.

## Predictions derived before implementation

| Program | Pad | Predicted success | Signed advantage |
|---|---|---:|---:|
| any program | perfect | exactly 1/2 | 0 |
| count bits in 16 zero bytes versus 16 `ff` bytes, threshold 64 | biased | `1 − 6.948626 × 10⁻¹⁰` | approximately 1 |
| count bits in one zero byte versus one `ff` byte, threshold 4 | biased | `3807/4096` | `1759/2048` |
| one-bit version | biased | `3/4` | `1/2` |
| query `(x,x)`, then `(x,y)`, and compare ciphertexts | reused | exactly 1 | 1 |
| control: query `(x,y)` twice, and compare ciphertexts | reused | exactly 1/2 | 0 |

The biased-pad values are exact binomial calculations. In the 16-byte case an
error requires at least 64 of 128 independent pad bits to be 1, against an
expected 32. The reused-pad equality test is the two-query failure captured by
Katz–Lindell Definition 3.18 and Proposition 3.19; this lab permits sequential
queries rather than presenting the textbook list syntax.

## Independent controls and checks

`src/otp/eav-challenge.test.ts` checks the XOR equation, the biased-bit
threshold and bit order, pad reuse, the query limits, every message rule with
its exact text, fatal errors, fresh keys and bits in every game, the outcome
texts and the post-game record, equal observations in both worlds, and the
independently derived predictions, including the reused-pad control.
`python/tests/test_kit.py` repeats the same contract for the kit and also
checks that the program cannot reach the game. Browser and Python
implementations independently reproduce `python/fixtures/vectors.json`, and
both read their refusal texts from `python/fixtures/messages.json`.

The acceptance suite also covers actual edits retiring a result, no-op events
preserving it, deliberate reruns receiving fresh run identifiers, duplicate
active submissions being ignored, runtime-load failure, Python exceptions,
wrong return types, timeout and recovery, and oversized share code. Source
mutations must change the production bundle and fail a named owning assertion
before exact restoration.

## What a sample cannot show

A finite batch against the perfect pad scatters around zero advantage. No batch,
however large, proves perfect secrecy. Shannon’s theorem supplies that result
under its secret, independent, uniform, one-use and fixed-length assumptions.
The biased-pad measurement concerns this one independent one-quarter-bit source;
it is not a claim that every imperfect source behaves the same way.

## Further reading

- **Printing-telegraph cipher system.** G. S. Vernam, “Cipher Printing Telegraph Systems: For Secret Wire and Radio Telegraphic Communications,” *Journal of the A.I.E.E.*, vol. 45, no. 2, 1926, pp. 109–115. [doi:10.1109/jaiee.1926.6534724](https://doi.org/10.1109/jaiee.1926.6534724).
- **Ideal one-use pad and fixed-length key-space bound.** C. E. Shannon, “Communication Theory of Secrecy Systems*,” *Bell System Technical Journal*, vol. 28, no. 4, 1949, pp. 656–715. [doi:10.1002/j.1538-7305.1949.tb00928.x](https://doi.org/10.1002/j.1538-7305.1949.tb00928.x).
- **Secrecy does not supply integrity.** Akinori Kawachi, Christopher Portmann and Keisuke Tanaka, “Characterization of the Relations between Information-Theoretic Non-malleability, Secrecy, and Authenticity,” *Information Theoretic Security*, 2011, pp. 6–24. [doi:10.1007/978-3-642-20728-0_2](https://doi.org/10.1007/978-3-642-20728-0_2).
- **One-use and repeated-use definitions.** Junji Shikata, “Formalization of Information-Theoretic Security for Encryption and Key Agreement, Revisited,” *Cryptology ePrint Archive*, Report 2012/383, revised 2012. [Official source (no DOI)](https://eprint.iacr.org/2012/383).
- **Scope of imperfect randomness.** Yevgeniy Dodis and Yanqing Yao, “Privacy with Imperfect Randomness,” *Advances in Cryptology – CRYPTO 2015*, 2015, pp. 463–482. [doi:10.1007/978-3-662-48000-7_23](https://doi.org/10.1007/978-3-662-48000-7_23).
- **Automated two-time-pad cryptanalysis.** Joshua Mason, Kathryn Watkins, Jason Eisner and Adam Stubblefield, “A Natural Language Approach to Automated Cryptanalysis of Two-time Pads,” *Proceedings of the 13th ACM Conference on Computer and Communications Security (CCS ’06)*, 2006, pp. 235–244. [doi:10.1145/1180405.1180435](https://doi.org/10.1145/1180405.1180435).
- **Forced nonce reuse in WPA2.** Mathy Vanhoef and Frank Piessens, “Key Reinstallation Attacks: Forcing Nonce Reuse in WPA2,” *Proceedings of the 2017 ACM SIGSAC Conference on Computer and Communications Security (CCS ’17)*, 2017, pp. 1313–1328. [doi:10.1145/3133956.3134027](https://doi.org/10.1145/3133956.3134027).
