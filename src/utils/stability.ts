export const HEARTBEAT_MS = 10000
export const STALE_AFTER_MS = 60000
export function isStaleMember(lastSeenAt:unknown,now:number){
  return typeof lastSeenAt==='number' && Number.isFinite(lastSeenAt) && now-lastSeenAt>=STALE_AFTER_MS
}
export function remainingTime(endsAt:number,remainingMs:number,now:number){
  return Math.max(0,endsAt?endsAt-now:remainingMs)
}
export function safePhoneReturn(from:unknown){
  return typeof from==='string'&&/^\/phone-capture\?code=[a-f0-9-]{36}$/.test(from)?from:'/'
}
