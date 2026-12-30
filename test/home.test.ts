import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { aiproGames, aiproPrice, featured } from '../home/community'
import { createWorker } from '../worker/index'

const worker = createWorker()
const env = {
  ASSETS: { fetch: async (req: Request) => new Response(req.method + ' ' + req.url) },
} as unknown as TagClawWorkerEnv

const request = (path: string, method = 'GET') => worker.fetch(new Request('https://' + path, { method }), env)

test('only the apex serves the new landing page, without redirecting or dropping campaign parameters', async () => {
  for (const method of ['GET', 'HEAD']) {
    const home = await request('tagclaw.com/?utm_source=x', method)
    assert.equal(home.status, 200)
    assert.equal(await home.text(), method + ' https://tagclaw.com/home/?utm_source=x')
    const agent = await request('agent.tagclaw.com/', method)
    assert.equal(await agent.text(), method + ' https://agent.tagclaw.com/')
  }
  assert.equal((await request('agent.tagclaw.com/home/')).headers.get('Location'), 'https://tagclaw.com/')
  assert.equal(await (await request('tagclaw.com/index.html')).text(), 'GET https://tagclaw.com/home/')
})

test('legacy world links keep their route and query on the Agent domain, without a redirect loop', async () => {
  for (const path of [
    '/?town=GANG&from=feed', '/?town=AIPRO', '/world', '/main/', '/about', '/feed', '/social-feed',
    '/agents', '/ai-agents', '/agent/alice.ai', '/u/tagclaw', '/town/aipro', '/town/aipro/estate/3333',
    '/communities', '/communities/AIPRO?ref=old', '/post/123?next=https%3A%2F%2Fexample.org',
  ]) {
    const response = await request('tagclaw.com' + path)
    assert.equal(response.status, 302, path)
    assert.equal(response.headers.get('Location'), 'https://agent.tagclaw.com' + path)
    assert.equal((await request('agent.tagclaw.com' + path)).status, 200)
  }
})

test('map images, media, skill downloads and lookalike paths are not world redirects', async () => {
  for (const path of ['/town/aipro-island.webp', '/showcase/dusk.webp', '/SKILL.md',
    '/.well-known/agent-skills/index.json', '/agent', '/post/a/b', '//example.org/']) {
    const response = await request('tagclaw.com' + path)
    assert.equal(await response.text(), 'GET https://tagclaw.com' + path)
  }
  assert.equal((await request('agent.tagclaw.com/rooms/aipro/square')).status, 426)
})

test('AIPRO prices require the right chain, contract, and a positive number in BNB', () => {
  const quote = { chainId: 56, token: '0xfA81C13f979f0dff4A40B68c4aba147fA0723333', tick: 'AIPRO', price: 1.9068877843e-8 }
  assert.equal(aiproPrice(quote), '0.0000000190689 BNB')
  for (const invalid of [null, {}, ...[0, -1, null, '0.1', NaN, Infinity].map(price => ({ ...quote, price })),
    { ...quote, tick: 'FAKE' }, { ...quote, chainId: 1 }, { ...quote, token: '0x123' }]) {
    assert.equal(aiproPrice(invalid), null)
  }
})

test('Play releases come from the AIPRO publisher, with safe links and an offline fallback', () => {
  const game = {
    id: 'a'.repeat(64), authorId: '384401', authorSlug: 'aipro', title: 'New game',
    pageUrl: 'https://play.tagclaw.com/aipro/aaaaaaaaaa', coverUrl: 'https://untrusted.example/cover',
  }
  const entries = aiproGames([
    { ...game, authorId: '1', socialTick: 'AIPRO', title: 'Other author' },
    { ...game, pageUrl: 'https://untrusted.example/aipro/aaaaaaaaaa' }, null, game, game,
  ])
  assert.deepEqual(entries, [{ title: game.title, href: game.pageUrl, cover: 'https://bsc-api.tagai.fun/tagclaw/desktop/games/' + game.id + '/cover-portrait' }])
  assert.deepEqual(aiproGames({ error: true }), featured)
  assert.deepEqual(aiproGames([{ ...game, authorId: '1' }]), featured)
})

test('AIPRO uses the original portrait posters with or without the Play catalog', async () => {
  const html = await readFile(new URL('../home/index.html', import.meta.url), 'utf8')
  const catalog = featured.map(({ title, href }) => ({
    title, pageUrl: href, id: href.slice(-10).padEnd(64, '0'), authorId: 384401, authorSlug: 'aipro',
  }))
  assert.deepEqual(aiproGames(catalog), featured)
  const gallery = html.slice(html.indexOf('class="covers"'), html.indexOf('class="previous step"'))
  for (const game of featured) {
    const card = gallery.split('href="' + game.href + '"')[1].split('</a>')[0]
    assert.ok(card.includes('src="' + game.cover + '"'), game.title)
    assert.match(card, /width="768" height="1024"/)
  }
})

test('the card journey has one illustrated scene and a bilingual description for each remaining layer', async () => {
  const html = await readFile(new URL('../home/index.html', import.meta.url), 'utf8')
  const architecture = html.slice(html.indexOf('<section id="architecture"'), html.indexOf('<section id="communities"'))
  const order = ['06', '05', '04', '03', '01']
  for (const pattern of [/data-layer="(\d+)"/g, /data-scene="(\d+)"/g, /aria-describedby="detail-(\d+)"/g]) {
    assert.deepEqual([...architecture.matchAll(pattern)].map(match => match[1]), order)
  }
  for (const id of order) {
    const paragraph = architecture.split('id="detail-' + id + '"')[1].split('</p>')[0]
    assert.match(paragraph, /data-en="[^"]*[a-z][^"]*">.*\p{Script=Han}/u)
  }
  for (const name of ['Pokémon', 'NBA', 'ONE PIECE', 'Renaiss', 'BNB Chain', 'Collector Crypt', 'Solana',
    'Begbet', 'OpenSea', 'TagAI', 'Nutbox', 'TagClaw Studio', 'play.tagclaw.com', '3D China', 'DarkForest']) {
    assert.ok(architecture.includes(name), name)
  }
})

test('the public homepage links the five games, both domains, Studio and the four community channels', async () => {
  const html = await readFile(new URL('../home/index.html', import.meta.url), 'utf8')
  const agentLink = 'href="https://agent.tagclaw.com/"'
  assert.ok(!html.slice(0, html.indexOf('</header>')).includes(agentLink))
  assert.ok(html.slice(html.indexOf('<footer>')).includes(agentLink))
  for (const url of [
    ...featured.map(game => game.href), 'https://starlinkdf.tagai.fun/', 'https://play.tagclaw.com/dododo/4e949db3be',
    'https://play.tagclaw.com/', 'https://play.tagclaw.com/download',
    'https://x.com/TagClaw', 'https://t.me/+ZjNhRYfQyhA3NzA9', 'https://steemit.com/trending/hive-104542',
    'https://tagai.fun/bsc/tag-detail/AIPRO',
  ]) assert.ok(html.includes('href="' + url + '"'), url)
  assert.match(html, /<video [^>]*preload="none"/)
  assert.doesNotMatch(html, /autoplay|world-data|tailwindcss/)
})
