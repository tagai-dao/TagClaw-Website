export const catalogUrl = 'https://bsc-api.tagai.fun/tagclaw/desktop/games'
const quoteUrl = 'https://bsc-api.tagai.fun/community/detail?tick=AIPRO'
// The legacy route name is shared across chains. On TagAI's BSC host it tracks BNB/USDT.
const bnbUsdtUrl = 'https://bsc-api.tagai.fun/tiptag/getETHPrice'
const aiproToken = '0xfa81c13f979f0dff4a40b68c4aba147fa0723333'
const playOrigin = 'https://play.tagclaw.com'

export type Game = { title: string; href: string; cover: string }

// Pinned Play titles are a fallback for an unavailable catalog. Never cache a price in the build.
export const featured: Game[] = [
  { title: 'Pokémon FireRed AIPRO', href: playOrigin + '/aipro/e3c8be6bdd', cover: '/showcase/firered.webp' },
  { title: '3D China · 雪山下的成都', href: playOrigin + '/aipro/d44af1cae3', cover: '/showcase/china.webp' },
  { title: 'ChinaCIV · 华夏舆图', href: playOrigin + '/aipro/7dd8d567fd', cover: '/showcase/civ.webp' },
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
    const cover = featured.find(game => game.href === href)?.cover ?? catalogUrl + '/' + row.id + '/cover-portrait'
    games.set(href, { title: row.title.trim(), href, cover })
  }
  const ordered = [...games.values()].sort((a, b) => Number(b.href === featured[0].href) - Number(a.href === featured[0].href))
  return ordered.length ? ordered.slice(0, 3) : featured
}

const usdt = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6, useGrouping: false })

export function aiproPrice(payload: unknown, bnbUsdt: unknown): string | null {
  if (!isRecord(payload) || payload.chainId !== 56 || payload.tick !== 'AIPRO' ||
      typeof payload.token !== 'string' || payload.token.toLowerCase() !== aiproToken) return null
  const price = payload.price
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null
  // TagAI can return the rate as either a JSON number or a decimal string.
  const rate = typeof bnbUsdt === 'string' && /^\d+(?:\.\d+)?$/.test(bnbUsdt) ? Number(bnbUsdt) : bnbUsdt
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null
  const priceUsdt = price * rate
  return Number.isFinite(priceUsdt) && priceUsdt > 0 ? usdt.format(priceUsdt) + ' USDT' : null
}

export async function readPublic(url: string, request = fetch): Promise<unknown> {
  const signal = AbortSignal.timeout(8000)
  const get = () => request(url, { credentials: 'omit', signal })
  const stale = (response: Response) => response.headers.get('X-TagAI-Data-Quality') === 'stale'
  let response = await get()
  // A stale response triggers TagAI's background refresh. Retry just that leg once.
  if (url !== catalogUrl && response.ok && stale(response)) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    response = await get()
    if (stale(response)) throw new Error('Stale price')
  }
  if (!response.ok) throw new Error('Public data unavailable')
  return response.json()
}

export async function fetchAiproPrice(request = fetch): Promise<string | null> {
  const [quote, rate] = await Promise.all([readPublic(quoteUrl, request), readPublic(bnbUsdtUrl, request)])
  return aiproPrice(quote, rate)
}
