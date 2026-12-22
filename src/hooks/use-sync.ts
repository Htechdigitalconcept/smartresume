import { useSyncExternalStore } from 'react';
import { getSyncState, subscribeSync } from '@/lib/sync/controller';

export const useSync = () => useSyncExternalStore(subscribeSync, getSyncState);

/** Added to delete confirmations: a deletion made while signed in reaches the other devices too. */
export const useDeletionNote = () => (useSync().email ? ' It is also deleted from your account and your other devices.' : '');
