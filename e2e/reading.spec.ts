import { expect, test } from "@playwright/test";
import { assertThisLab } from "./identity";

const dois = [
  "10.1109/jaiee.1926.6534724",
  "10.1002/j.1538-7305.1949.tb00928.x",
  "10.1007/978-3-642-20728-0_2",
  "10.1007/978-3-662-48000-7_23",
  "10.1145/1180405.1180435",
  "10.1145/3133956.3134027",
];

test("Further reading is initially visible outside main with pinned DOI text and order", async ({ page }) => {
  await assertThisLab(page, ".");
  const section = page.locator("#further-reading");
  await expect(section).toBeVisible();
  await expect(section.getByRole("heading", { name: "Further reading" })).toBeVisible();
  expect(await section.evaluate((node) => node.closest("main"))).toBeNull();
  await expect(section.locator("li")).toHaveCount(7);
  const links = section.locator('a[href^="https://doi.org/"]');
  await expect(links).toHaveCount(dois.length);
  expect(await links.evaluateAll((nodes) => nodes.map((node) => ({ text: node.textContent, href: (node as HTMLAnchorElement).href })))).toEqual(
    dois.map((doi) => ({ text: `doi:${doi}`, href: `https://doi.org/${doi}` })),
  );
  await expect(section.getByRole("link", { name: "Official source (no DOI)" })).toHaveAttribute("href", "https://eprint.iacr.org/2012/383");
});
