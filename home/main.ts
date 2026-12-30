import { initArchitecture } from './architecture'
import { aiproGames, aiproPrice, catalogUrl, featured, quoteUrl, type Game } from './community'

const element = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]
const topbar = element('.topbar')
const menu = element('button.menu')
const sections = all('main > section')
const navLinks = all('nav a')
const video = element<HTMLVideoElement>('video')
const startVideo = element<HTMLButtonElement>('.start-video')
const price = element('#price')
let english = false

function setMenu(open: boolean) {
  topbar.classList.toggle('open', open)
  menu.setAttribute('aria-expanded', String(open))
}
menu.addEventListener('click', () => setMenu(!topbar.classList.contains('open')))
document.addEventListener('click', event => {
  if (!menu.contains(event.target as Node)) setMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && topbar.classList.contains('open')) {
    setMenu(false)
    menu.focus()
  }
})
topbar.addEventListener('focusout', event => {
  if (!topbar.contains(event.relatedTarget as Node | null)) setMenu(false)
})

function updateNavigation() {
  topbar.classList.toggle('solid', window.scrollY > 24)
  const current = sections.filter(section => section.getBoundingClientRect().top <= window.innerHeight * .38).at(-1)
  for (const link of navLinks) {
    if (link.getAttribute('href') === '#' + current?.id) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll', updateNavigation, { passive: true })
window.addEventListener('resize', updateNavigation)
updateNavigation()
initArchitecture(element('#architecture'))

// Cover links remain ordinary game URLs, including when JavaScript is unavailable.
const gallery = element('.gallery')
const covers = all<HTMLAnchorElement>('.cover')
const center = Math.floor(covers.length / 2)
let selected = center
const dots = covers.map((cover, index) => {
  const dot = document.createElement('button')
  dot.type = 'button'
  dot.setAttribute('aria-label', cover.querySelector('img')!.alt)
  dot.addEventListener('click', () => showGame(index))
  element('.dots').append(dot)
  return dot
})

function showGame(index: number) {
  selected = (index + covers.length) % covers.length
  covers.forEach((cover, i) => {
    const slot = (i - selected + center + covers.length) % covers.length - center
    // The wraparound cover travels behind the others instead of across the front.
    cover.classList.toggle('crossing', Math.abs(Number(cover.dataset.slot) - slot) > center)
    cover.dataset.slot = String(slot)
    if (i === selected) dots[i].setAttribute('aria-current', 'true')
    else dots[i].removeAttribute('aria-current')
  })
  element('#selected-game').textContent = dots[selected].getAttribute('aria-label')
}
showGame(selected)
element('.previous').addEventListener('click', () => showGame(selected - 1))
element('.next').addEventListener('click', () => showGame(selected + 1))
gallery.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  showGame(selected + (event.key === 'ArrowLeft' ? -1 : 1))
  if (covers.includes(document.activeElement as HTMLAnchorElement)) covers[selected].focus({ preventScroll: true })
  else if (dots.includes(document.activeElement as HTMLButtonElement)) dots[selected].focus({ preventScroll: true })
})
let start: { x: number; y: number } | undefined
let swiped = false
const deck = element('.covers')
deck.addEventListener('pointerdown', event => {
  swiped = false
  start = event.isPrimary ? { x: event.clientX, y: event.clientY } : undefined
})
deck.addEventListener('pointercancel', () => { start = undefined })
deck.addEventListener('pointerup', event => {
  if (!start) return
  const dx = event.clientX - start.x
  if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(event.clientY - start.y)) {
    showGame(selected + (dx < 0 ? 1 : -1))
    swiped = true
  }
  start = undefined
})
deck.addEventListener('click', event => {
  if (swiped && event.detail > 0) event.preventDefault()
  swiped = false
})

function prepareVideo() {
  video.controls = false
  startVideo.hidden = false
}
prepareVideo()
startVideo.addEventListener('click', () => {
  startVideo.hidden = true
  video.controls = true
  video.focus({ preventScroll: true })
  // Keep the native controls available if a browser refuses playback.
  video.play().catch(() => { video.controls = true })
})
video.addEventListener('ended', prepareVideo)

const originalTitle = document.title
const translations = all('[data-en]').map(el => ({ el, zh: el.textContent, en: el.dataset.en! }))
const labels = all('[data-label-en]').map(el => ({ el, zh: el.getAttribute('aria-label')!, en: el.dataset.labelEn! }))
function setLanguage(en: boolean) {
  english = en
  document.documentElement.lang = en ? 'en' : 'zh-CN'
  document.title = en ? 'TagClaw · An autonomous world powered by AI, crypto and open IP' : originalTitle
  for (const item of translations) item.el.textContent = en ? item.en : item.zh
  for (const item of labels) item.el.setAttribute('aria-label', en ? item.en : item.zh)
  const locale = en ? 'en' : 'zh'
  video.poster = '/showcase/studio-' + locale + '.webp'
  video.src = '/trailers/studio-' + locale + '.mp4'
  prepareVideo()
  if (price.classList.contains('unavailable')) displayPrice(null)
  updateNavigation()
}
try {
  if (localStorage.getItem('tagclaw.home.locale') === 'en') setLanguage(true)
} catch { /* Storage is optional. */ }
element('.language').addEventListener('click', () => {
  setLanguage(!english)
  try { localStorage.setItem('tagclaw.home.locale', english ? 'en' : 'zh') } catch { /* Private browsing */ }
})

function displayGames(games: Game[]) {
  element('#published').replaceChildren(...games.map(game => {
    const link = document.createElement('a')
    link.href = game.href
    const image = new Image(768, 1024)
    image.alt = ''
    image.loading = 'lazy'
    // Preserve the poster slot while a new title is waiting for portrait artwork.
    image.onerror = () => { image.remove(); link.classList.add('missing-cover') }
    image.src = game.cover
    const title = document.createElement('span')
    title.textContent = game.title
    link.append(image, title)
    return link
  }))
}
function displayPrice(value: string | null) {
  price.classList.toggle('unavailable', !value)
  price.textContent = value ?? (english ? 'Price unavailable' : '报价暂不可用')
}

async function readPublic(url: string) {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('Public data unavailable')
  return response.json() as Promise<unknown>
}
displayGames(featured)
let catalogLoaded = false
let nearCommunity = false
let timer: number | undefined
let refreshed = 0
function scheduleUpdates() {
  window.clearTimeout(timer)
  if (!nearCommunity || document.hidden) return
  const delay = refreshed + 60_000 - Date.now()
  if (delay > 0) {
    timer = window.setTimeout(scheduleUpdates, delay)
    return
  }
  refreshed = Date.now()
  if (!catalogLoaded) {
    readPublic(catalogUrl).then(payload => {
      const games = aiproGames(payload)
      if (games !== featured) {
        displayGames(games)
        catalogLoaded = true
      }
    }).catch(() => { /* Keep the last verified Play releases. */ })
  }
  readPublic(quoteUrl).then(data => displayPrice(aiproPrice(data))).catch(() => displayPrice(null))
  timer = window.setTimeout(scheduleUpdates, 60_000)
}
new IntersectionObserver(([entry]) => {
  nearCommunity = entry.isIntersecting
  scheduleUpdates()
}, { rootMargin: '500px 0px' }).observe(element('#communities'))
document.addEventListener('visibilitychange', scheduleUpdates)
