import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { EXHIBIT_NOTES, READING_LIST } from "./reading.ts";

const sourceText = readdirSync(resolve("src/ui"))
  .filter((name) => name.endsWith(".ts"))
  .map((name) => readFileSync(resolve("src/ui", name), "utf8"))
  .concat(readFileSync(resolve("src/main.ts"), "utf8"))
  .join("\n");
const page = readFileSync(resolve("index.html"), "utf8");
const readme = readFileSync(resolve("README.md"), "utf8");
const worksheet = readFileSync(resolve("docs/attack-challenge.md"), "utf8");
const expectedDois = [
  "10.1109/jaiee.1926.6534724",
  "10.1002/j.1538-7305.1949.tb00928.x",
  "10.1007/978-3-642-20728-0_2",
  "10.1007/978-3-662-48000-7_23",
  "10.1145/1180405.1180435",
  "10.1145/3133956.3134027",
];

/** The exhibits the notes name, with the element id of each on the page. */
const EXHIBIT_IDS: Readonly<Record<string, string>> = {
  "Panel 1 · Encrypt and decrypt": "panel-otp",
  "Panel 2 · Perfect secrecy": "panel-secrecy",
  "Panel 2b · Limits of perfect secrecy": "panel-limits",
  "Panel 2b · Prior and posterior": "prior-comparison",
  "Panel 3 · Two-time pad": "panel-ttp",
  "Panel 4 · Keystream reuse": "panel-keystream",
  Challenge: "challenge",
};

describe("Further reading data", () => {
  it("pins the reviewed DOI and official-source set in rendered order", () => {
    expect(READING_LIST.flatMap((record) => record.doi ? [record.doi] : [])).toEqual(expectedDois);
    expect(READING_LIST.flatMap((record) => record.officialSource ? [record.officialSource] : [])).toEqual([
      "https://eprint.iacr.org/2012/383",
    ]);
    const markup = page.slice(
      page.indexOf("<!-- BEGIN GENERATED FURTHER READING -->"),
      page.indexOf("<!-- END GENERATED FURTHER READING -->"),
    );
    let previous = -1;
    for (const record of READING_LIST) {
      const marker = record.doi ? `doi:${record.doi}` : record.officialSource!;
      const at = markup.indexOf(marker);
      expect(at).toBeGreaterThan(previous);
      previous = at;
    }
  });

  it("maps notes to real exhibit ids and keeps audited Challenge notes free of decimal fractions", () => {
    const named = new Set<string>();
    for (const record of READING_LIST) {
      for (const label of record.label.split(", ")) {
        named.add(label);
        expect(record.note).toContain(`${label}: `);
      }
    }
    expect([...named].sort()).toEqual(Object.keys(EXHIBIT_IDS).sort());
    for (const id of Object.values(EXHIBIT_IDS)) {
      if (id === "challenge") expect(sourceText).toContain('challenge.id = "challenge"');
      else expect(sourceText).toMatch(new RegExp(`["']${id}["']`));
    }
    for (const entry of EXHIBIT_NOTES.challenge) {
      expect(entry.why).not.toMatch(/\b\d+\.\d+\b/);
      // The Challenge card's sentence is the one that closes that source's Further reading note.
      const record = READING_LIST.find((item) => (item.doi ?? item.officialSource) === entry.paper);
      expect(record?.note.endsWith(`Challenge: ${entry.why}`)).toBe(true);
    }
  });

  it("keeps README and worksheet source lists synchronized with the data module", () => {
    for (const record of READING_LIST) {
      const marker = record.doi ? `doi:${record.doi}` : record.officialSource!;
      expect(readme).toContain(marker);
      expect(worksheet).toContain(marker);
    }
  });
});
