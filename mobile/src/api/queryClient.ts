import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { ApiError } from './errors';

onlineManager.setEventListener((setOnline) => {
  return NetInfo.addEventListener((state) => {
    setOnline(!!state.isConnected);
  });
});

// Several people use the same pension: when the app returns from the background, stale queries refetch.
focusManager.setEventListener((handleFocus) => {
  const subscription = AppState.addEventListener('change', (status) => handleFocus(status === 'active'));
  return () => subscription.remove();
});

// In memory only: online-only app, nothing is persisted to disk.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => error instanceof ApiError && error.kind === 'network' && failureCount < 1,
    },
    mutations: { retry: 0 },
  },
});
