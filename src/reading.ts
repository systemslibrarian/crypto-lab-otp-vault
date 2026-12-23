import {
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from "crypto-lab-hidden-bit/experiments";
import readingList from "./reading.json";

/** One record of src/reading.json, the page's Further reading list. That list is written into
 * index.html and README.md by scripts/reading-sync.mjs (npm run reading:write). Relevant
 * saved-library sections were read before its notes were written; DOI metadata was checked
 * against Crossref on 11 December 2026. */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly catalogId: string | null;
  readonly checkedUtc: string;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The Challenge card also points at three sources from inside its own panel: the Further reading
 * entries with these keys, under the short names the card's links show. */
const SHANNON = "10.1002/j.1538-7305.1949.tb00928.x";
const FORMALIZATION = "https://eprint.iacr.org/2012/383";
const IMPERFECT = "10.1007/978-3-662-48000-7_23";
const SHORT_NAMES: Readonly<Record<string, string>> = {
  [SHANNON]: "Shannon (1949)",
  [FORMALIZATION]: "Shikata (ePrint 2012/383)",
  [IMPERFECT]: "Dodis and Yao (CRYPTO 2015)",
};

function paperFromList(key: string): ReadingPaper {
  const record = READING_LIST.find((entry) => (entry.doi ?? entry.officialSource) === key);
  if (!record) throw new Error(`The Challenge cites ${key}, which is not in src/reading.json.`);
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ""),
    short: SHORT_NAMES[key]!,
    library: record.catalogId ?? key,
    checkedUtc: record.checkedUtc,
  };
}

/** Panel id (an element id on the page) to the Further reading entries its card cites, with the
 * card's own sentence. The same sentences close those entries' notes in src/reading.json. */
export const EXHIBIT_NOTES = {
  challenge: [
    { paper: SHANNON, why: "The perfect-pad exercise: every program wins exactly half of the games because of the perfect-secrecy theorem, not because of a batch of games." },
    { paper: FORMALIZATION, why: "The reused-pad exercise leaves the one-use setting on purpose: two challenges under one key." },
    { paper: IMPERFECT, why: "The biased-pad exercise uses one weak key only: independent key bits that are 1 with probability one quarter. Its predictions are worked out for that key alone." },
  ],
} as const;

const CARD_READING: ReadingData = {
  papers: Object.fromEntries(Object.keys(SHORT_NAMES).map((key) => [key, paperFromList(key)])),
  exhibits: EXHIBIT_NOTES,
  labels: {},
};

export function withReading(id: keyof typeof EXHIBIT_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(CARD_READING, id, card);
}
