"""Tests of the take-home kit: the same game, rules, refusals and results as the page.

Run them with:  python -m unittest discover -s tests
"""

import json
import math
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit import game as kit  # noqa: E402
from labkit.game import EavGame, GameError, MAX_MESSAGE_BYTES  # noqa: E402
from oracle import EXERCISES, create_game, expand_entropy, fixture_outputs  # noqa: E402

MESSAGES = json.loads((ROOT / "fixtures" / "messages.json").read_text(encoding="utf-8"))
STARTER = (ROOT / "starters" / "adversary.py").read_text(encoding="utf-8")
BIASED = (ROOT / "solutions" / "biased_pad.py").read_text(encoding="utf-8")
REUSED = (ROOT / "solutions" / "reused_pad.py").read_text(encoding="utf-8")
# The reused-pad solution without its idea: both challenges differ in the same way in both worlds.
REUSED_CONTROL = REUSED.replace("c1 = oracle.challenge(same)", "c1 = oracle.challenge(differ)")
KEY = bytes((index * 37 + 11) & 255 for index in range(MAX_MESSAGE_BYTES))
ZERO_BITS = bytes([255]) * (8 * MAX_MESSAGE_BYTES)  # biased draws that make every key bit 0


class Entropy:
    """Fixed draws in the order the game makes them: the bit byte, then the key material."""

    def __init__(self, bit, material=KEY):
        self.draws = iter([bytes([bit]), material])

    def __call__(self, size):
        value = next(self.draws)
        if len(value) != size:
            raise AssertionError(f"expected {size} entropy bytes, got {len(value)}")
        return value


def scripted(mode, bit, material=None):
    if material is None:
        material = ZERO_BITS if mode == "biased" else KEY
    return EavGame(mode, Entropy(bit, material))


def play(source, game, time_limit=run_game.TIME_LIMIT):
    with run_game.Runner(source, time_limit) as runner:
        return runner.play(game)


def stopped(source, game, time_limit=run_game.TIME_LIMIT):
    try:
        play(source, game, time_limit)
    except run_game.GameStopped as stop:
        return str(stop)
    raise AssertionError("the game should have stopped")


def program(body):
    return "def adversary(oracle) -> int:\n" + "".join(f"    {line}\n" for line in body.splitlines())


def pair(m0, m1):
    return {"m0": m0, "m1": m1}


class GameRules(unittest.TestCase):
    def test_constants_and_messages_match_the_page(self):
        self.assertEqual(EXERCISES, ("fresh", "biased", "reused"))
        self.assertEqual(kit.CHALLENGES, {"fresh": 1, "biased": 1, "reused": 2})
        self.assertEqual(MAX_MESSAGE_BYTES, 64)
        self.assertEqual(kit.BIAS_THRESHOLD, 64)
        self.assertEqual(run_game.TIME_LIMIT, 4.0)
        self.assertEqual(kit.NOT_PAIR, MESSAGES["notPair"])
        self.assertEqual(kit.NOT_BYTES, MESSAGES["notBytes"])
        self.assertEqual(kit.LENGTH, MESSAGES["length"])
        self.assertEqual(kit.SAME_LENGTH, MESSAGES["sameLength"])
        self.assertEqual(kit.LIMIT, {1: MESSAGES["limit1"], 2: MESSAGES["limit2"]})
        self.assertEqual(kit.ANSWER, MESSAGES["answer"])
        self.assertEqual(kit.CLOSED, MESSAGES["closed"])

    def test_shared_browser_python_fixtures(self):
        cases = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
        self.assertEqual(len(cases), 3)
        for case in cases:
            outputs, won = fixture_outputs(case)
            self.assertEqual([value.hex() for value in outputs], [query["ciphertext"] for query in case["queries"]], case["name"])
            self.assertEqual(won, case["won"], case["name"])

    def test_fixture_entropy_expansion_is_explicit(self):
        self.assertEqual(expand_entropy({"hex": "00ff"}), bytes.fromhex("00ff"))
        self.assertEqual(expand_entropy({"unit_hex": "3f40", "repeat": 3}), bytes.fromhex("3f403f403f40"))

    def test_challenge_returns_the_chosen_message_xor_the_key(self):
        m0, m1 = bytes([1, 2, 3, 4]), bytes([250, 251, 252, 253])
        for bit_byte, bit in ((0x10, 0), (0x11, 1)):  # the bit is the low bit of one random byte
            game = EavGame("fresh", Entropy(bit_byte))
            expected = bytes(value ^ KEY[index] for index, value in enumerate(m1 if bit else m0))
            self.assertEqual(game.challenge(pair(m0, m1)), expected)
            self.assertTrue(game.finish(bit).won)

    def test_biased_key_bits_are_one_exactly_below_64(self):
        for draw, expected in ((63, 0xFF), (64, 0x00), (0, 0xFF), (255, 0x00)):
            game = EavGame("biased", Entropy(0, bytes([draw]) * (8 * MAX_MESSAGE_BYTES)))
            self.assertEqual(game.challenge(pair(bytes(4), bytes(4))), bytes([expected]) * 4)
        # Draw i sets bit i of the key, the most significant bit of each byte first.
        draws = bytearray([255]) * (8 * MAX_MESSAGE_BYTES)
        draws[0] = 0
        draws[9] = 63
        game = EavGame("biased", Entropy(0, bytes(draws)))
        self.assertEqual(game.challenge(pair(bytes(2), bytes(2))), bytes([0x80, 0x40]))

    def test_the_reused_pad_encrypts_both_challenges_with_one_key(self):
        game = scripted("reused", 1)
        x, y = bytes([9, 9, 9]), bytes([1, 1, 1])
        first = game.challenge(pair(x, y))
        second = game.challenge(pair(x, y))
        self.assertEqual(first, second)
        self.assertEqual(first, bytes(value ^ KEY[index] for index, value in enumerate(y)))

    def test_fresh_key_and_bit_in_every_game(self):
        for mode in EXERCISES:
            games = [create_game(mode) for _ in range(40)]
            self.assertEqual(len({bytes(game._key) for game in games}), 40, mode)
            self.assertEqual({game._bit for game in games}, {0, 1}, mode)  # fails with chance 2^-39

    def test_biased_key_bits_are_one_a_quarter_of_the_time(self):
        ones = sum(bin(byte).count("1") for _ in range(50) for byte in create_game("biased")._key)
        total = 50 * 8 * MAX_MESSAGE_BYTES
        # Expected 6400 of 25600, standard deviation about 69: this band is about 7 deviations wide.
        self.assertLess(abs(ones - total / 4), 500)

    def test_challenge_limits_and_sticky_refusal(self):
        for mode, limit in (("fresh", 1), ("biased", 1), ("reused", 2)):
            game = create_game(mode)
            for _ in range(limit):
                self.assertEqual(len(game.challenge(pair(bytes(1), bytes(1)))), 1)
            message = MESSAGES[f"limit{limit}"]
            with self.assertRaises(GameError) as caught:
                game.challenge(pair(bytes(1), bytes(1)))
            self.assertEqual(str(caught.exception), message)
            with self.assertRaises(GameError) as again:
                game.finish(0)
            self.assertEqual(str(again.exception), message)

    def test_message_rules_in_the_page_order(self):
        not_pair = MESSAGES["notPair"]
        cases = [
            (None, not_pair), ([bytes(1), bytes(1)], not_pair), ([], not_pair), (bytes(2), not_pair), ("ab", not_pair),
            ({}, not_pair), ({"m0": bytes(1)}, not_pair), ({"m0": bytes(1), "m1": bytes(1), "bit": 1}, not_pair),
            ({"m0": bytes(1), "x": bytes(1)}, not_pair),
            (pair([0], [1]), "m0 must be bytes (a Uint8Array in JavaScript)."),
            (pair("a", "b"), "m0 must be bytes (a Uint8Array in JavaScript)."),
            (pair(b"a", True), "m1 must be bytes (a Uint8Array in JavaScript)."),
            (pair(b"", b""), "m0 must have 1 to 64 bytes."),
            (pair(bytes(65), bytes(65)), "m0 must have 1 to 64 bytes."),
            (pair(bytes(1), bytes(65)), "m1 must have 1 to 64 bytes."),
            (pair(bytes(65), [1]), "m0 must have 1 to 64 bytes."),
            (pair(bytes(1), bytes(2)), MESSAGES["sameLength"]),
        ]
        for value, message in cases:
            game = scripted("reused", 1)
            with self.assertRaises(GameError) as caught:
                game.challenge(value)
            self.assertEqual(str(caught.exception), message, repr(value))
            self.assertEqual(game._used, 0)
            with self.assertRaises(GameError):  # the first broken rule ends the game
                game.challenge(pair(bytes(1), bytes(1)))
            with self.assertRaises(GameError):
                game.finish(1)

    def test_one_and_sixty_four_bytes_are_allowed(self):
        game = scripted("reused", 0)
        self.assertEqual(game.challenge(pair(bytes(1), bytes(1))), KEY[:1])
        self.assertEqual(game.challenge(pair(bytearray(64), memoryview(bytes(64)))), KEY)

    def test_answers(self):
        for answer in (True, False, 2, -1, "1", None, 1.0, [1]):
            game = scripted("fresh", 1)
            with self.assertRaises(GameError) as caught:
                game.finish(answer)
            self.assertEqual(str(caught.exception), MESSAGES["answer"])
        game = scripted("fresh", 1)
        game.finish(1)
        with self.assertRaises(GameError) as closed:
            game.finish(1)
        self.assertEqual(str(closed.exception), MESSAGES["closed"])
        with self.assertRaises(GameError):
            game.challenge(pair(bytes(1), bytes(1)))

    def test_outcome_words_and_record_match_the_page(self):
        game = scripted("reused", 1)
        reply = game.challenge(pair(b"\x01", b"\x02"))
        outcome = game.finish(1)
        self.assertEqual((outcome.won, outcome.bit, outcome.guess), (True, 1, 1))
        self.assertEqual(outcome.title, "Correct guess")
        self.assertEqual(outcome.detail, "Your guess was 1; the challenger encrypted m1.")
        self.assertEqual(outcome.queries, [{"method": "challenge", "input": "m0=01 m1=02", "output": reply.hex()}])
        self.assertEqual(outcome.record, {"pad": "reused", "challenges": 1})
        lost = scripted("fresh", 0).finish(1)
        self.assertEqual(lost.title, "Incorrect guess")
        self.assertEqual(lost.detail, "Your guess was 1; the challenger encrypted m0.")
        self.assertEqual(lost.record, {"pad": "fresh", "challenges": 0})

    def test_exact_biased_predictions_are_derived_from_the_binomial_model(self):
        denominator = 4 ** 128
        tie = math.comb(128, 64) * 3 ** 64 / denominator
        above = sum(math.comb(128, ones) * 3 ** (128 - ones) for ones in range(65, 129)) / denominator
        self.assertAlmostEqual(above + tie / 2, 6.948626353765571e-10, places=22)

        denominator8 = 4 ** 8
        tie8 = math.comb(8, 4) * 3 ** 4 / denominator8
        above8 = sum(math.comb(8, ones) * 3 ** (8 - ones) for ones in range(5, 9)) / denominator8
        self.assertEqual(1 - above8 - tie8 / 2, 3807 / 4096)


SEARCH = (
    "import gc, sys\n"
    "def found():\n"
    "    for value in gc.get_objects():\n"
    "        if type(value).__name__ == 'EavGame' or (isinstance(value, dict) and isinstance(value.get('_bit'), int) and isinstance(value.get('_key'), (bytes, bytearray))):\n"
    "            return True\n"
    "    frame = sys._getframe()\n"
    "    while frame is not None:\n"
    "        if any(type(v).__name__ == 'EavGame' for v in frame.f_locals.values()):\n"
    "            return True\n"
    "        frame = frame.f_back\n"
    "    return False\n"
)


class Runner(unittest.TestCase):
    def test_solutions_win_and_the_starter_and_control_do_not(self):
        for bit in (0, 1):
            self.assertTrue(play(BIASED, scripted("biased", bit)).won)
            self.assertTrue(play(REUSED, scripted("reused", bit)).won)
            # The control asks two identical challenges: c1 == c2 in both worlds, so it always says 0.
            self.assertEqual(play(REUSED_CONTROL, scripted("reused", bit)).guess, 0)
            self.assertEqual(play(STARTER, scripted("biased", bit)).guess, 0)
        self.assertNotEqual(REUSED_CONTROL, REUSED)
        self.assertIn("# TODO", STARTER)

    def test_the_bit_counting_program_is_at_chance_on_the_perfect_pad(self):
        # Exactly 1/2 for every program. 300 real games: the band is 5 standard deviations wide.
        with run_game.Runner(BIASED) as runner:
            wins = sum(runner.play(create_game("fresh")).won for _ in range(300))
        self.assertGreater(wins, 105)
        self.assertLess(wins, 195)

    def test_the_program_gets_only_challenge(self):
        offers = "This game offers: challenge."
        for body, message in [
            ("return oracle._bit", f"The oracle has no method '_bit'. {offers}"),
            ("return oracle._key[0] & 1", f"The oracle has no method '_key'. {offers}"),
            ("return oracle.finish(1)", f"The oracle has no method 'finish'. {offers}"),
            ("oracle._used = 0\nreturn 1", "The oracle is read-only."),
        ]:
            self.assertTrue(stopped(program(body), scripted("fresh", 1)).endswith(message), body)

    def test_the_game_is_not_in_the_program_process(self):
        # The same search finds a game made in its own process ...
        namespace = {}
        exec(SEARCH, namespace)
        game = create_game("fresh")
        self.assertTrue(namespace["found"]())
        del game
        # ... and finds nothing in the process that runs the student program.
        source = SEARCH + "def adversary(oracle) -> int:\n    if found():\n        raise RuntimeError('found the game')\n    return 1\n"
        self.assertTrue(play(source, scripted("fresh", 1)).won)

    def test_page_conversions(self):
        for argument in ('{"m0": bytearray(3), "m1": memoryview(bytes(3))}',
                         'collections.OrderedDict(m0=bytes(3), m1=bytes(3))',
                         'dict(m1=bytes(3), m0=bytes(3))'):
            body = f"import collections\nc = oracle.challenge({argument})\nreturn 1 if len(c) == 3 else 0"
            self.assertTrue(play(program(body), scripted("fresh", 1)).won, argument)
        self.assertTrue(play(program("return True"), scripted("fresh", 1)).won)
        self.assertTrue(play(program("return False"), scripted("fresh", 0)).won)

    def test_refusals_end_the_game_even_when_caught(self):
        cases = [
            ('try:\n    oracle.challenge({"m0": bytes(2), "m1": bytes(3)})\nexcept Exception:\n    pass\nreturn 1', MESSAGES["sameLength"]),
            ('m = {"m0": bytes(1), "m1": bytes(1)}\noracle.challenge(m)\ntry:\n    oracle.challenge(m)\nexcept Exception:\n    pass\nreturn 1', MESSAGES["limit1"]),
            ("oracle.challenge(bytes(1), bytes(1))\nreturn 1", MESSAGES["notPair"]),
            ("oracle.challenge()\nreturn 1", MESSAGES["notPair"]),
            ("oracle.challenge(None)\nreturn 1", MESSAGES["notPair"]),
            ('oracle.challenge({"m0": [0], "m1": [1]})\nreturn 1', "m0 must be bytes"),
            ('oracle.challenge({"m0": b"", "m1": b""})\nreturn 1', "m0 must have 1 to 64 bytes."),
            ('oracle.challenge({"m0": bytes(65), "m1": bytes(65)})\nreturn 1', "m0 must have 1 to 64 bytes."),
            ('oracle.challenge({1: b"a", "m1": b"a"})\nreturn 1', "Dictionary keys must be plain strings"),
            ('try:\n    oracle.challenge({"m0": [2 ** 60], "m1": [1]})\nexcept Exception:\n    pass\nreturn 1', "is too large to send"),
            ("return 1.0", "adversary(oracle) must return the number 0 or 1."),
            ("return 2", "adversary(oracle) must return the number 0 or 1."),
            ("return '1'", "adversary(oracle) must return the number 0 or 1."),
            ("pass", "finished without returning anything"),
            ("raise ValueError('student test failure')", "Line 2: ValueError: student test failure"),
            ("raise SystemExit(0)", "SystemExit"),
        ]
        for bit in (0, 1):
            for body, message in cases:
                self.assertIn(message, stopped(program(body), scripted("fresh", bit)), body)

    def test_async_programs_must_await(self):
        awaited = 'async def adversary(oracle) -> int:\n    c = await oracle.challenge({"m0": b"1", "m1": b"2"})\n    return 1\n'
        self.assertTrue(play(awaited, scripted("fresh", 1)).won)
        forgot = 'async def adversary(oracle) -> int:\n    oracle.challenge({"m0": b"1", "m1": b"2"})\n    return 1\n'
        self.assertIn("Await every oracle.challenge call", stopped(forgot, scripted("fresh", 1)))

    def test_time_limit(self):
        self.assertIn("took longer than 0.5 seconds", stopped(program("while True:\n    pass"), create_game(), time_limit=0.5))

    def test_summary_counts_both_worlds(self):
        def outcome(bit, guess):
            return scripted("fresh", bit).finish(guess)

        lines = run_game.summary("fresh", [outcome(1, 1), outcome(1, 1), outcome(0, 0), outcome(0, 1)])
        self.assertEqual(lines[0], "fresh: 3/4 wins, success rate 75.00%")
        self.assertTrue(lines[1].startswith("signed advantage 2 x success - 1 = +0.5000"))
        self.assertIn("bit 1: 2 games, guess 0 in 0, guess 1 in 2", lines)
        self.assertIn("bit 0: 2 games, guess 0 in 1, guess 1 in 1", lines)
        self.assertIn("signed conditional gap P(guess 1 | bit 1) - P(guess 1 | bit 0) = +0.5000", lines)

    def test_run_game_as_a_command(self):
        def command(*arguments):
            return subprocess.run(
                [sys.executable, str(ROOT / "run_game.py"), *arguments],
                capture_output=True, text=True, cwd=tempfile.gettempdir(), timeout=120,
                env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
            )

        biased = command(str(ROOT / "solutions" / "biased_pad.py"), "--mode", "biased", "--trials", "12")
        self.assertEqual(biased.returncode, 0, biased.stderr)
        self.assertIn("biased: 12/12 wins, success rate 100.00%", biased.stdout)
        self.assertEqual(biased.stdout.count("WIN "), 12)
        reused = command(str(ROOT / "solutions" / "reused_pad.py"), "--mode", "reused", "--trials", "30")
        self.assertEqual(reused.returncode, 0, reused.stderr)
        self.assertIn("reused: 30/30 wins, success rate 100.00%", reused.stdout)
        starter = command(str(ROOT / "starters" / "adversary.py"), "--trials", "30")
        self.assertEqual(starter.returncode, 0, starter.stderr)
        self.assertIn("guess 1 in 0", starter.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text(program("return oracle._bit"), encoding="utf-8")
            refused = command(str(cheat), "--trials", "3")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1 stopped: Line 2: AttributeError: The oracle has no method '_bit'", refused.stdout)
        self.assertIn("never counted as a loss", refused.stdout)
        self.assertNotEqual(command(str(ROOT / "starters" / "adversary.py"), "--trials", "0").returncode, 0)
        self.assertNotEqual(command(str(ROOT / "starters" / "adversary.py"), "--mode", "perfect").returncode, 0)


if __name__ == "__main__":
    unittest.main()
