def adversary(oracle) -> int:
    a = bytes([0x41] * 16)
    b = bytes([0x42] * 16)
    c1 = oracle.challenge({"m0": a, "m1": a})
    c2 = oracle.challenge({"m0": a, "m1": b})
    return 0 if equal(c1, c2) else 1
