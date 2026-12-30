/** Vite and the Worker share the entry-point decision. Keep /world usable locally. */
export function isHome(url: URL) {
  return !['agent.tagclaw.com', 'agent.localhost'].includes(url.hostname)
    && (url.pathname === '/' || url.pathname === '/index.html')
    && !url.searchParams.has('town')
}

// Only move browser routes from App.tsx. The /town/ directory also contains map images.
const worldPage = /^\/(?:main|world|about|feed|social-feed|ai-agents|agents|town\/aipro(?:\/estate\/[^/]+)?|(?:agent|u|post)\/[^/]+|communities(?:\/[^/]+)?)\/?$/i

export function agentRedirect(url: URL) {
  if (url.hostname !== 'tagclaw.com') return null
  const legacyTown = (url.pathname === '/' || url.pathname === '/index.html') && url.searchParams.has('town')
  if (!legacyTown && !worldPage.test(url.pathname)) return null
  const target = new URL('https://agent.tagclaw.com/')
  if (!legacyTown) target.pathname = url.pathname
  target.search = url.search
  return target
}
