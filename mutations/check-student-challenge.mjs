/**
 * Student Challenge: every mutation below breaks the CHALLENGER or the
 * CHECKER (never the display), and each must be caught by a named owning
 * assertion in an executed test. Syntax, import and unrelated runtime failures
 * do not count. Adapted from crypto-lab-nonce-collision's runner of the same
 * name; the restored source must pass the same tests it passed before.
 *
 * Writes test-results/student-challenge-mutations.json as evidence.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(join(tmpdir(), 'otp-vault-challenge-mutations-'));
const CHALLENGE = "src/otp/eav-challenge.ts";
const TESTS = ["src/otp/eav-challenge.test.ts"];
const digest = (text) => createHash('sha256').update(text).digest('hex');
const productionBundle = () => {
  const entries = readdirSync(join(temporary, 'dist/assets')).filter((name) => /^index-[^.]+\.js$/.test(name));
  if (entries.length !== 1) throw new Error(`Expected one index-<hash>.js production entry, found ${entries.join(', ') || 'none'}.`);
  const file = entries[0];
  return { file, sha256: digest(readFileSync(join(temporary, 'dist/assets', file))) };
};
const originals = Object.fromEntries([CHALLENGE].map((file) => [file, readFileSync(join(root, file), 'utf8')]));
const lockedRunner = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/crypto-lab-hidden-bit'];

/** Each mutation names the test title that must fail with an assertion. */
const owners = {
  "inverted scorer": "returns m_b XOR key for the bit drawn from the low bit of one random byte",
  "reversed worlds": "returns m_b XOR key for the bit drawn from the low bit of one random byte",
  "fixed challenge bit": "returns m_b XOR key for the bit drawn from the low bit of one random byte",
  "biased pad is actually unbiased": "biased key bits are 1 exactly when a draw is below 64 (probability 1/4)",
  "biased bits set from the wrong side of the threshold": "biased key bits are 1 exactly when a draw is below 64 (probability 1/4)",
  "reused pad gets a new key for its second challenge": "reused pad: the two-challenge program wins every game",
  "extra challenge permitted": "the fresh and biased pads allow exactly one challenge, the reused pad two",
  "unequal message lengths accepted": "rejects messages of unequal length, and the failure stays fatal",
  "forgotten sticky failure": "rejects messages of unequal length, and the failure stays fatal",
  "scored with pending challenge": "rejects a result while a challenge is outstanding",
  "world-dependent error message": "both worlds give identical representations and identical exact errors",
  "world-dependent response representation": "both worlds give identical representations and identical exact errors",
  "empty message accepted": "message rules in the page order, each with its exact text, and every refusal ends the game",
  "65-byte message accepted": "message rules in the page order, each with its exact text, and every refusal ends the game",
  "list message accepted as bytes": "message rules in the page order, each with its exact text, and every refusal ends the game",
  "extra dictionary key accepted": "message rules in the page order, each with its exact text, and every refusal ends the game",
  "missing m1 key not named as a wrong dictionary": "message rules in the page order, each with its exact text, and every refusal ends the game",
  "64-byte message refused": "accepts messages of exactly 1 and exactly 64 bytes",
  "biased key bits in the wrong order": "biased key bits fill each byte from the most significant bit",
  "fixed key for every game": "every game draws a new key and a new bit from the random source",
  "answer 2 counted as 1": "only 0 and 1 are answers, and a finished game is closed",
  "finished game stays open": "only 0 and 1 are answers, and a finished game is closed",
  "detail names the guess instead of the encrypted message": "the outcome names the encrypted message, and the record keeps the pad, the challenges and the transcript",
  "record counts the limit instead of the challenges": "the outcome names the encrypted message, and the record keeps the pad, the challenges and the transcript",
  "transcript shows the message instead of the ciphertext": "the outcome names the encrypted message, and the record keeps the pad, the challenges and the transcript",
};

/** [name, [[file, before, after], ...]] — each anchor must occur exactly once. */
const mutations = [
  ["inverted scorer", [[CHALLENGE, "won: guess === bit,", "won: guess !== bit,"]]],
  ["reversed worlds", [[CHALLENGE, "(bit === 1 ? c1 : c0).slice()", "(bit === 0 ? c1 : c0).slice()"]]],
  ["fixed challenge bit", [[CHALLENGE, "const bit = (fresh(1)[0] & 1) as 0 | 1;", "const bit = ((fresh(1)[0] & 0) + 1) as 0 | 1;"]]],
  ["biased pad is actually unbiased", [[CHALLENGE, "export const BIAS_THRESHOLD = 64;", "export const BIAS_THRESHOLD = 128;"]]],
  ["biased bits set from the wrong side of the threshold", [[CHALLENGE, "if (draws[i] < BIAS_THRESHOLD)", "if (draws[i] >= 256 - BIAS_THRESHOLD)"]]],
  ["reused pad gets a new key for its second challenge", [[CHALLENGE, "          used += 1;\n", "          used += 1;\n          if (used === 2) key = fresh(MAX_MESSAGE_BYTES);\n"]]],
  ["extra challenge permitted", [[CHALLENGE, "if (used >= limit)", "if (used > limit)"]]],
  ["unequal message lengths accepted", [[CHALLENGE, "if (m0.length !== m1.length) throw", "if (false) throw"]]],
  ["forgotten sticky failure", [[CHALLENGE, "if (failure) throw failure;", "if (false) throw failure;"]]],
  ["scored with pending challenge", [[CHALLENGE, "if (pending !== 0) return fail(", "if (false) return fail("]]],
  ["world-dependent error message", [[CHALLENGE, "failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');", "failure ??= cause instanceof Error ? Object.assign(cause, { message: cause.message + (bit === 1 ? ' ' : '') }) : new Error('The oracle failed.');"]]],
  ["world-dependent response representation", [[CHALLENGE, "const response = (bit === 1 ? c1 : c0).slice();", "const response = (bit === 1 ? (Array.from(c1) as unknown as Uint8Array) : c0.slice());"]]],
  ["empty message accepted", [[CHALLENGE, "raw.length < 1", "raw.length < 0"]]],
  ["65-byte message accepted", [[CHALLENGE, "raw.length > MAX_MESSAGE_BYTES", "raw.length > MAX_MESSAGE_BYTES + 1"]]],
  ["list message accepted as bytes", [[CHALLENGE, "if (!(raw instanceof Uint8Array)) throw new TypeError(REFUSALS.notBytes(name));", "if (!(raw instanceof Uint8Array)) return Uint8Array.from(raw as ArrayLike<number>);"]]],
  ["extra dictionary key accepted", [[CHALLENGE, "keys.length !== 2 ||", "keys.length < 2 ||"]]],
  ["missing m1 key not named as a wrong dictionary", [[CHALLENGE, " || !keys.includes('m1')", ""]]],
  ["64-byte message refused", [[CHALLENGE, "raw.length > MAX_MESSAGE_BYTES", "raw.length >= MAX_MESSAGE_BYTES"]]],
  ["biased key bits in the wrong order", [[CHALLENGE, "0x80 >> (i & 7)", "1 << (i & 7)"]]],
  ["fixed key for every game", [[CHALLENGE, "key = fresh(MAX_MESSAGE_BYTES);", "key = new Uint8Array(MAX_MESSAGE_BYTES).fill(0x5a); fresh(MAX_MESSAGE_BYTES);"]]],
  ["answer 2 counted as 1", [[CHALLENGE, "if (raw !== 0 && raw !== 1) return fail(", "if (raw === 2) return 1;\n    if (raw !== 0 && raw !== 1) return fail("]]],
  ["finished game stays open", [[CHALLENGE, "      closed = true;\n      key.fill(0);\n      return {", "      key.fill(0);\n      return {"]]],
  ["detail names the guess instead of the encrypted message", [[CHALLENGE, "the challenger encrypted m${bit}.", "the challenger encrypted m${guess}."]]],
  ["record counts the limit instead of the challenges", [[CHALLENGE, "record: { pad: mode, challenges: used }", "record: { pad: mode, challenges: limit }"]]],
  ["transcript shows the message instead of the ciphertext", [[CHALLENGE, "output: hex(response)", "output: hex(bit === 1 ? pair.m1 : pair.m0)"]]],
];

const evidence = {
  recordedAt: new Date().toISOString(),
  baselinePassed: 0,
  baselineBuildPassed: false,
  baselineBundle: null,
  validationCommand: 'npm run build',
  sources: Object.fromEntries(Object.entries(originals).map(([file, text]) => [file, digest(text)])),
  testsSha256: Object.fromEntries(TESTS.map((file) => [file, digest(readFileSync(join(root, file), 'utf8'))])),
  runnerSha256: digest(readFileSync(fileURLToPath(import.meta.url), 'utf8')),
  sharedRunner: { resolved: lockedRunner.resolved, integrity: lockedRunner.integrity },
  mutations: [],
  restoredPassed: 0,
  restoredBundle: null,
  restored: false,
  allKilled: false,
};

function requireBuild(label) {
  const result = spawnSync('npm', ['run', 'build'], { cwd: temporary, encoding: 'utf8', timeout: 300_000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${label} did not typecheck and build: ${result.error ?? result.stdout + result.stderr}`);
}

function runTests() {
  const reportPath = join(temporary, 'mutation-test-report.json');
  rmSync(reportPath, { force: true });
  const result = spawnSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...TESTS, '--reporter=json', `--outputFile=${reportPath}`, '--maxWorkers=2'], {
    cwd: temporary, encoding: 'utf8', timeout: 600_000, maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  let report;
  try { report = JSON.parse(readFileSync(reportPath, 'utf8')); }
  catch { throw new Error(`Vitest did not return a test report: ${result.stderr}\n${result.stdout.slice(-1500)}`); }
  const failedAssertions = report.testResults.flatMap((file) => file.assertionResults
    .filter((test) => test.status === 'failed')
    .map((test) => ({ name: test.fullName, messages: test.failureMessages })));
  return { code: result.status, report, failedAssertions };
}

const restoreAll = () => { for (const [file, text] of Object.entries(originals)) writeFileSync(join(temporary, file), text); };
const SKIP = new Set(['node_modules', '.git', 'dist', 'test-results', 'playwright-report']);

try {
  cpSync(root, temporary, { recursive: true, filter: (src) => !SKIP.has(src.slice(root.length + 1).split(/[\\/]/)[0]) });
  symlinkSync(join(root, 'node_modules'), join(temporary, 'node_modules'), 'dir');
  requireBuild('Baseline');
  evidence.baselineBuildPassed = true;
  evidence.baselineBundle = productionBundle();
  const baseline = runTests();
  if (baseline.code !== 0 || baseline.report.numPassedTests < 1) throw new Error('Baseline tests must pass before checking mutations.');
  evidence.baselinePassed = baseline.report.numPassedTests;
  console.log(`Baseline: ${baseline.report.numPassedTests} tests passed.`);
  for (const [name, edits] of mutations) {
    restoreAll();
    for (const [file, before, after] of edits) {
      const current = readFileSync(join(temporary, file), 'utf8');
      if (current.split(before).length !== 2) throw new Error(`Mutation anchor must occur exactly once: ${name}`);
      writeFileSync(join(temporary, file), current.replace(before, after));
    }
    requireBuild(`Mutation ${name}`);
    const mutatedBundle = productionBundle();
    if (mutatedBundle.sha256 === evidence.baselineBundle.sha256) throw new Error(`SURVIVED BUILD HASH: ${name}`);
    const result = runTests();
    if (result.code === 0) throw new Error(`SURVIVED: ${name}`);
    const owner = result.failedAssertions.find((test) => test.name.endsWith(owners[name]));
    if (!owner || !owner.messages.some((message) => /AssertionError|promise resolved .*instead of rejecting|expected .* to (throw|be|equal)/s.test(message))) {
      throw new Error(`Mutation ${name} did not fail its named owning assertion (${owners[name]}); failures were: ${result.failedAssertions.map((t) => t.name).join(' | ')}`);
    }
    evidence.mutations.push({
      name,
      owner: owner.name,
      failureMessages: owner.messages.map((m) => m.slice(0, 600)),
      otherFailures: result.failedAssertions.filter((t) => t !== owner).map((t) => t.name),
      typecheckPassed: true,
      buildPassed: true,
      productionBundle: mutatedBundle,
      productionBundleChanged: true,
      mutatedSha256: Object.fromEntries(edits.map(([file]) => [file, digest(readFileSync(join(temporary, file), 'utf8'))])),
      killed: true,
    });
    console.log(`KILLED: ${name} (${owner.name}).`);
  }
  restoreAll();
  requireBuild('Restoration');
  evidence.restoredBundle = productionBundle();
  const restored = runTests();
  evidence.restoredPassed = restored.report.numPassedTests;
  evidence.restored = restored.code === 0 && evidence.restoredPassed === evidence.baselinePassed
    && evidence.restoredBundle.sha256 === evidence.baselineBundle.sha256
    && Object.entries(originals).every(([file, text]) => digest(readFileSync(join(temporary, file), 'utf8')) === digest(text)
      && digest(readFileSync(join(root, file), 'utf8')) === digest(text));
  if (!evidence.restored) throw new Error('The restored tests or original source integrity check failed.');
  evidence.allKilled = evidence.mutations.length === mutations.length;
  console.log(`All ${mutations.length} challenger and checker mutations were detected by executed tests; restored source passes ${evidence.restoredPassed} tests.`);
} finally {
  const serializedEvidence = JSON.stringify(evidence, null, 2) + '\n';
  mkdirSync(join(root, 'test-results'), { recursive: true });
  mkdirSync(join(root, 'docs/evidence'), { recursive: true });
  writeFileSync(join(root, 'test-results/student-challenge-mutations.json'), serializedEvidence);
  writeFileSync(join(root, 'docs/evidence/student-challenge-mutations.json'), serializedEvidence);
  rmSync(temporary, { recursive: true, force: true });
}
