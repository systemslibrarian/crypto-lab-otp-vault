"""Public game constructor and deterministic fixture adapter."""

from labkit.game import EavGame


def create_game(mode="fresh"):
    """Create one fresh private eavesdropper game."""
    return EavGame(mode)


def expand_entropy(spec):
    """Expand the explicit fixture entropy schema without using game code."""
    if "hex" in spec:
        return bytes.fromhex(spec["hex"])
    return bytes.fromhex(spec["unit_hex"]) * spec["repeat"]


def fixture_outputs(case):
    """Run one public fixture through the native oracle."""
    draws = iter([bytes([case["bit_byte"]]), expand_entropy(case["entropy"])])

    def scripted(size):
        value = next(draws)
        if len(value) != size:
            raise AssertionError(f"fixture expected {len(value)} entropy bytes, game requested {size}")
        return value

    game = EavGame(case["mode"], scripted)
    outputs = [game.challenge({"m0": bytes.fromhex(q["m0"]), "m1": bytes.fromhex(q["m1"])}) for q in case["queries"]]
    return outputs, game.finish(case["guess"])
