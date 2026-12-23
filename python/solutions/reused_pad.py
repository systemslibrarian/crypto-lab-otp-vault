def adversary(oracle) -> int:
    x = bytes([0x41] * 16)  # AAAA...
    y = bytes([0x42] * 16)  # BBBB...
    same = {"m0": x, "m1": x}
    differ = {"m0": x, "m1": y}
    # 1st: x in both worlds.
    c1 = oracle.challenge(same)
    # 2nd: x if b = 0, y if b = 1.
    c2 = oracle.challenge(differ)
    # Same key twice: c2 == c1 only
    # if x was encrypted again.
    return 0 if c1 == c2 else 1
