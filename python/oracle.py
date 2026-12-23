"""The game of this kit: create_game() makes one fresh game, as the page does for every game.

run_game.py calls create_game() and keeps the game in its own process. Your
program only gets an oracle with one method, challenge.
"""

from labkit.game import EXERCISES, EavGame, GameError


def create_game(mode="fresh"):
    """Create a fresh game: a new fair bit and a new key."""
    return EavGame(mode)


def expand_entropy(spec):
    """Expand the explicit fixture entropy schema without using game code."""
    if "hex" in spec:
        return bytes.fromhex(spec["hex"])
    return bytes.fromhex(spec["unit_hex"]) * spec["repeat"]


def fixture_outputs(case):
    """Run one public fixture through the kit's game: the ciphertexts and whether the guess won."""
    draws = iter([bytes([case["bit_byte"]]), expand_entropy(case["entropy"])])

    def scripted(size):
        value = next(draws)
        if len(value) != size:
            raise AssertionError(f"fixture expected {len(value)} entropy bytes, game requested {size}")
        return value

    game = EavGame(case["mode"], scripted)
    outputs = [game.challenge({"m0": bytes.fromhex(q["m0"]), "m1": bytes.fromhex(q["m1"])}) for q in case["queries"]]
    return outputs, game.finish(case["guess"]).won


__all__ = ["EXERCISES", "EavGame", "GameError", "create_game", "expand_entropy", "fixture_outputs"]
