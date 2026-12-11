def adversary(oracle) -> int:
    """Return 0 if m0 was encrypted, or 1 if m1 was encrypted."""
    m0 = bytes([0])
    m1 = bytes([1])
    ciphertext = oracle.challenge({"m0": m0, "m1": m1})
    # TODO: inspect ciphertext and replace this fixed guess with your test.
    return 0
