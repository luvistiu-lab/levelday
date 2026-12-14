import { useCallback, useEffect, useState } from 'react';
import {
  createFlowTimer,
  elapsedMs,
  focusElapsedSeconds,
  isPhaseFinished,
  pauseTimer,
  remainingMs,
  resetTimer,
  startTimer,
  type FlowTimerState,
} from '@/domain/flowTimer';
import type { FlowMode } from '@/domain/types';

export interface FlowTimerApi {
  state: FlowTimerState;
  elapsed: number;
  remaining: number | null;
  finished: boolean;
  focusSeconds: number;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

/** UI binding for the pure flowTimer state machine; ticks only re-render, time comes from Date.now(). */
export function useFlowTimer(
  mode: FlowMode,
  focusMinutes: number,
  breakMinutes: number,
  actionId: string | null,
): FlowTimerApi {
  const [state, setState] = useState<FlowTimerState>(() =>
    createFlowTimer({ mode, focusMinutes, breakMinutes, actionId }),
  );
  const [, forceTick] = useState(0);

  useEffect(() => {
    setState((s) => (s.status === 'idle' ? createFlowTimer({ mode, focusMinutes, breakMinutes, actionId }) : s));
  }, [mode, focusMinutes, breakMinutes, actionId]);

  useEffect(() => {
    if (state.status !== 'running') return;
    const id = window.setInterval(() => forceTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [state.status]);

  const now = Date.now();
  const start = useCallback(() => setState((s) => startTimer(s, Date.now())), []);
  const pause = useCallback(() => setState((s) => pauseTimer(s, Date.now())), []);
  const reset = useCallback(() => setState((s) => resetTimer(s)), []);

  return {
    state,
    elapsed: elapsedMs(state, now),
    remaining: remainingMs(state, now),
    finished: isPhaseFinished(state, now),
    focusSeconds: focusElapsedSeconds(state, now),
    start,
    pause,
    reset,
  };
}
