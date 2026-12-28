import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createXUserInfo } from './x-userinfo.mjs'

const secret = 'ab'.repeat(32)
const token = 'Bearer this-is-an-isolated-test-input'

test('X userinfo is private and contacts only the fixed provider endpoint', async () => {
  const requests = []
  const userinfo = createXUserInfo(secret, (url, options) => {
    requests.push({ url, options })
    return Response.json({ data: {
      id: '1599133683742392320', username: 'CurrentCitizen', confirmed_email: 'identity@example.test',
      public_metrics: { followers_count: 400 }, profile_image_url: 'https://example.test/avatar',
    } })
  })
  assert.equal((await userinfo('cd'.repeat(32), token)).status, 404)
  assert.equal((await userinfo(secret, 'junk')).status, 401)
  assert.equal(requests.length, 0)
  const result = await userinfo(secret, token)
  assert.deepEqual(result, { status: 200, body: {
    sub: '1599133683742392320', preferred_username: 'CurrentCitizen', email: 'identity@example.test', email_verified: true,
  } })
  assert.equal(requests[0].url, 'https://api.x.com/2/users/me?user.fields=id,username,confirmed_email')
  assert.deepEqual(requests[0].options.headers, { Authorization: token })
  assert.equal(requests[0].options.redirect, 'error')
})

test('X userinfo rejects an unconfirmed or malformed identity and conceals provider errors', async () => {
  const missing = createXUserInfo(secret, () => Response.json({ data: { id: '10', username: 'someone', email: 'claimed@example.test' } }))
  assert.equal((await missing(secret, token)).status, 422)
  const forbidden = createXUserInfo(secret, () => Response.json({ error: 'private provider details' }, { status: 403 }))
  assert.deepEqual(await forbidden(secret, token), { status: 503, body: { error: 'identity_unavailable' } })
  assert.equal((await createXUserInfo(undefined)(secret, token)).status, 404)
})
