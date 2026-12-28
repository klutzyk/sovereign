import { timingSafeEqual } from 'node:crypto'

const endpoint = 'https://api.x.com/2/users/me?user.fields=id,username,confirmed_email'
const secretPattern = /^[a-f0-9]{64}$/

export function createXUserInfo(secret, fetchX = fetch) {
  if (secret && !secretPattern.test(secret)) throw new Error('SOVEREIGN_X_USERINFO_SECRET must be 32 random bytes encoded as lowercase hex')
  let pending = 0
  return async (pathSecret, authorization) => {
    if (!secret || !secretPattern.test(pathSecret) || !timingSafeEqual(Buffer.from(pathSecret), Buffer.from(secret))) {
      return { status: 404, body: { error: 'unavailable' } }
    }
    if (typeof authorization !== 'string' || !/^Bearer [A-Za-z0-9._~+\/=-]{15,4096}$/.test(authorization)) {
      return { status: 401, body: { error: 'invalid_token' } }
    }
    if (pending >= 8) return { status: 503, body: { error: 'temporarily_unavailable' } }

    pending++
    try {
      const response = await fetchX(endpoint, { headers: { Authorization: authorization }, redirect: 'error', signal: AbortSignal.timeout(4500) })
      if (!response.ok) return { status: response.status === 401 ? 401 : 503, body: { error: 'identity_unavailable' } }
      const { data } = await response.json()
      if (typeof data?.id !== 'string' || !/^[0-9]{1,30}$/.test(data.id) || typeof data.username !== 'string'
        || !/^[A-Za-z0-9_]{1,15}$/.test(data.username) || typeof data.confirmed_email !== 'string'
        || !/^[^\s@]+@[^\s@]+$/.test(data.confirmed_email) || data.confirmed_email.length > 254) {
        return { status: 422, body: { error: 'confirmed_identity_required' } }
      }
      return { status: 200, body: { sub: data.id, preferred_username: data.username, email: data.confirmed_email, email_verified: true } }
    } catch { return { status: 503, body: { error: 'identity_unavailable' } } }
    finally { pending-- }
  }
}
