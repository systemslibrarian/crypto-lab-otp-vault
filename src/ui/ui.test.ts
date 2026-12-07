// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { otpPanel } from "./otpPanel.ts";
import { perfectSecrecyPanel } from "./perfectSecrecyPanel.ts";
import { twoTimePadPanel } from "./twoTimePadPanel.ts";
import { MAX_DEMO_BYTES } from "../otp/types.ts";

// End-to-end DOM smoke tests: every panel must mount and the two-time-pad
// crib-drag must actually peel both plaintexts apart through real UI events.

function glyphs(root: HTMLElement, ariaLabel: string, count: number): string {
  const strip = root.querySelector(`[aria-label="${ariaLabel}"]`)!;
  const cells = Array.from(strip.querySelectorAll(".byte__glyph")).slice(0, count);
  return cells.map((c) => c.textContent).join("");
}

describe("panels mount without throwing", () => {
  it("OTP panel renders byte strips and a calm exact-decrypt status", () => {
    const panel = otpPanel();
    document.body.append(panel);
    expect(panel.querySelector("textarea")).toBeTruthy();
    expect(panel.querySelectorAll(".strip").length).toBeGreaterThanOrEqual(4);
    expect(panel.querySelector(".status--calm")?.textContent).toMatch(/byte-exact/i);
  });

  it("OTP panel preserves an intentional leading U+FEFF in the recovered text", () => {
    const panel = otpPanel();
    const input = panel.querySelector<HTMLTextAreaElement>("#otp-msg")!;
    input.value = "\ufeffé😀 ";
    input.dispatchEvent(new Event("input"));
    expect(panel.querySelector(".panel-output .note")?.textContent).toBe(input.value);
    expect(panel.querySelector(".status--calm")?.textContent).toContain("10 bytes recovered");
  });

  it("Perfect-secrecy panel derives a valid key for the default target", () => {
    const panel = perfectSecrecyPanel();
    document.body.append(panel);
    const input = panel.querySelector<HTMLInputElement>("#ps-target")!;
    expect(input).toBeTruthy();
    // Default target is the same length as the fixed ciphertext → valid key shown.
    expect(panel.querySelector(".status--calm")).toBeTruthy();
    expect(panel.querySelector(".status--calm")?.textContent).toMatch(/does not change the prior odds/i);
  });

  it("OTP panel rejects an oversized byte exhibit without calling the RNG", () => {
    const panel = otpPanel();
    document.body.append(panel);
    const input = panel.querySelector<HTMLTextAreaElement>("#otp-msg")!;
    input.value = "a".repeat(MAX_DEMO_BYTES + 1);
    expect(() => input.dispatchEvent(new Event("input"))).not.toThrow();
    expect(panel.querySelector(".status--danger")?.textContent).toContain(
      `accepts at most ${MAX_DEMO_BYTES}`,
    );
    expect(panel.querySelectorAll(".panel-output .strip")).toHaveLength(0);
  });

  it("Two-time-pad panel starts in the DANGER reuse state", () => {
    const panel = twoTimePadPanel();
    document.body.append(panel);
    const cb = panel.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(cb.checked).toBe(true);
    expect(panel.querySelector(".status--danger")?.textContent).toMatch(/key is gone/i);
  });
});

describe("two-time-pad crib-drag recovers BOTH plaintexts via the UI", () => {
  let panel: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = "";
    panel = twoTimePadPanel();
    document.body.append(panel);
  });

  it("pinning the default crib at offset 0 fills P1='the ' and P2='pack'", () => {
    // Default crib is "the " (a guess for P1) at offset 0. Pin it.
    const pinBtn = Array.from(panel.querySelectorAll("button")).find((b) =>
      /pin crib/i.test(b.textContent ?? ""),
    )!;
    expect(pinBtn).toBeTruthy();
    pinBtn.click();

    expect(glyphs(panel, "Reconstructed P1", 4)).toBe("the ");
    expect(glyphs(panel, "Reconstructed P2", 4)).toBe("pack");

    const recon = panel.querySelector(".recon-block .status")!;
    expect(recon.textContent).toMatch(/4 \/ 43 byte positions filled in BOTH candidate messages/);
  });

  it("turning OFF key reuse makes the attack fail (no real recovery)", () => {
    const cb = panel.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    cb.checked = false;
    cb.dispatchEvent(new Event("change"));
    // With two independent keys the strip is genuine noise: the keys do NOT
    // cancel, so pinning the (previously correct) crib at offset 0 must NOT
    // reproduce P2's real prefix "pack".
    const pinBtn = Array.from(panel.querySelectorAll("button")).find((b) =>
      /pin crib/i.test(b.textContent ?? ""),
    )!;
    pinBtn.click();
    expect(glyphs(panel, "Reconstructed P2", 4)).not.toBe("pack");
    // The cancellation note flips to the calm independent-pads message (copy
    // revised in a85a3da; this assertion still expected the old wording).
    expect(panel.querySelector(".status--calm")?.textContent).toMatch(/removes the reuse correlation/i);
  });

  it("typing a message longer than the initial key does not crash (key grows)", () => {
    const p1ta = panel.querySelector<HTMLTextAreaElement>("textarea")!;
    // Default messages are 43 bytes; push well past that.
    p1ta.value = "a".repeat(200);
    expect(() => p1ta.dispatchEvent(new Event("input"))).not.toThrow();
    // The overlap strip now spans the shorter message; panel still renders.
    expect(panel.querySelector(".strip--interactive")).toBeTruthy();
  });

  it("rejects a message above the rendering boundary instead of crashing", () => {
    const p1ta = panel.querySelector<HTMLTextAreaElement>("textarea")!;
    p1ta.value = "a".repeat(MAX_DEMO_BYTES + 1);
    expect(() => p1ta.dispatchEvent(new Event("input"))).not.toThrow();
    expect(panel.querySelector(".ttp-output .status--danger")?.textContent).toContain(
      `accepts at most ${MAX_DEMO_BYTES}`,
    );
    expect(panel.querySelectorAll('.strip[aria-label="Combined strip"] .byte')).toHaveLength(0);
  });

  it("a wrong crib does not reconstruct real text at offset 0", () => {
    const cribInput = panel.querySelector<HTMLInputElement>(".crib-input")!;
    cribInput.value = "zzzz";
    cribInput.dispatchEvent(new Event("input"));
    const pinBtn = Array.from(panel.querySelectorAll("button")).find((b) =>
      /pin crib/i.test(b.textContent ?? ""),
    )!;
    pinBtn.click();
    // Pinning a wrong crib still fills bytes (the math is honest), but the
    // revealed OTHER-plaintext bytes will NOT be "pack".
    expect(glyphs(panel, "Reconstructed P2", 4)).not.toBe("pack");
  });
});
