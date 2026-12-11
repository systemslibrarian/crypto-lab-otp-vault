import {
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from "crypto-lab-hidden-bit/experiments";

/** Relevant saved-library sections were read before these notes were written.
 * DOI metadata was checked against Crossref on 11 December 2026. */
export const READING_DATA = {
  papers: {
    shannon: {
      doi: "10.1002/j.1538-7305.1949.tb00928.x",
      cite: "C. E. Shannon, “Communication Theory of Secrecy Systems*,” Bell System Technical Journal, vol. 28, no. 4, 1949, pp. 656–715",
      short: "Shannon (1949)",
      library: "TP021",
      checkedUtc: "2026-12-11T00:00:00Z",
    },
    nonmalleability: {
      doi: "10.1007/978-3-642-20728-0_2",
      cite: "Akinori Kawachi, Christopher Portmann and Keisuke Tanaka, “Characterization of the Relations between Information-Theoretic Non-malleability, Secrecy, and Authenticity,” Information Theoretic Security, 2011, pp. 6–24",
      short: "Kawachi, Portmann and Tanaka (ICITS 2011)",
      library: "CL968",
      checkedUtc: "2026-12-11T00:00:00Z",
    },
    formalization: {
      url: "https://eprint.iacr.org/2012/383",
      cite: "Junji Shikata, “Formalization of Information-Theoretic Security for Encryption and Key Agreement, Revisited,” Cryptology ePrint Archive, Report 2012/383, revised 2012",
      short: "Shikata (ePrint 2012/383)",
      library: "CL967",
      checkedUtc: "2026-12-11T00:00:00Z",
    },
    imperfect: {
      doi: "10.1007/978-3-662-48000-7_23",
      cite: "Yevgeniy Dodis and Yanqing Yao, “Privacy with Imperfect Randomness,” Advances in Cryptology – CRYPTO 2015, 2015, pp. 463–482",
      short: "Dodis and Yao (CRYPTO 2015)",
      library: "CL964",
      checkedUtc: "2026-12-11T00:00:00Z",
    },
  },
  exhibits: {
    "panel-otp": [
      { paper: "shannon", why: "The introduction and Section 10 state the perfect-secrecy setting and its key-space requirement; the browser’s random bytes are an illustration, not a proof that its environment meets those assumptions." },
      { paper: "nonmalleability", why: "The introduction’s bit-flip example shows why perfect secrecy alone does not provide ciphertext integrity." },
    ],
    "panel-secrecy": [
      { paper: "shannon", why: "Section 10 gives the equal-size characterization behind the one-key-per-candidate display at a fixed message length." },
    ],
    "panel-limits": [
      { paper: "shannon", why: "Section 10 supplies the fixed-message-length key-space lower bound modeled by the exhaustive finite table." },
      { paper: "formalization", why: "Sections 3.1–3.4 distinguish exact one-use secrecy over all allowed message distributions from repeated-use security." },
    ],
    "prior-comparison": [
      { paper: "imperfect", why: "The introduction and Section 3.1 frame privacy with imperfect sources; this lab’s independent one-quarter-bit posterior is a specific exact example, not a theorem about every weak source." },
    ],
    "panel-ttp": [
      { paper: "formalization", why: "Section 3.4 explains why a one-use statement does not automatically cover repeated encryption under one key." },
    ],
    challenge: [
      { paper: "shannon", why: "The ideal fresh-pad exercise measures samples from a game whose exact half-success conclusion follows from the perfect-secrecy theorem, not from the finite run." },
      { paper: "formalization", why: "The reused-pad exercise deliberately crosses from a one-use game to a two-query game under one key." },
      { paper: "imperfect", why: "The biased-pad exercise is scoped to independent key bits with probability one quarter; its binomial prediction is derived for that generator only." },
    ],
  },
  labels: {
    "panel-otp": "Panel 1 · Encrypt and decrypt",
    "panel-secrecy": "Panel 2 · Perfect secrecy",
    "panel-limits": "Panel 2b · Limits of perfect secrecy",
    "prior-comparison": "Panel 2b · Prior and posterior",
    "panel-ttp": "Panel 3 · Two-time pad",
    challenge: "Challenge",
  },
} as const satisfies ReadingData;

export function withReading(id: string, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA);
}
