import { createContext, useContext } from 'react';
import type { Role } from '../domain/types';
import type { Brand } from './brand';
import type { Flags } from './features';

export interface AppState {
  role: Role;
  brand: Brand;
  flags: Flags;
  reload: () => Promise<void>;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(AppContext);
  if (!state) throw new Error('useApp must be used inside AppContext');
  return state;
}
