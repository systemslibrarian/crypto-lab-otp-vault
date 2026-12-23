def adversary(oracle) -> int:
    # Choose two messages of the same
    # length, 1 to 64 bytes each.
    m0 = bytes([0])
    m1 = bytes([1])
    pair = {"m0": m0, "m1": m1}
    # c = (m0 or m1) XOR key
    c = oracle.challenge(pair)
    print("ciphertext:", c.hex())
    # TODO: test c, then return
    # 0 (for m0) or 1 (for m1).
    return 0
