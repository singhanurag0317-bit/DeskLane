import { describe, it, expect } from 'vitest'
import { generateInviteCode } from '../services/roomService'

describe('generateInviteCode', () => {
  it('generates a 6-character uppercase code', () => {
    const code = generateInviteCode()
    expect(code).toMatch(/^[A-Z0-9]{6}$/)
  })
})
