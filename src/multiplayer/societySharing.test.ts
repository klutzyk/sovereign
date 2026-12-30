import { describe, expect, it } from 'vitest'
import { readPublicRoute, shareText, xShareUrl } from './societySharing'

describe('public share links', () => {
  it('preserves bigint identifiers exactly and rejects invalid routes', () => {
    expect(readPublicRoute('/citizens/9223372036854775807/')).toEqual({ kind: 'citizen', id: '9223372036854775807' })
    expect(readPublicRoute('/accomplishments/12')).toEqual({ kind: 'accomplishment', id: '12' })
    expect(readPublicRoute('/campaigns/9223372036854775807')).toEqual({ kind: 'campaign', id: '9223372036854775807' })
    expect(readPublicRoute('/elections/1/')).toEqual({ kind: 'election', id: '1' })
    expect(readPublicRoute('/decisions/19')).toEqual({ kind: 'decision', id: '19' })
    expect(readPublicRoute('/businesses/9223372036854775807')).toEqual({ kind: 'business', id: '9223372036854775807' })
    expect(readPublicRoute('/businesses/0')).toBeNull()
    for (const path of ['/citizens/0', '/citizens/-1', '/citizens/9223372036854775808', '/citizens/01', '/citizens/1/edit']) {
      expect(readPublicRoute(path)).toBeNull()
    }
  })

  it('encodes one editable X intent without injecting extra query fields', () => {
    const post = shareText('Ada & Elliot?', 'A record', 'Aster', 'ada')
    const link = 'https://example.test/accomplishments/7'
    const intent = new URL(xShareUrl(post, link))
    expect(intent.origin + intent.pathname).toBe('https://twitter.com/intent/tweet')
    expect([...intent.searchParams]).toEqual([['text', post], ['url', link]])
    expect(shareText('Ada', 'An achievement', 'Aster', null)).not.toContain('@')
  })
})
