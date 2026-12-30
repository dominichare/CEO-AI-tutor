import { describe, expect, it } from 'vitest'
import { seal, unseal, visitorDay, sameSecret } from '../../lib/crypto'
import { renderCampaign } from '../../lib/mail-text'
import { londonToIso } from '../../lib/london'
import { lookCss, lookSchema } from '../../lib/look-schema'
import { bucketDays } from '../../lib/periods'
import { readSource, safeNext, toCsv } from '../../lib/safe'
import { buildDescription, nextOffset, trimTags } from '../../lib/youtube-text'
import plain from '../../looks/plain.json'

describe('secrets', () => {
  it('round-trips and notices tampering or the wrong key', () => {
    const s = seal('refresh-token', 'secret')
    expect(unseal(s, 'secret')).toBe('refresh-token')
    expect(() => unseal(s, 'other')).toThrow()
    expect(() => unseal(s.slice(0, -2) + (s.endsWith('AA') ? 'BB' : 'AA'), 'secret')).toThrow()
    expect(sameSecret('a', 'a')).toBe(true)
    expect(sameSecret('a', 'ab')).toBe(false)
  })
  it('gives a visitor a different code each day', () => {
    const a = visitorDay('1.2.3.4', 'x', 's', new Date('2027-01-01')), b = visitorDay('1.2.3.4', 'x', 's', new Date('2027-01-02'))
    expect(a).not.toBe(b)
    expect(a).toBe(visitorDay('1.2.3.4', 'x', 's', new Date('2027-01-01T23:00Z')))
  })
})

describe('links', () => {
  it('never redirects off the site', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '', null, 'evil']) expect(safeNext(bad)).toBe('/members')
    expect(safeNext('/videos/one')).toBe('/videos/one')
  })
  it('works out where someone came from', () => {
    expect(readSource({ utm_source: 'YouTube', utm_campaign: 'v01' }, 'x.com')).toEqual({ source: 'youtube', utm_medium: null, utm_campaign: 'v01' })
    expect(readSource({ referrer: 'https://www.youtube.com/watch' }, 'x.com').source).toBe('youtube')
    expect(readSource({ referrer: 'https://www.google.co.uk/' }, 'x.com').source).toBe('google')
    expect(readSource({ referrer: 'https://www.x.com/a' }, 'x.com').source).toBe('direct')
    expect(readSource({ referrer: 'https://notgoogle.com.evil' }, 'x.com').source).toBe('notgoogle.com.evil')
  })
})

describe('YouTube text', () => {
  const v = { slug: 'one', number: 1, summary: 'S', description: 'x'.repeat(9000), chapters: '0:00 Start', synthetic: true, paid: true }
  it('keeps the link and the notices when the text is too long', () => {
    const d = buildDescription(v, 'https://a.com')
    expect(new TextEncoder().encode(d).length).toBeLessThanOrEqual(5000)
    expect(d).toContain('https://a.com/videos/one?utm_source=youtube&utm_medium=description&utm_campaign=v01')
    expect(d).toContain('AI version of the presenter')
    expect(d).toContain('paid promotion')
  })
  it('handles accents and removes characters YouTube refuses', () => {
    expect(new TextEncoder().encode(buildDescription({ ...v, description: 'é'.repeat(9000) }, 'https://a.com')).length).toBeLessThanOrEqual(5000)
    expect(buildDescription({ ...v, description: 'a <b> c' }, 'https://a.com')).not.toMatch(/[<>]/)
  })
  it('stops tags at 500 characters and reads upload progress', () => {
    expect(trimTags(Array.from({ length: 99 }, (_, i) => `tag number ${i}`)).join(',').length).toBeLessThan(500)
    expect(nextOffset('bytes=0-262143')).toBe(262144)
    expect(nextOffset(null)).toBe(0)
  })
})

it('reads UK clock time in winter and summer', () => {
  expect(londonToIso('2027-01-10T09:30')).toBe('2027-01-10T09:30:00.000Z')
  expect(londonToIso('2027-07-10T09:30')).toBe('2027-07-10T08:30:00.000Z')
  expect(londonToIso('soon')).toBeNull()
})
it('keeps spreadsheet formulas from running', () => {
  expect(toCsv([{ a: '=1+1', b: 'x,"y"' }], ['a', 'b'])).toBe('a,b\r\n\'=1+1,"x,""y"""\r\n')
})
it('escapes emails and always offers a way out', () => {
  const m = renderCampaign({ body: 'Hi {name}\n\n<script> https://a.com/x?y=1.', name: 'Ann Lee', unsubscribe: 'https://a.com/u', sender: { brand_name: 'B', legal_name: 'L', legal_address: 'Road' } })
  expect(m.html).not.toContain('<script>')
  expect(m.html).toContain('<a href="https://a.com/x?y=1">')
  expect(m.text).toContain('Hi Ann')
  expect(m.text).toContain('https://a.com/u')
})
it('fills quiet days with zero and groups long periods into weeks', () => {
  const rows = [{ day: '2027-01-01', value: 5 }, { day: '2027-01-03', value: 7 }]
  expect(bucketDays(rows, 28).map((b) => b.value)).toEqual([5, 0, 7])
  expect(bucketDays([{ day: '2027-01-01', value: 5 }, { day: '2027-01-08', value: 7 }], 365).map((b) => b.value)).toEqual([5, 7])
})
it('a look can’t break out of its stylesheet', () => {
  expect(lookCss({ ...lookSchema.parse(plain), slug: 'x', art: '', css: 'a{}</style><script>' })).not.toContain('</style')
})
