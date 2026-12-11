# OTP Vault Challenge kit

This dependency-free Python 3.11+ kit mirrors the browser’s ideal, biased and
reused one-time-pad eavesdropper games.

```bash
python run_game.py starters/adversary.py --mode fresh --trials 200
python run_game.py solutions/biased_pad.py --mode biased --trials 200
python run_game.py solutions/reused_pad.py --mode reused --trials 200
python -m unittest discover -s tests
```

Write `def adversary(oracle) -> int:`. Call
`oracle.challenge({"m0": message0, "m1": message1})` with equal-length byte
strings from 1 through 64 bytes. Return integer `0` or `1`. The fresh and biased
modes allow one query; reused mode allows two. Every game samples a fresh fair
bit and fresh pad state. Errors are sticky and invalidate the game.

The ideal pad gives every adversary success exactly 1/2. The checked-in
16-byte biased-pad program predicts success `1 − 6.948626 × 10^-10`; the
reused-pad equality test predicts success 1. A finite run illustrates those
quantities but cannot prove the ideal-pad theorem.

The helpers `hex`, `bytes`, `xor`, `blocks`, `concat`, `equal`, `complement`,
and `fill` are in scope (`bytes` is Python’s built-in constructor). The kit
never writes pads, hidden bits, randomness or secret-bearing results to links or
persistent storage.
