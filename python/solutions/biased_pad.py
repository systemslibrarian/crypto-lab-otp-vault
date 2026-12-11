def adversary(oracle) -> int:
    m0 = bytes(16)
    m1 = bytes([0xFF] * 16)
    ciphertext = oracle.challenge({"m0": m0, "m1": m1})
    one_bits = sum(byte.bit_count() for byte in ciphertext)
    return 1 if one_bits > 64 else 0
