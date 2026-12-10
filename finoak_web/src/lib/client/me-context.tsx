'use client';

import { createContext, useContext } from 'react';
import type { Me } from './api';

/** Login किया admin — permissions से menu और buttons छिपते/दिखते हैं (असली जाँच backend में)। */
export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (me === null) {
    throw new Error('useMe outside MeContext');
  }
  return me;
}

export function useCan(permission: string): boolean {
  return useMe().permissions.includes(permission);
}
