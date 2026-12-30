export const catalogUrl = 'https://bsc-api.tagai.fun/tagclaw/desktop/games'
export const quoteUrl = 'https://bsc-api.tagai.fun/community/detail?tick=AIPRO'
const aiproToken = '0xfa81c13f979f0dff4a40b68c4aba147fa0723333'
const playOrigin = 'https://play.tagclaw.com'

export type Game = { title: string; href: string; cover: string }

// Pinned Play titles are a fallback for an unavailable catalog. Never cache a price in the build.
export const featured: Game[] = [
  { title: 'Pokémon FireRed AIPRO', href: playOrigin + '/aipro/e3c8be6bdd', cover: '/showcase/firered-wide.webp' },
  { title: '3D China · 雪山下的成都', href: playOrigin + '/aipro/d44af1cae3', cover: '/showcase/china-wide.webp' },
  { title: 'ChinaCIV · 华夏舆图', href: playOrigin + '/aipro/7dd8d567fd', cover: '/showcase/civ-wide.webp' },
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function aiproGames(payload: unknown): Game[] {
  if (!Array.isArray(payload)) return featured
  const games = new Map<string, Game>()
  for (const row of payload) {
    // A game can use another community's token. Only attribute this publisher's own releases.
    if (!isRecord(row) || String(row.authorId) !== '384401' || row.authorSlug !== 'aipro') continue
    if (typeof row.id !== 'string' || !/^[a-f0-9]{64}$/.test(row.id)) continue
    if (typeof row.title !== 'string' || !row.title.trim()) continue
    const href = playOrigin + '/aipro/' + row.id.slice(0, 10)
    if (row.pageUrl !== href) continue
    const cover = featured.find(game => game.href === href)?.cover ?? catalogUrl + '/' + row.id + '/cover'
    games.set(href, { title: row.title.trim(), href, cover })
  }
  const ordered = [...games.values()].sort((a, b) => Number(b.href === featured[0].href) - Number(a.href === featured[0].href))
  return ordered.length ? ordered.slice(0, 3) : featured
}

const bnb = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6, useGrouping: false })

export function aiproPrice(payload: unknown): string | null {
  if (!isRecord(payload) || payload.chainId !== 56 || payload.tick !== 'AIPRO' ||
      typeof payload.token !== 'string' || payload.token.toLowerCase() !== aiproToken) return null
  const price = payload.price
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null
  return bnb.format(price) + ' BNB'
}
