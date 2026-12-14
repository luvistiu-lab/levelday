import { describe, expect, it } from 'vitest';
import {
  createFlowTimer,
  elapsedMs,
  focusElapsedSeconds,
  isPhaseFinished,
  pauseTimer,
  phaseTargetMs,
  remainingMs,
  resetTimer,
  startBreak,
  startTimer,
} from './flowTimer';
import { settleFlow } from './gamification';

const T0 = 1_700_000_000_000;

describe('flow countdown timer', () => {
  const base = createFlowTimer({ mode: 'countdown', focusMinutes: 25, breakMinutes: 5 });

  it('creates idle state', () => {
    expect(base.status).toBe('idle');
    expect(base.focusMs).toBe(25 * 60_000);
    expect(elapsedMs(base, T0)).toBe(0);
    expect(remainingMs(base, T0)).toBe(25 * 60_000);
    expect(isPhaseFinished(base, T0 + 1e9)).toBe(false);
  });

  it('derives elapsed from timestamps (no drift when backgrounded)', () => {
    const s = startTimer(base, T0);
    // simulate the tab being throttled: no ticks, 10 minutes later
    expect(elapsedMs(s, T0 + 600_000)).toBe(600_000);
    expect(remainingMs(s, T0 + 600_000)).toBe(15 * 60_000);
    expect(startTimer(s, T0 + 5)).toBe(s); // idempotent
  });

  it('pause excludes paused time and resume continues', () => {
    let s = startTimer(base, T0);
    s = pauseTimer(s, T0 + 60_000);
    expect(s.status).toBe('paused');
    expect(elapsedMs(s, T0 + 10 * 60_000)).toBe(60_000);
    expect(pauseTimer(s, T0 + 99)).toBe(s);
    s = startTimer(s, T0 + 10 * 60_000);
    expect(s.phaseStartedAt).toBe(T0);
    expect(elapsedMs(s, T0 + 11 * 60_000)).toBe(120_000);
  });

  it('finishes at target and caps focus seconds', () => {
    const s = startTimer(base, T0);
    expect(isPhaseFinished(s, T0 + 25 * 60_000 - 1)).toBe(false);
    expect(isPhaseFinished(s, T0 + 25 * 60_000)).toBe(true);
    expect(focusElapsedSeconds(s, T0 + 40 * 60_000)).toBe(25 * 60);
    expect(remainingMs(s, T0 + 40 * 60_000)).toBe(0);
  });

  it('break phase uses break duration', () => {
    const s = startBreak(startTimer(base, T0), T0 + 25 * 60_000);
    expect(s.phase).toBe('break');
    expect(phaseTargetMs(s)).toBe(5 * 60_000);
    expect(isPhaseFinished(s, T0 + 30 * 60_000)).toBe(true);
    const noBreak = startBreak(createFlowTimer({ mode: 'countdown', focusMinutes: 25, breakMinutes: 0 }), T0);
    expect(noBreak.status).toBe('idle');
  });

  it('reset returns to idle focus', () => {
    const s = resetTimer(startBreak(startTimer(base, T0), T0 + 1));
    expect(s).toMatchObject({ phase: 'focus', status: 'idle', accumulatedMs: 0, phaseStartedAt: null });
  });

  it('clamps invalid durations', () => {
    const s = createFlowTimer({ mode: 'countdown', focusMinutes: 0, breakMinutes: -3, actionId: 'a1' });
    expect(s.focusMs).toBe(60_000);
    expect(s.breakMs).toBe(0);
    expect(s.actionId).toBe('a1');
  });
});

describe('flow stopwatch timer', () => {
  it('is open ended and not capped', () => {
    const s = startTimer(createFlowTimer({ mode: 'stopwatch', focusMinutes: 25, breakMinutes: 5 }), T0);
    expect(phaseTargetMs(s)).toBeNull();
    expect(remainingMs(s, T0 + 1000)).toBeNull();
    expect(isPhaseFinished(s, T0 + 1e9)).toBe(false);
    expect(focusElapsedSeconds(s, T0 + 90 * 60_000)).toBe(90 * 60);
  });

  it('integrates with 5 minute threshold', () => {
    const s = startTimer(createFlowTimer({ mode: 'stopwatch', focusMinutes: 25, breakMinutes: 5 }), T0);
    expect(settleFlow(focusElapsedSeconds(s, T0 + 4 * 60_000 + 59_000), 'completed').exp).toBe(0);
    expect(settleFlow(focusElapsedSeconds(s, T0 + 5 * 60_000), 'completed').exp).toBe(10);
  });
});
