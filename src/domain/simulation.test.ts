import { describe, expect, it } from 'vitest'
import { createInitialState } from './data'
import { advanceSimulation, buyResource, DomainError, sellResource, startBusiness, totalCurrency, travelDemoCoach, workShift } from './simulation'

describe('Sovereign economy', () => {
  it('conserves demo coach fares and preserves residence on a regional visit', () => {
    const initial = createInitialState()
    const next = travelDemoCoach(initial, 'greenweald').state
    expect(next.demoCurrentRegion).toBe('greenweald')
    expect(next.player.district).toBe(initial.player.district)
    expect(next.player.balanceCents).toBe(initial.player.balanceCents - 900)
    expect(next.treasuryCents).toBe(initial.treasuryCents + 900)
    expect(totalCurrency(next)).toBe(totalCurrency(initial))
    expect(() => travelDemoCoach(next, 'ironvale')).toThrow(DomainError)
    expect(travelDemoCoach(next, 'aster_crown').state.demoCurrentRegion).toBe('aster_crown')
  })
  it('conserves currency when buying and selling resources', () => {
    const initial = createInitialState()
    const supply = totalCurrency(initial)
    const bought = buyResource(initial, 'food', 2).state
    const sold = sellResource(bought, 'food', 1).state
    expect(totalCurrency(bought)).toBe(supply)
    expect(totalCurrency(sold)).toBe(supply)
    expect(sold.player.inventory.food).toBe(initial.player.inventory.food + 1)
  })

  it('rejects purchases with insufficient funds', () => {
    const state = createInitialState()
    state.player.balanceCents = 10
    expect(() => buyResource(state, 'iron', 1)).toThrow(DomainError)
  })

  it('produces resources and settles operating costs hourly', () => {
    const state = createInitialState()
    const farm = state.businesses[0]!
    const foodBefore = farm.inventory.food
    const treasuryBefore = state.treasuryCents
    const next = advanceSimulation(state, 1).state
    expect(next.businesses[0]!.inventory.food).toBe(foodBefore + farm.outputPerHour)
    expect(next.treasuryCents).toBeGreaterThan(treasuryBefore)
  })

  it('consumes one ration per simulated day', () => {
    const state = createInitialState()
    const next = advanceSimulation(state, 24).state
    expect(next.player.inventory.food).toBe(state.player.inventory.food - 1)
    expect(next.day).toBe(2)
  })

  it('allows only one work shift per day and conserves wages', () => {
    const state = createInitialState()
    const supply = totalCurrency(state)
    const worked = workShift(state).state
    expect(totalCurrency(worked)).toBe(supply)
    expect(() => workShift(worked)).toThrow('already complete')
  })

  it('advances deterministically across multiple cycles', () => {
    const first = advanceSimulation(createInitialState(), 48).state
    const second = advanceSimulation(createInitialState(), 48).state
    expect(first).toEqual(second)
    expect(first.elapsedHours).toBe(48)
    expect(first.day).toBe(3)
  })

  it('funds a new business without changing the money supply', () => {
    const state = createInitialState()
    const supply = totalCurrency(state)
    const next = startBusiness(state, 'farm', 'Rowan Provisions').state
    expect(totalCurrency(next)).toBe(supply)
    expect(next.businesses.at(-1)?.cashCents).toBe(350000)
  })
})
