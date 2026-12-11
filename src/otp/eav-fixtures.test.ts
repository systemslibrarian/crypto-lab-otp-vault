import { describe, expect, it } from "vitest";
import vectors from "../../python/fixtures/vectors.json";
import { createEavChallenge, type EavPlatform, type PadMode } from "./eav-challenge.ts";

interface Fixture {
  name: string;
  mode: PadMode;
  bit_byte: number;
  entropy: { hex: string } | { unit_hex: string; repeat: number };
  queries: { m0: string; m1: string; ciphertext: string }[];
  guess: 0 | 1;
  won: boolean;
}

const fromHex = (value: string): Uint8Array => Uint8Array.from(value.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16));
const toHex = (value: Uint8Array): string => Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");
const entropy = (spec: Fixture["entropy"]): Uint8Array => {
  if ("hex" in spec) return fromHex(spec.hex);
  const unit = fromHex(spec.unit_hex);
  return Uint8Array.from({ length: unit.length * spec.repeat }, (_, index) => unit[index % unit.length]!);
};

describe("shared browser and Python OTP fixtures", () => {
  for (const fixture of vectors as Fixture[]) {
    it(fixture.name, async () => {
      const draws = [Uint8Array.of(fixture.bit_byte), entropy(fixture.entropy)];
      let index = 0;
      const platform: EavPlatform = {
        randomBytes(length) {
          const value = draws[index++]?.slice();
          if (!value || value.length !== length) throw new Error(`fixture expected ${value?.length ?? 0} bytes; game requested ${length}`);
          return value;
        },
      };
      const game = await createEavChallenge(fixture.mode, platform);
      for (const query of fixture.queries) {
        const output = await game.oracles.challenge({ m0: fromHex(query.m0), m1: fromHex(query.m1) });
        expect(toHex(output as Uint8Array)).toBe(query.ciphertext);
      }
      expect((await game.finish(fixture.guess)).won).toBe(fixture.won);
    });
  }
});
