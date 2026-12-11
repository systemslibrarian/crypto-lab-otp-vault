import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from labkit.game import EavGame, GameError, MAX_MESSAGE_BYTES  # noqa: E402
from oracle import expand_entropy, fixture_outputs  # noqa: E402


class Entropy:
    def __init__(self, bit, material):
        self.draws = iter([bytes([bit]), material])

    def __call__(self, size):
        value = next(self.draws)
        if len(value) != size:
            raise AssertionError(f"expected {size} entropy bytes, got {len(value)}")
        return value


def reused_attack(oracle):
    a = bytes([0x41] * 16)
    b = bytes([0x42] * 16)
    c1 = oracle.challenge({"m0": a, "m1": a})
    c2 = oracle.challenge({"m0": a, "m1": b})
    return 0 if c1 == c2 else 1


class KitTests(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        cases = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
        for case in cases:
            outputs, won = fixture_outputs(case)
            self.assertEqual([value.hex() for value in outputs], [query["ciphertext"] for query in case["queries"]], case["name"])
            self.assertEqual(won, case["won"], case["name"])

    def test_reused_attack_wins_in_both_worlds(self):
        key = bytes([0xA5] * MAX_MESSAGE_BYTES)
        for bit in (0, 1):
            game = EavGame("reused", Entropy(bit, key))
            self.assertTrue(game.finish(reused_attack(game)))

    def test_exact_biased_predictions_are_derived_from_the_binomial_model(self):
        denominator = 4 ** 128
        tie = math.comb(128, 64) * 3 ** 64 / denominator
        above = sum(math.comb(128, ones) * 3 ** (128 - ones) for ones in range(65, 129)) / denominator
        self.assertAlmostEqual(above + tie / 2, 6.948626353765571e-10, places=22)

        denominator8 = 4 ** 8
        tie8 = math.comb(8, 4) * 3 ** 4 / denominator8
        above8 = sum(math.comb(8, ones) * 3 ** (8 - ones) for ones in range(5, 9)) / denominator8
        self.assertEqual(1 - above8 - tie8 / 2, 3807 / 4096)

    def test_wrong_type_query_limit_and_unequal_lengths_fail_closed(self):
        game = EavGame("fresh")
        game.challenge({"m0": bytes(1), "m1": bytes(1)})
        with self.assertRaisesRegex(GameError, "allows 1 challenge"):
            game.challenge({"m0": bytes(1), "m1": bytes(1)})
        with self.assertRaisesRegex(GameError, "allows 1 challenge"):
            game.finish(0)

        unequal = EavGame("fresh")
        with self.assertRaisesRegex(GameError, "same length"):
            unequal.challenge({"m0": bytes(1), "m1": bytes(2)})

        wrong = EavGame("fresh")
        with self.assertRaisesRegex(GameError, "number 0 or 1"):
            wrong.finish(True)

    def test_fixture_entropy_expansion_is_explicit(self):
        self.assertEqual(expand_entropy({"hex": "00ff"}), bytes.fromhex("00ff"))
        self.assertEqual(expand_entropy({"unit_hex": "3f40", "repeat": 3}), bytes.fromhex("3f403f403f40"))


if __name__ == "__main__":
    unittest.main()
