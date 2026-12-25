import {describe,it,expect} from 'vitest'
import {isStaleMember,remainingTime,safePhoneReturn,STALE_AFTER_MS} from '../utils/stability'

describe('presence expiry',()=>{
  it('does not reclaim a recent or future heartbeat',()=>{expect(isStaleMember(100000,100000+STALE_AFTER_MS-1)).toBe(false);expect(isStaleMember(200000,100000)).toBe(false)})
  it('reclaims exactly at the grace boundary',()=>expect(isStaleMember(100000,100000+STALE_AFTER_MS)).toBe(true))
  it('does not evict legacy or invalid timestamps',()=>{for(const v of [null,undefined,'0',NaN,Infinity])expect(isStaleMember(v,100000)).toBe(false)})
})
describe('deadline clock',()=>{
  it('clamps expired time and handles paused time',()=>{expect(remainingTime(1000,600,1100)).toBe(0);expect(remainingTime(0,600,1100)).toBe(600)})
  it('derives running time from the deadline, not elapsed ticks',()=>expect(remainingTime(2000,999,1250)).toBe(750))
})
describe('safe authentication redirect',()=>{
  it('accepts only a valid local pairing URL',()=>expect(safePhoneReturn('/phone-capture?code=11111111-2222-4333-8444-555555555555')).toBe('/phone-capture?code=11111111-2222-4333-8444-555555555555'))
  it('rejects external or malformed redirects',()=>{for(const s of [null,'https://example.test','//example.test','/phone-capture?code=abc','/phone-capture?code=11111111-2222-4333-8444-555555555555&redirect=https://example.test'])expect(safePhoneReturn(s)).toBe('/')})
})
