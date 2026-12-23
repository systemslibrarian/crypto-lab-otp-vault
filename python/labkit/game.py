"""The eavesdropper game of this lab, for the take-home kit.

The page plays the same game in the browser (src/otp/eav-challenge.ts). Both
draw the hidden bit first, then the key material, with the same rules, the
same limits, the same checks in the same order and the same refusal texts
(fixtures/messages.json holds them once; both test suites read it).

Your program never gets this object: run_game.py keeps it in its own process
and gives your program an oracle with one method, challenge.
"""

import secrets


MAX_MESSAGE_BYTES = 64
CHALLENGES = {"fresh": 1, "biased": 1, "reused": 2}
EXERCISES = tuple(CHALLENGES)
# A biased key bit is 1 when a random byte is below 64: probability 64/256 = 1/4.
BIAS_THRESHOLD = 64

# The same words as the page; fixtures/messages.json holds both.
NOT_PAIR = 'challenge expects one dictionary with two messages: {"m0": bytes, "m1": bytes}.'
NOT_BYTES = "{name} must be bytes (a Uint8Array in JavaScript)."
LENGTH = "{name} must have 1 to 64 bytes."
SAME_LENGTH = "m0 and m1 must have the same length."
LIMIT = {1: "This game allows 1 challenge.", 2: "This game allows 2 challenges."}
ANSWER = "Return exactly 0 (m0 was encrypted) or 1 (m1 was encrypted)."
CLOSED = "This game is already closed."


class GameError(Exception):
    """The program broke a rule of the game. The game ends as an error, never as a win or a loss."""


class Outcome:
    """The result of one finished game, as the page shows it."""

    def __init__(self, won, bit, guess, queries, record):
        self.won = won
        self.bit = bit
        self.guess = guess
        self.queries = queries
        self.record = record
        self.title = "Correct guess" if won else "Incorrect guess"
        self.detail = f"Your guess was {guess}; the challenger encrypted m{bit}."


def _message(value, name):
    if not isinstance(value, (bytes, bytearray, memoryview)):
        raise GameError(NOT_BYTES.format(name=name))
    data = bytes(value)
    if not 1 <= len(data) <= MAX_MESSAGE_BYTES:
        raise GameError(LENGTH.format(name=name))
    return data


def message_pair(value):
    """Check one challenge in the same order as the page: the dictionary, m0, m1, then the lengths."""
    if not isinstance(value, dict) or len(value) != 2 or set(value) != {"m0", "m1"}:
        raise GameError(NOT_PAIR)
    m0 = _message(value["m0"], "m0")
    m1 = _message(value["m1"], "m1")
    if len(m0) != len(m1):
        raise GameError(SAME_LENGTH)
    return m0, m1


class EavGame:
    """One game: a fresh fair bit and a fresh key (for 'biased', a key whose bits are 1 with probability 1/4)."""

    def __init__(self, mode="fresh", random_bytes=secrets.token_bytes):
        if mode not in CHALLENGES:
            raise GameError("Unknown pad.")
        self._mode = mode
        self._random_bytes = random_bytes
        self._bit = self._draw(1)[0] & 1
        # One key for the whole game, made at the largest length and cut to each
        # message. For 'reused' the same key encrypts both challenges.
        if mode == "biased":
            draws = self._draw(8 * MAX_MESSAGE_BYTES)
            key = bytearray(MAX_MESSAGE_BYTES)
            for index, draw in enumerate(draws):
                if draw < BIAS_THRESHOLD:
                    key[index >> 3] |= 0x80 >> (index & 7)
            self._key = key
        else:
            self._key = bytearray(self._draw(MAX_MESSAGE_BYTES))
        self._used = 0
        self._transcript = []
        self._closed = False
        self._failure = None

    def _draw(self, size):
        value = self._random_bytes(size)
        if not isinstance(value, bytes) or len(value) != size:
            raise GameError("Random source returned an invalid byte string.")
        return value

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError(CLOSED)

    def _fail(self, cause):
        if self._failure is None:
            self._failure = cause if isinstance(cause, GameError) else GameError(str(cause))
        raise self._failure

    def challenge(self, value):
        """Return m_b XOR key, where b is the hidden bit."""
        self._check_open()
        try:
            m0, m1 = message_pair(value)
            limit = CHALLENGES[self._mode]
            if self._used >= limit:
                raise GameError(LIMIT[limit])
            self._used += 1
        except Exception as cause:  # the first broken rule ends the game
            self._fail(cause)
        # Both messages are encrypted in both worlds; only the returned one depends on the bit.
        c0 = bytes(byte ^ self._key[index] for index, byte in enumerate(m0))
        c1 = bytes(byte ^ self._key[index] for index, byte in enumerate(m1))
        reply = c1 if self._bit == 1 else c0
        self._transcript.append({"method": "challenge", "input": f"m0={m0.hex()} m1={m1.hex()}", "output": reply.hex()})
        return reply

    def finish(self, guess):
        """Score the guess. run_game.py has already turned True and False into 1 and 0, as the page does."""
        self._check_open()
        if type(guess) is not int or guess not in (0, 1):
            self._fail(GameError(ANSWER))
        self._closed = True
        self._key[:] = bytes(len(self._key))
        return Outcome(guess == self._bit, self._bit, guess, list(self._transcript),
                       {"pad": self._mode, "challenges": self._used})
