import { createInitialState } from '../domain/data'
import type { GameState } from '../domain/types'

const STORAGE_KEY = 'sovereign-local-prototype-v1'

export const localSimulation = {
  load(): GameState {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY)
      return stored ? JSON.parse(stored) as GameState : createInitialState()
    } catch {
      return createInitialState()
    }
  },
  save(state: GameState) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  },
  reset(): GameState {
    window.localStorage.removeItem(STORAGE_KEY)
    return createInitialState()
  },
}
