def adversary(oracle) -> int:
    # m0: 128 zero bits, m1: 128 ones.
    m0 = bytes(16)
    m1 = bytes([0xff] * 16)
    pair = {"m0": m0, "m1": m1}
    c = oracle.challenge(pair)
    # c = m XOR key, and most key bits
    # are 0: c keeps most bits of m.
    bits = [b.bit_count() for b in c]
    ones = sum(bits)
    return 1 if ones > 64 else 0
