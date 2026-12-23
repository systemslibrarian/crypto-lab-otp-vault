/**
 * The take-home Python kit must say and do what the page says and does: the
 * same starter and worked solutions, the same helpers, the same limits and the
 * same refusal texts. The kit's own behaviour is tested by
 * python/tests/test_kit.py (npm run test:python).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import messages from '../python/fixtures/messages.json';
import { BIAS_THRESHOLD, CHALLENGES, MAX_MESSAGE_BYTES, REFUSALS } from './otp/eav-challenge.ts';
import { PYTHON_ONE_BYTE_POPCOUNT_ATTACK, PYTHON_POPCOUNT_ATTACK, PYTHON_REUSE_ATTACK, PYTHON_REUSE_CONTROL, PYTHON_STARTER } from './student-challenge.ts';

const read = (path: string): string => readFileSync(resolve('python', path), 'utf8');

describe('take-home Python kit', () => {
  it('ships the same starter and worked solutions as the page', () => {
    expect(read('starters/adversary.py')).toBe(PYTHON_STARTER);
    expect(read('solutions/biased_pad.py')).toBe(PYTHON_POPCOUNT_ATTACK);
    expect(read('solutions/reused_pad.py')).toBe(PYTHON_REUSE_ATTACK);
    // The kit test builds the reused-pad control with the same replacement.
    expect(read('tests/test_kit.py')).toContain('REUSED.replace("c1 = oracle.challenge(same)", "c1 = oracle.challenge(differ)")');
    expect(PYTHON_REUSE_CONTROL).not.toBe(PYTHON_REUSE_ATTACK);
  });

  it('every replacement of the one-byte extension changes the worked program', () => {
    const lines = PYTHON_ONE_BYTE_POPCOUNT_ATTACK.split('\n');
    expect(lines).toContain('    # m0: 8 zero bits, m1: 8 ones.');
    expect(lines).toContain('    m0 = bytes(1)');
    expect(lines).toContain('    m1 = bytes([0xff])');
    expect(lines).toContain('    return 1 if ones > 4 else 0');
    expect(PYTHON_ONE_BYTE_POPCOUNT_ATTACK).not.toMatch(/16|64|128/);
  });

  it('keeps every line of the starter and the worked programs short enough for a phone', () => {
    for (const source of [PYTHON_STARTER, PYTHON_POPCOUNT_ATTACK, PYTHON_ONE_BYTE_POPCOUNT_ATTACK, PYTHON_REUSE_ATTACK]) {
      for (const line of source.split('\n')) expect(line.length, line).toBeLessThanOrEqual(38);
    }
  });

  it('ships the helpers that the page loads', () => {
    const page = readFileSync(resolve('node_modules/crypto-lab-hidden-bit/python/labkit/helpers.py'), 'utf8');
    expect(read('labkit/helpers.py')).toBe(page);
  });

  it('states the same limits as the page game', () => {
    const game = read('labkit/game.py');
    expect(game).toContain(`MAX_MESSAGE_BYTES = ${MAX_MESSAGE_BYTES}\n`);
    expect(game).toContain(`CHALLENGES = {"fresh": ${CHALLENGES.fresh}, "biased": ${CHALLENGES.biased}, "reused": ${CHALLENGES.reused}}\n`);
    expect(game).toContain(`BIAS_THRESHOLD = ${BIAS_THRESHOLD}\n`);
    expect(read('run_game.py')).toContain('TIME_LIMIT = 4.0 ');
  });

  it('uses the refusal texts of python/fixtures/messages.json', () => {
    expect(REFUSALS.notPair).toBe(messages.notPair);
    for (const name of ['m0', 'm1']) {
      expect(REFUSALS.notBytes(name)).toBe(messages.notBytes.replace('{name}', name));
      expect(REFUSALS.length(name)).toBe(messages.length.replace('{name}', name));
    }
    expect(REFUSALS.sameLength).toBe(messages.sameLength);
    expect(REFUSALS.limit(1)).toBe(messages.limit1);
    expect(REFUSALS.limit(2)).toBe(messages.limit2);
    expect(REFUSALS.answer).toBe(messages.answer);
    expect(REFUSALS.closed).toBe(messages.closed);
  });
});
