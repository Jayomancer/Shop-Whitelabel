import { createContext, useContext } from 'react';
import type { Workspace } from '../data/api';

export interface AppState extends Workspace {
  reload: () => Promise<void>;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(AppContext);
  if (!state) throw new Error('useApp must be used inside AppContext');
  return state;
}
