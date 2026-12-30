// The list is in the order a card travels. On desktop the artwork reads from the bottom up.
export function initArchitecture(section: HTMLElement) {
  const toggle = section.querySelector<HTMLButtonElement>('.flow-toggle')!
  const layers = [...section.querySelectorAll<HTMLButtonElement>('[data-layer]')]
  const scenes = [...section.querySelectorAll<SVGGElement>('[data-scene]')]
  const tags = [...section.querySelectorAll<HTMLElement>('[data-tags]')]
  const art = section.querySelector('img')!
  const visibilityThreshold = .55
  let current = 0
  let visible = false

  function select(index: number) {
    current = index
    const id = layers[index].dataset.layer
    layers.forEach((button, i) => button.setAttribute('aria-pressed', String(i === current)))
    scenes.forEach(scene => scene.classList.toggle('is-current', scene.dataset.scene === id))
    tags.forEach(group => group.classList.toggle('is-current', group.dataset.tags === id))
  }

  function replayAction() {
    const cue = section.querySelector('.is-current .cue')!
    for (const animation of cue.getAnimations({ subtree: true })) animation.currentTime = 0
  }

  // A manual choice shows that action once, then holds its explanation until the reader resumes.
  function inspect(index: number) {
    section.dataset.playback = 'selected'
    if (current === index) replayAction()
    else select(index)
  }

  layers.forEach((button, index) => {
    button.addEventListener('click', () => inspect(index))
    button.addEventListener('animationend', event => {
      if (event.animationName === 'layer-time' && current === index && section.dataset.playback === 'auto') {
        select((index + 1) % layers.length)
      }
    })
  })
  scenes.forEach(scene => {
    const index = layers.findIndex(button => button.dataset.layer === scene.dataset.scene)
    scene.addEventListener('click', () => inspect(index))
  })
  toggle.addEventListener('click', () => {
    if (section.dataset.playback === 'selected') replayAction()
    section.dataset.playback = section.dataset.playback === 'auto' ? 'paused' : 'auto'
  })

  // Pause the progress bar and the illustration on the same frame, even when the tab is hidden.
  function syncMotion() {
    section.classList.toggle('is-idle', !visible || document.hidden || !art.complete)
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= visibilityThreshold
    syncMotion()
  }, { threshold: visibilityThreshold }).observe(art)
  document.addEventListener('visibilitychange', syncMotion)
  art.addEventListener('load', syncMotion)
  art.addEventListener('error', syncMotion)
  syncMotion()
  select(current)
  section.dataset.playback = 'auto'
  toggle.hidden = false
}
