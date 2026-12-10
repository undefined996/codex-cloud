import './style.css'
import { AtmosphereAudio } from './audio'
import { romans, sanctuaries, sites } from './atlas'
import { Planetarium } from './planetarium'

const icons: Record<string, string> = {
  planet: '<ellipse cx="12" cy="12" rx="7" ry="7.5"/><ellipse cx="12" cy="12" rx="11.5" ry="3.5" transform="rotate(-27 12 12)"/><circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none"/><path d="M9 1.5h.1M20 17.5h.1M5 20h.1"/>',
  muted: '<path d="M4 10h3l5-4v12l-5-4H4zM16 10l4 4m0-4-4 4"/>',
  audio: '<path d="M4 10h3l5-4v12l-5-4H4zM15.5 8.6a4.7 4.7 0 0 1 0 6.8M18.1 6a8 8 0 0 1 0 12"/>',
  star: '<path d="m12 3 2.6 5.8 6.4.7-4.7 4.2 1.2 6.3-5.5-3.2L6.5 20l1.2-6.3L3 9.5l6.4-.7z"/>',
  camera: '<path d="M4 7h4l1.5-2h5L16 7h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="12.8" r="3.3"/>',
  eye: '<path d="M2.4 12c2.8-4.2 6-6 9.6-6s6.8 1.8 9.6 6c-2.8 4.2-6 6-9.6 6s-6.8-1.8-9.6-6Z"/><circle cx="12" cy="12" r="2.45"/>',
  ship: '<path d="m12 3 3 7 6 5-6-.4-3 4-3-4-6 .4 6-5 3-7Z"/><path d="M12 10v3"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>',
  play: '<path d="M8.5 4.5 19 12 8.5 19.5z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 6v12m6-12v12" stroke-width="2.4"/>',
}

function glyph(name: string) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
}

function byId<ElementType extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as ElementType
}

function wire(id: string, handler: () => void) {
  byId<HTMLButtonElement>(id).addEventListener('click', handler)
}

for (const item of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  item.innerHTML = glyph(item.dataset.icon!)
}

type ExhibitMode = 'explore' | 'clean' | 'tour' | 'flight'

async function main() {
  const root = byId('exhibit')
  const boot = byId('boot')
  const legend = byId('landmark')
  const hero = byId('hero')
  const toast = byId('toast')
  const direct = byId('destinations')
  const sun = byId<HTMLInputElement>('sun-angle')
  const sunValue = byId<HTMLOutputElement>('sun-value')
  const sunPlay = byId('sun-play')
  const quality = byId('quality')
  const sound = byId('sound')
  const camera = byId('flight-camera-name')
  const tourProgress = byId('tour-progress')
  const audio = new AtmosphereAudio()
  let toastTimer = 0
  let mode: ExhibitMode = 'explore'
  let selected = 0
  let previousSite = 0
  let sunlight = Number(sun.value)
  let sunPlaying = false
  let previousSun = 0
  let atmosphere = false
  let hovered = 0
  let tourIndex = 0
  let shotStart = 0
  let announcement = ''

  const buttons = sites.map((site, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    const number = document.createElement('span')
    number.textContent = String(i + 1).padStart(2, '0')
    number.setAttribute('aria-hidden', 'true')
    button.append(number, site.name)
    direct.append(button)
    return button
  })

  function announce(message: string) {
    clearTimeout(toastTimer)
    toast.textContent = message
    toast.hidden = false
    toastTimer = window.setTimeout(() => { toast.hidden = true }, 2400)
  }

  let globe: Planetarium
  try {
    globe = new Planetarium(byId('scene'), name => {
      updateAwakened()
      announce(`${name}已唤醒`)
    })
    await globe.load()
  } catch (error) {
    console.error(error)
    byId('boot-text').textContent = '星球绘制失败。请使用支持 WebGL 2 的浏览器并开启硬件加速。'
    return
  }

  const canvas = globe.renderer.domElement
  const updateAwakened = () => {
    byId('awakened').textContent = `${globe.flight.awakened.size}/4`
    byId('awakened-lights').querySelectorAll('i').forEach((light, i) => {
      light.classList.toggle('on', globe.flight.awakened.has(sanctuaries[i]))
    })
  }

  function switchMode(next: ExhibitMode) {
    mode = next
    root.dataset.mode = next
    hovered = 0
    legend.hidden = true
    if (!toast.hidden) { toast.hidden = true }
  }

  function updateLegend() {
    const site = globe.selected || hovered
    const projection = site ? globe.projectLandmark(site) : null
    legend.hidden = !projection
    if (projection && site) {
      legend.style.left = `${projection.x}px`
      legend.style.top = `${projection.y}px`
      byId('landmark-text').textContent = sites[site].name
    }
  }

  function showSite(index: number) {
    selected = index
    const site = sites[index]
    byId('note-number').textContent = romans[index]
    byId('note-category').textContent = site.category
    byId('note-title').textContent = site.title
    byId('note-copy').textContent = site.copy
    byId('note-meta').textContent = site.meta
    hero.classList.toggle('is-hidden', index !== 0)
    buttons.forEach((button, position) => button.setAttribute('aria-pressed', String(position === index)))
  }

  buttons.forEach((button, i) => {
    button.addEventListener('click', () => {
      showSite(i)
      globe.goTo(i)
    })
  })

  function setSun(degrees: number) {
    sunlight = degrees
    const rounded = Math.round(degrees)
    sun.value = String(rounded)
    sun.style.setProperty('--fill', `${(degrees + 180) / 3.6}%`)
    const label = `${Math.abs(rounded)}°${rounded < 0 ? 'W' : rounded > 0 ? 'E' : ''}`
    sunValue.value = label
    sun.setAttribute('aria-valuetext', rounded ? `${rounded < 0 ? '西经' : '东经'} ${Math.abs(rounded)} 度` : '零度')
    globe.setSun(degrees)
  }

  function playSun(play: boolean) {
    sunPlaying = play
    previousSun = 0
    sunPlay.setAttribute('aria-pressed', String(play))
    sunPlay.setAttribute('aria-label', play ? '暂停昼夜变化' : '播放昼夜变化')
    sunPlay.querySelector('[data-icon]')!.innerHTML = glyph(play ? 'pause' : 'play')
  }

  function animateSun(now: number) {
    if (!sunPlaying) { return }
    if (!previousSun) { previousSun = now }
    if (now - previousSun < 70) { return }
    const step = Math.min(now - previousSun, 500) * .009
    previousSun = now
    setSun(((sunlight + step + 180) % 360) - 180)
  }

  function beginTourShot(index: number, now: number) {
    tourIndex = index
    shotStart = now
    const site = sites[index]
    byId('tour-count').textContent = `${romans[index]} / VI`
    byId('tour-category').textContent = index ? site.category : 'ANCIENT WORLD IN THE RINGS'
    byId('tour-title').textContent = site.caption
    globe.goTo(index, true)
  }

  function updateTour(now: number) {
    const shotLength = tourIndex === 0 ? 4900 : 6000
    const fraction = Math.min(1, (now - shotStart) / shotLength)
    tourProgress.style.transform = `scaleX(${(tourIndex + fraction) / sites.length})`
    if (fraction === 1) {
      if (tourIndex === sites.length - 1) { exitMode() } else { beginTourShot(tourIndex + 1, now) }
    }
  }

  function exitMode() {
    const leaving = mode
    if (leaving === 'explore') { return }
    switchMode('explore')
    if (leaving === 'flight' || leaving === 'tour') {
      void audio.set('wind', false)
      showSite(previousSite)
      globe.land(previousSite)
    }
    byId(leaving === 'flight' ? 'start-flight' : leaving === 'tour' ? 'start-tour' : 'clean').focus({ preventScroll: true })
  }

  function animate(now: number) {
    animateSun(now)
    if (mode === 'tour') { updateTour(now) }
    globe.render(now, mode === 'tour')
    if (mode === 'explore') {
      hero.classList.toggle('is-hidden', !globe.showingHero())
      updateLegend()
    }
    if (mode === 'flight') {
      const state = globe.flight.autopilot ? '星海观测梭 · 航线巡航' : '星海观测梭 · 自由巡航'
      if (state !== announcement) {
        byId('flight-status').textContent = announcement = state
      }
    }
    requestAnimationFrame(animate)
  }

  sun.addEventListener('input', () => {
    playSun(false)
    setSun(Number(sun.value))
  })

  wire('home', () => {
    showSite(0)
    globe.goTo(0)
  })
  wire('sun-play', () => playSun(!sunPlaying))
  wire('quality', () => {
    const high = !globe.highQuality
    globe.setQuality(high)
    quality.setAttribute('aria-pressed', String(high))
    quality.setAttribute('aria-label', high ? '典藏高画质' : '流畅画质')
    byId('quality-text').textContent = high ? '典藏 · 高画质' : '流畅 · 标准'
  })
  wire('sound', () => {
    atmosphere = !atmosphere
    sound.setAttribute('aria-pressed', String(atmosphere))
    sound.title = atmosphere ? '关闭环境声' : '开启环境声'
    sound.querySelector('[data-icon]')!.innerHTML = glyph(atmosphere ? 'audio' : 'muted')
    void audio.set('atmosphere', atmosphere).catch(() => {
      atmosphere = false
      sound.setAttribute('aria-pressed', 'false')
      sound.title = '开启环境声'
      sound.querySelector('[data-icon]')!.innerHTML = glyph('muted')
      announce('当前浏览器无法播放环境声')
    })
  })
  const capture = byId<HTMLButtonElement>('capture')
  capture.addEventListener('click', async () => {
    if (capture.disabled) { return }
    capture.disabled = true
    try {
      const image = await globe.wallpaper()
      const url = URL.createObjectURL(image)
      const link = document.createElement('a')
      link.href = url
      link.download = '远古星球-壁纸.png'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 10000)
      announce('壁纸已生成')
    } catch {
      announce('壁纸生成失败')
    } finally {
      capture.disabled = false
    }
  })

  wire('clean', () => {
    switchMode('clean')
    byId('exit-clean').focus({ preventScroll: true })
  })
  wire('start-tour', () => {
    previousSite = selected
    switchMode('tour')
    beginTourShot(0, performance.now())
    byId('exit-tour').focus({ preventScroll: true })
  })
  wire('start-flight', () => {
    previousSite = selected
    switchMode('flight')
    globe.fly()
    updateAwakened()
    camera.textContent = '追尾'
    byId('flight-status').textContent = announcement = '星海观测梭 · 航线巡航'
    void audio.set('wind', globe.flight.wind).catch(() => announce('当前浏览器无法播放风声'))
    canvas.focus({ preventScroll: true })
  })
  wire('exit-clean', exitMode)
  wire('exit-tour', exitMode)
  wire('exit-flight', exitMode)
  wire('flight-route', () => globe.flight.resume())
  wire('flight-center', () => globe.flight.center())
  wire('flight-camera', () => {
    globe.flight.chasing = !globe.flight.chasing
    globe.flight.center()
    camera.textContent = globe.flight.chasing ? '追尾' : '侧随'
  })
  wire('flight-wind', () => {
    const enabled = !globe.flight.wind
    globe.flight.wind = enabled
    const control = byId('flight-wind')
    const label = byId('flight-wind-name')
    control.setAttribute('aria-pressed', String(enabled))
    label.textContent = enabled ? '开' : '关'
    void audio.set('wind', enabled).catch(() => {
      globe.flight.wind = false
      control.setAttribute('aria-pressed', 'false')
      label.textContent = '关'
      announce('当前浏览器无法播放风声')
    })
  })

  const pointers = new Map<number, { x: number; y: number }>()
  let moved = false
  let origin = { x: 0, y: 0 }
  let pinch = 0

  function gap() {
    const [a, b] = [...pointers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  canvas.addEventListener('pointerdown', event => {
    if (mode === 'tour' || event.button !== 0) { return }
    canvas.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size === 1) {
      origin = { x: event.clientX, y: event.clientY }
      moved = false
    } else {
      pinch = gap()
      moved = true
    }
  })
  canvas.addEventListener('pointermove', event => {
    const { clientX: x, clientY: y } = event
    const last = pointers.get(event.pointerId)
    if (!last) {
      if (mode === 'explore' && !selected) { hovered = globe.pick(x, y) }
      return
    }
    pointers.set(event.pointerId, { x, y })
    if (pointers.size > 1) {
      const next = gap()
      if (pinch > 1 && next > 1) { globe.zoom(pinch / next) }
      pinch = next
      return
    }
    if (!moved && Math.hypot(x - origin.x, y - origin.y) > 4) { moved = true }
    if (moved && mode !== 'tour') {
      globe.drag(x - last.x, y - last.y)
    }
  })
  canvas.addEventListener('pointerup', event => {
    const tracked = pointers.delete(event.pointerId)
    if (tracked && !moved && mode === 'explore') {
      const site = globe.pick(event.clientX, event.clientY)
      if (site) {
        showSite(site)
        globe.goTo(site)
      }
    }
  })
  canvas.addEventListener('pointerleave', () => { hovered = 0 })
  canvas.addEventListener('pointercancel', event => pointers.delete(event.pointerId))
  canvas.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId))
  canvas.addEventListener('wheel', event => {
    if (mode === 'tour') { return }
    event.preventDefault()
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 220 : 1)
    globe.zoom(Math.exp(Math.max(-.52, Math.min(.52, delta * .0019))))
  }, { passive: false })

  const flightKeys = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']
  document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach(button => {
    const key = button.dataset.key!
    const release = () => globe.flight.release(key)
    button.addEventListener('pointerdown', event => {
      button.setPointerCapture(event.pointerId)
      globe.flight.press(key)
    })
    button.addEventListener('pointerup', release)
    button.addEventListener('pointercancel', release)
    button.addEventListener('lostpointercapture', release)
    button.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter') { globe.flight.press(key) }
    })
    button.addEventListener('keyup', release)
  })

  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase()
    if (key === 'escape') {
      exitMode()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey) { return }
    if (mode === 'flight') {
      if (key === 'f') {
        exitMode()
        return
      }
      if (flightKeys.includes(key)) {
        event.preventDefault()
        globe.flight.press(key)
        return
      }
      const actions: Record<string, string> = { r: 'flight-route', c: 'flight-center', v: 'flight-camera', m: 'flight-wind' }
      if (!event.repeat && actions[key]) { byId<HTMLButtonElement>(actions[key]).click() }
      return
    }
    if (mode === 'tour' && (key === 'arrowleft' || key === 'arrowright') && !event.repeat) {
      const next = (tourIndex + (key === 'arrowright' ? 1 : -1) + sites.length) % sites.length
      beginTourShot(next, performance.now())
      return
    }
    if (event.target === canvas) {
      if (key === '+' || key === '=') { globe.zoom(.83) }
      if (key === '-') { globe.zoom(1.22) }
      if (key === 'arrowleft') { globe.drag(-30, 0) }
      if (key === 'arrowright') { globe.drag(30, 0) }
      if (key === 'arrowup') { globe.drag(0, 28) }
      if (key === 'arrowdown') { globe.drag(0, -28) }
    }
  })
  window.addEventListener('keyup', event => globe.flight.release(event.key.toLowerCase()))
  window.addEventListener('blur', () => globe.flight.clearInput())

  setSun(sunlight)
  showSite(0)
  boot.hidden = true
  requestAnimationFrame(animate)
}

void main()
