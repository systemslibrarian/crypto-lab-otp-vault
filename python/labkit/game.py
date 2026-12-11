"""Native challenger matching OTP Vault's browser experiment semantics."""

import secrets


MAX_MESSAGE_BYTES = 64
CHALLENGES = {"fresh": 1, "biased": 1, "reused": 2}
BIAS_THRESHOLD = 64


class GameError(Exception):
    """Fail-closed game or student-program error."""


def _as_message(value, name):
    if not isinstance(value, (bytes, bytearray, memoryview)):
        raise GameError(f"{name} must be bytes.")
    message = bytes(value)
    if not 1 <= len(message) <= MAX_MESSAGE_BYTES:
        raise GameError(f"{name} must have 1 to {MAX_MESSAGE_BYTES} bytes.")
    return message


def _pair(value):
    if type(value) is not dict or set(value) != {"m0", "m1"}:
        raise GameError('challenge expects {"m0": bytes, "m1": bytes}.')
    m0 = _as_message(value["m0"], "m0")
    m1 = _as_message(value["m1"], "m1")
    if len(m0) != len(m1):
        raise GameError("m0 and m1 must have the same length.")
    return m0, m1


class EavGame:
    """One fresh fair-bit game; hidden state never leaves this object."""

    def __init__(self, mode="fresh", random_bytes=secrets.token_bytes):
        if mode not in CHALLENGES:
            raise GameError("Unknown pad.")
        self._mode = mode
        self._bit = random_bytes(1)[0] & 1
        if mode == "biased":
            draws = random_bytes(8 * MAX_MESSAGE_BYTES)
            if len(draws) != 8 * MAX_MESSAGE_BYTES:
                raise GameError("Random source returned an invalid byte string.")
            key = bytearray(MAX_MESSAGE_BYTES)
            for index, draw in enumerate(draws):
                if draw < BIAS_THRESHOLD:
                    key[index >> 3] |= 0x80 >> (index & 7)
            self._key = key
        else:
            key = random_bytes(MAX_MESSAGE_BYTES)
            if len(key) != MAX_MESSAGE_BYTES:
                raise GameError("Random source returned an invalid byte string.")
            self._key = bytearray(key)
        self._used = 0
        self._closed = False
        self._failure = None

    def _available(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError("This game is already closed.")

    def _fail(self, cause):
        if self._failure is None:
            self._failure = cause if isinstance(cause, GameError) else GameError(str(cause))
        raise self._failure

    def challenge(self, value):
        try:
            self._available()
            m0, m1 = _pair(value)
            limit = CHALLENGES[self._mode]
            if self._used >= limit:
                noun = "challenge" if limit == 1 else "challenges"
                raise GameError(f"This game allows {limit} {noun}.")
            self._used += 1
            message = m1 if self._bit == 1 else m0
            return bytes(byte ^ self._key[index] for index, byte in enumerate(message))
        except Exception as cause:
            self._fail(cause)

    def finish(self, guess):
        try:
            self._available()
            if type(guess) is not int or guess not in (0, 1):
                raise GameError("adversary(oracle) must return the number 0 or 1.")
            self._closed = True
            self._key[:] = bytes(len(self._key))
            return guess == self._bit
        except Exception as cause:
            self._fail(cause)
