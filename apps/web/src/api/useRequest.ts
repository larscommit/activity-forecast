import { useCallback, useRef, useState } from 'react';
import { toFriendlyError, type FriendlyError } from './client.js';

export type RequestState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: FriendlyError };

export function useRequest<TArgs extends unknown[], TResult>(
  requestFn: (...args: TArgs) => Promise<TResult>,
) {
  const [state, setState] = useState<RequestState<TResult>>({ status: 'idle' });
  const latestRequestId = useRef(0);
  const lastArgs = useRef<TArgs | null>(null);

  const run = useCallback(
    async (...args: TArgs) => {
      const requestId = latestRequestId.current + 1;
      latestRequestId.current = requestId;
      lastArgs.current = args;
      setState({ status: 'loading' });

      try {
        const data = await requestFn(...args);
        if (latestRequestId.current !== requestId) return;
        setState({ status: 'success', data });
      } catch (error) {
        if (latestRequestId.current !== requestId) return;
        setState({ status: 'error', error: toFriendlyError(error) });
      }
    },
    [requestFn],
  );

  const retry = useCallback(() => {
    if (lastArgs.current) void run(...lastArgs.current);
  }, [run]);

  const reset = useCallback(() => {
    latestRequestId.current += 1;
    lastArgs.current = null;
    setState({ status: 'idle' });
  }, []);

  return { state, run, retry, reset };
}
