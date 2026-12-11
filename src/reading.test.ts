import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readingEntries, renderReadingSection } from "crypto-lab-hidden-bit/experiments";
import { READING_DATA } from "./reading.ts";

const sourceText = readdirSync(resolve("src/ui"))
  .filter((name) => name.endsWith(".ts"))
  .map((name) => readFileSync(resolve("src/ui", name), "utf8"))
  .concat(readFileSync(resolve("src/main.ts"), "utf8"))
  .join("\n");
const readme = readFileSync(resolve("README.md"), "utf8");
const worksheet = readFileSync(resolve("docs/attack-challenge.md"), "utf8");
const expectedDois = [
  "10.1002/j.1538-7305.1949.tb00928.x",
  "10.1007/978-3-642-20728-0_2",
  "10.1007/978-3-662-48000-7_23",
];

describe("Further reading data", () => {
  it("pins the reviewed DOI and official-source set in rendered order", () => {
    const papers = readingEntries(READING_DATA).map((entry) => entry.paper);
    expect(papers.flatMap((paper) => paper.doi ? [paper.doi] : [])).toEqual(expectedDois);
    expect(papers.flatMap((paper) => paper.url ? [paper.url] : [])).toEqual([
      "https://eprint.iacr.org/2012/383",
    ]);
    const markup = renderReadingSection(READING_DATA);
    let previous = -1;
    for (const paper of papers) {
      const marker = paper.doi ? `doi:${paper.doi}` : paper.url!;
      const at = markup.indexOf(marker);
      expect(at).toBeGreaterThan(previous);
      previous = at;
    }
  });

  it("maps notes to real exhibit ids and keeps audited Challenge notes free of decimal fractions", () => {
    for (const id of Object.keys(READING_DATA.exhibits)) {
      if (id === "challenge") expect(sourceText).toContain('challenge.id = "challenge"');
      else expect(sourceText).toMatch(new RegExp(`["']${id}["']`));
    }
    for (const entry of READING_DATA.exhibits.challenge) expect(entry.why).not.toMatch(/\b\d+\.\d+\b/);
  });

  it("keeps README and worksheet source lists synchronized with the data module", () => {
    for (const entry of readingEntries(READING_DATA)) {
      const marker = entry.paper.doi ? `doi:${entry.paper.doi}` : entry.paper.url!;
      expect(readme).toContain(marker);
      expect(worksheet).toContain(marker);
    }
  });
});
