# OTP Vault Challenge: take-home Python kit

This kit plays the same games as the Challenge on the page, on your own
computer. You need Python 3.10 or newer. It uses only the standard library.

## Start here

```bash
python run_game.py starters/adversary.py
python run_game.py solutions/biased_pad.py --mode biased
python run_game.py solutions/reused_pad.py --mode reused
python -m unittest discover -s tests
```

`run_game.py` plays 100 fresh games (choose another number with `--trials`,
from 1 to 10,000). With 20 games or fewer it prints every game.

## The game

In each game, the lab draws a fair hidden bit `b` (0 or 1) and a secret key.
Your program calls `oracle.challenge({"m0": m0, "m1": m1})` with two messages
and gets back the encryption of one of them:

- if `b = 0`, it gets `m0 XOR key`;
- if `b = 1`, it gets `m1 XOR key`.

Write one function:

```python
def adversary(oracle) -> int:
    ...
    return 0  # 0 = m0 was encrypted, 1 = m1 was encrypted
```

You win a game when your answer equals the hidden bit. A program that only
guesses wins half of the games.

## The three pads

| On the page | In the kit | The key | Challenges per game |
| --- | --- | --- | ---: |
| Perfect pad | `--mode fresh` (the default) | each key bit is 1 with probability 1/2 | 1 |
| Biased pad | `--mode biased` | each key bit is 1 with probability 1/4, independently | 1 |
| Reused pad | `--mode reused` | each key bit is 1 with probability 1/2; the same key encrypts both challenges | 2 |

Every game draws a new key and a new bit. Against the perfect pad, every
program wins exactly half of the games on average: no program can do better.

## Rules

- `oracle.challenge(...)` takes one dictionary with exactly the keys `"m0"`
  and `"m1"`. Both messages are `bytes` (a `bytearray` works too), 1 to 64
  bytes long, and of the same length. It returns `bytes` of that length.
- One challenge per game for the perfect and the biased pad, two for the
  reused pad.
- One game may take at most 4 seconds.
- Return exactly `0` or `1`. `True` and `False` count as `1` and `0`, as on
  the page.
- The oracle has no other method. You never see the key or the bit.
- The first broken rule (a wrong message, one challenge too many, an error, a
  wrong answer, a timeout) ends the game and the whole batch, even when your
  program catches the error. Such a game is never counted as a loss.

These helpers are already in scope, as on the page: `hex`, `xor`, `blocks`,
`concat`, `equal`, `complement`, `fill`. Python's own `bytes(16)`,
`bytes.fromhex(...)` and `.hex()` work too. `print(...)` writes to your
terminal.

## What `run_game.py` reports

The same numbers as the page: wins, the success rate, the signed advantage
`2 x success - 1` with its Wilson 95% interval, how often you guessed 0 and 1
in each world, and the signed conditional gap
`P(guess 1 | bit 1) - P(guess 1 | bit 0)`. A batch of games is a
measurement, not a proof.

## What is in the kit

- `starters/adversary.py`: the starter from the page. It always answers 0.
- `solutions/biased_pad.py`: the worked solution for the biased pad (count the
  1 bits). Run it against the perfect pad too.
- `solutions/reused_pad.py`: the worked solution for the reused pad.
- `run_game.py`: plays the games. Your program runs in a separate Python
  process, as on the page, where it runs in a separate worker. The key and the
  hidden bit stay in the process of `run_game.py`.
- `oracle.py` and `labkit/game.py`: the game. `labkit/helpers.py`: the helpers.
- `fixtures/vectors.json`: fixed games that the page and the kit both
  reproduce. `fixtures/messages.json`: the refusal texts of both.
- `tests/test_kit.py`: tests of the rules, the limits, the refusals and
  `run_game.py`.
