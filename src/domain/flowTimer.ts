/**
 * Flow (心流模式) timer state machine. Timestamp based so that background
 * throttling / app suspension never causes drift: elapsed time is always
 * derived from `Date.now()` deltas, never from tick counting.
 */
import type { FlowMode } from './types';

export type FlowPhase = 'focus' | 'break';
export type FlowTimerStatus = 'idle' | 'running' | 'paused';

export interface FlowTimerState {
  mode: FlowMode;
  phase: FlowPhase;
  status: FlowTimerStatus;
  actionId: string | null;
  /** Wall-clock start of the current phase (first start). */
  phaseStartedAt: number | null;
  /** Start of the currently running segment (null when paused/idle). */
  segmentStartedAt: number | null;
  /** Elapsed ms accumulated from finished segments. */
  accumulatedMs: number;
  focusMs: number;
  breakMs: number;
}

export function createFlowTimer(params: {
  mode: FlowMode;
  focusMinutes: number;
  breakMinutes: number;
  actionId?: string | null;
}): FlowTimerState {
  return {
    mode: params.mode,
    phase: 'focus',
    status: 'idle',
    actionId: params.actionId ?? null,
    phaseStartedAt: null,
    segmentStartedAt: null,
    accumulatedMs: 0,
    focusMs: Math.max(1, Math.round(params.focusMinutes)) * 60_000,
    breakMs: Math.max(0, Math.round(params.breakMinutes)) * 60_000,
  };
}

export function startTimer(state: FlowTimerState, now: number): FlowTimerState {
  if (state.status === 'running') return state;
  return {
    ...state,
    status: 'running',
    phaseStartedAt: state.phaseStartedAt ?? now,
    segmentStartedAt: now,
  };
}

export function pauseTimer(state: FlowTimerState, now: number): FlowTimerState {
  if (state.status !== 'running' || state.segmentStartedAt === null) return state;
  return {
    ...state,
    status: 'paused',
    accumulatedMs: state.accumulatedMs + Math.max(0, now - state.segmentStartedAt),
    segmentStartedAt: null,
  };
}

export function elapsedMs(state: FlowTimerState, now: number): number {
  const running =
    state.status === 'running' && state.segmentStartedAt !== null
      ? Math.max(0, now - state.segmentStartedAt)
      : 0;
  return state.accumulatedMs + running;
}

/** Target duration of the current phase; `null` for stopwatch focus (open ended). */
export function phaseTargetMs(state: FlowTimerState): number | null {
  if (state.phase === 'break') return state.breakMs;
  return state.mode === 'countdown' ? state.focusMs : null;
}

export function remainingMs(state: FlowTimerState, now: number): number | null {
  const target = phaseTargetMs(state);
  if (target === null) return null;
  return Math.max(0, target - elapsedMs(state, now));
}

export function isPhaseFinished(state: FlowTimerState, now: number): boolean {
  const target = phaseTargetMs(state);
  return target !== null && state.status !== 'idle' && elapsedMs(state, now) >= target;
}

/** Elapsed focus seconds, capped at the planned duration for countdowns. */
export function focusElapsedSeconds(state: FlowTimerState, now: number): number {
  const ms = elapsedMs(state, now);
  const capped = state.mode === 'countdown' ? Math.min(ms, state.focusMs) : ms;
  return Math.floor(capped / 1000);
}

export function startBreak(state: FlowTimerState, now: number): FlowTimerState {
  return {
    ...state,
    phase: 'break',
    status: state.breakMs > 0 ? 'running' : 'idle',
    phaseStartedAt: now,
    segmentStartedAt: state.breakMs > 0 ? now : null,
    accumulatedMs: 0,
  };
}

export function resetTimer(state: FlowTimerState): FlowTimerState {
  return {
    ...state,
    phase: 'focus',
    status: 'idle',
    phaseStartedAt: null,
    segmentStartedAt: null,
    accumulatedMs: 0,
  };
}
