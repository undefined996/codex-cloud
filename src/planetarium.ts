import * as T from 'three'
import { NORTH, RADIUS, direction, sampleTerrain, sites } from './atlas'
import { Flight, type CameraPose } from './flight'
import { makeRuins } from './ruins'
import { makeAtmosphere, makeClouds, makeRings, makeSky } from './space'
import { makeNature, makeTerrain, makeWater } from './surface'

const copyPose = (pose: CameraPose): CameraPose => ({
  eye: pose.eye.clone(), focus: pose.focus.clone(), up: pose.up.clone(),
})

type Transition = { from: CameraPose; to: CameraPose; start: number; duration: number; lift: number; arc: T.Quaternion }
type OverviewFrame = { top: number; bottom: number }

export class Planetarium {
  readonly renderer: T.WebGLRenderer
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(41, 1, .025, 290)
  readonly flight: Flight
  readonly reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  selected = 0
  inFlight = false
  autoOrbit = true
  highQuality = true
  private pose: CameraPose = { eye: new T.Vector3(), focus: new T.Vector3(), up: NORTH.clone() }
  private transition?: Transition
  private last = 0
  private seconds = 0
  private needsDraw = true
  private heroDistance = 19
  private rove = new T.Vector3()
  private offset = new T.Vector3()
  private pivot = new T.Vector3()
  private arc = new T.Quaternion()
  private identity = new T.Quaternion()
  private sunDirection = direction(36, -47)
  private light = new T.DirectionalLight('#fff2df', 2.74)
  private fill = new T.HemisphereLight('#aecaf8', '#49554a', 1.28)
  private marker = new T.Vector3()
  private sky?: T.ShaderMaterial
  private rings: ReturnType<typeof makeRings>
  private atmosphere: ReturnType<typeof makeAtmosphere>
  private clouds: ReturnType<typeof makeClouds>
  private sea: ReturnType<typeof makeWater>
  private nature: ReturnType<typeof makeNature>
  private ruins: ReturnType<typeof makeRuins>

  constructor(
    private host: HTMLElement,
    onAwaken: (name: string) => void,
    private overviewFrame: () => OverviewFrame | null,
  ) {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.setClearColor('#060813')
    this.renderer.domElement.tabIndex = 0
    this.renderer.domElement.setAttribute('aria-label', '三维星球，拖拽旋转，双指或滚轮缩放')
    const blueFill = new T.DirectionalLight('#6689d8', .41)
    blueFill.position.set(6, -3, -4)
    const { shadow } = this.light
    shadow.mapSize.set(1024, 1024)
    shadow.camera.left = shadow.camera.bottom = -7.1
    shadow.camera.right = shadow.camera.top = 7.1
    shadow.camera.near = 1
    shadow.camera.far = 38
    shadow.camera.updateProjectionMatrix()
    shadow.radius = 2
    shadow.normalBias = .018
    shadow.bias = -.00012
    this.light.castShadow = true
    this.scene.add(this.fill, this.light, blueFill)

    makeTerrain(this.scene)
    this.sea = makeWater(this.scene, this.sunDirection)
    this.nature = makeNature(this.scene)
    this.ruins = makeRuins(this.scene)
    this.rings = makeRings(this.scene, this.pixelRatio())
    this.atmosphere = makeAtmosphere(this.scene, this.sunDirection)
    this.clouds = makeClouds(this.scene)
    this.flight = new Flight(this.scene, this.ruins.structures, onAwaken)
    this.setSun(-47)
    this.resize()
    this.host.append(this.renderer.domElement)
    this.renderer.domElement.addEventListener('webglcontextlost', event => event.preventDefault())
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.setQuality(this.highQuality))
  }

  async load() {
    this.sky = await makeSky(this.scene, this.pixelRatio())
    this.apply()
    this.renderer.render(this.scene, this.camera)
    new ResizeObserver(() => this.resize()).observe(this.host)
  }

  private pixelRatio() {
    if (!this.highQuality) { return 1 }
    return Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.45 : 1.75)
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host
    this.camera.aspect = width / Math.max(1, height)
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(this.pixelRatio())
    this.renderer.setSize(width, height, false)
    this.needsDraw = true
    if (this.autoOrbit && !this.selected && !this.inFlight) {
      this.transition = void 0
      this.pose = this.overview()
      this.apply()
    }
  }

  setQuality(high: boolean) {
    this.highQuality = high
    const ratio = this.pixelRatio()
    this.renderer.setPixelRatio(ratio)
    this.rings.stardust.uniforms.ratio.value = ratio
    this.rings.particles.geometry.setDrawRange(0, high ? this.rings.particleCount : Math.floor(this.rings.particleCount * .67))
    for (const { instanced, count } of this.rings.boulders) { instanced.count = high ? count : Math.floor(count * .61) }
    for (const { forest, count } of this.nature) { forest.count = high ? count : Math.floor(count * .75) }
    if (this.sky) { this.sky.uniforms.ratio.value = ratio }
    this.light.castShadow = high
    this.renderer.shadowMap.needsUpdate = true
    this.needsDraw = true
  }

  setSun(degrees: number) {
    this.sunDirection.copy(direction(36, degrees))
    this.light.position.copy(this.sunDirection).multiplyScalar(17)
    this.renderer.shadowMap.needsUpdate = true
    this.needsDraw = true
  }

  private overview(cinema = false): CameraPose {
    const portrait = this.camera.aspect < .9
    const frame = cinema ? null : this.overviewFrame()
    let distance = portrait ? 27 + 11 / this.camera.aspect : cinema ? 22.3 : 29.0
    let aim = portrait ? -2.65 : cinema ? -.02 : -.90
    this.heroDistance = 19
    if (frame && frame.bottom > frame.top + 36) {
      const height = this.host.clientHeight
      const available = frame.bottom - frame.top
      const diameter = Math.min(this.host.clientWidth * .72, available * .88)
      const center = frame.top + diameter / 2 + (available - diameter) * .61
      const slope = Math.tan(T.MathUtils.degToRad(this.camera.fov / 2))
      // 以可见区域的像素直径反推镜头距离，让标题和控件留在星球外侧。
      distance = Math.min(110, (RADIUS + .4) * Math.hypot(1, height / (diameter * slope)))
      aim = (center * 2 / height - 1) * distance * slope
      this.heroDistance = distance * .84
    }
    const focus = new T.Vector3(0, aim, 0)
    const eye = direction(cinema ? 15 : 13, cinema ? -10 : -4).multiplyScalar(distance)
    return { eye, focus, up: NORTH.clone() }
  }

  private sitePose(index: number, cinema: boolean): CameraPose {
    if (!index) { return this.overview(cinema) }
    const site = sites[index]
    const landmark = this.ruins.landmarks[index - 1]
    const scale = this.camera.aspect < .8 ? 1.25 : 1
    const eye = new T.Vector3(...site.eye).multiplyScalar(scale)
    if (cinema) { eye.x += .46 }
    return {
      eye: landmark.localToWorld(eye),
      focus: landmark.localToWorld(new T.Vector3(0, site.look, 0)),
      up: site.normal.clone(),
    }
  }

  goTo(index: number, cinema = false) {
    this.selected = index
    this.autoOrbit = !index && !cinema
    this.to(this.sitePose(index, cinema), this.reduceMotion ? 0 : cinema ? 1840 : 1450)
  }

  fly() {
    this.flight.start()
    this.inFlight = true
    this.autoOrbit = false
    const pose = this.flight.update(0, this.seconds)
    this.to(pose, this.reduceMotion ? 0 : 970)
  }

  land(index: number) {
    this.inFlight = false
    this.flight.setVisible(false)
    this.goTo(index)
  }

  private to(goal: CameraPose, duration: number) {
    this.needsDraw = true
    if (!duration) {
      this.transition = void 0
      this.pose = copyPose(goal)
      return
    }
    const from = copyPose(this.pose)
    const fromNormal = from.eye.clone().normalize()
    const toNormal = goal.eye.clone().normalize()
    this.transition = {
      from, to: copyPose(goal), start: performance.now(), duration,
      lift: Math.min(4.5, fromNormal.angleTo(toNormal) * 2.5),
      arc: new T.Quaternion().setFromUnitVectors(fromNormal, toNormal),
    }
  }

  private keepAboveSurface(eye: T.Vector3, margin: number) {
    const terrain = sampleTerrain(this.pivot.copy(eye).normalize()).height
    if (eye.length() < terrain + margin) { eye.setLength(terrain + margin) }
  }

  private apply() {
    this.camera.position.copy(this.pose.eye)
    this.camera.up.copy(this.pose.up)
    this.camera.lookAt(this.pose.focus)
    this.camera.updateMatrixWorld()
  }

  drag(dx: number, dy: number) {
    if (this.inFlight) {
      this.flight.viewDrag(dx, dy)
      return
    }
    this.autoOrbit = false
    this.needsDraw = true
    this.transition = void 0
    const { eye, focus, up } = this.pose
    const arm = this.offset.copy(eye).sub(focus)
    arm.applyAxisAngle(up, -dx * .0068)
    const side = this.rove.crossVectors(up, arm).normalize()
    const tilt = Math.asin(T.MathUtils.clamp(arm.dot(up) / arm.length(), -1, 1))
    const low = this.selected ? -.12 : -1.37
    const change = T.MathUtils.clamp(tilt + dy * .0057, low, 1.39) - tilt
    arm.applyAxisAngle(side, -change)
    eye.copy(focus).add(arm)
    this.keepAboveSurface(eye, .28)
  }

  zoom(ratio: number) {
    if (this.inFlight) {
      this.flight.zoom(ratio)
      return
    }
    this.autoOrbit = false
    this.needsDraw = true
    this.transition = void 0
    const { eye, focus } = this.pose
    const arm = this.offset.copy(eye).sub(focus)
    const min = this.selected ? .91 : 7.7
    const max = this.selected ? 18.6 : Math.min(117, Math.max(83, this.heroDistance * 1.7))
    arm.setLength(T.MathUtils.clamp(arm.length() * ratio, min, max))
    eye.copy(focus).add(arm)
    this.keepAboveSurface(eye, .27)
  }

  showingHero() {
    return this.selected === 0 && this.pose.eye.length() > this.heroDistance
  }

  projectLandmark(index: number) {
    const site = sites[index]
    if (!site || !index) { return null }
    this.marker.copy(this.ruins.landmarks[index - 1].position).addScaledVector(site.normal, site.look)
    if (this.camera.position.dot(site.normal) <= this.marker.dot(site.normal) - .13) { return null }
    this.marker.project(this.camera)
    if (this.marker.z < -1 || this.marker.z > 1 || Math.abs(this.marker.x) > 1.03 || Math.abs(this.marker.y) > 1.03) {
      return null
    }
    return {
      x: (.5 + this.marker.x * .5) * this.host.clientWidth,
      y: (.5 - this.marker.y * .5) * this.host.clientHeight,
    }
  }

  pick(x: number, y: number) {
    let nearest = 37
    let target = 0
    sites.forEach((_, index) => {
      const point = this.projectLandmark(index)
      if (!point) { return }
      const distance = Math.hypot(x - point.x, y - point.y)
      if (distance < nearest) {
        nearest = distance
        target = index
      }
    })
    return target
  }

  render(now: number, cinema: boolean) {
    const dt = this.last ? Math.min(.15, (now - this.last) / 1000) : 0
    this.last = now
    if (this.reduceMotion && !this.inFlight && !this.needsDraw) { return }
    this.needsDraw = false
    this.seconds += dt
    const flightPose = this.inFlight ? this.flight.update(dt, this.seconds) : null
    const transition = this.transition
    if (transition) {
      const t = T.MathUtils.clamp((now - transition.start) / transition.duration, 0, 1)
      const eased = t * t * (3 - 2 * t)
      const { from, to } = transition
      // 插值走球面弧线，机位位于星球两侧时镜头也不会穿过地表。
      this.arc.copy(this.identity).slerp(transition.arc, eased)
      this.pose.eye.copy(from.eye).normalize().applyQuaternion(this.arc)
        .multiplyScalar(T.MathUtils.lerp(from.eye.length(), to.eye.length(), eased) + Math.sin(t * Math.PI) * transition.lift)
      this.pose.focus.copy(from.focus).lerp(to.focus, eased)
      this.pose.up.copy(from.up).lerp(to.up, eased).normalize()
      this.keepAboveSurface(this.pose.eye, .20)
      if (t >= 1) { this.transition = void 0 }
    } else if (flightPose) {
      this.pose.eye.lerp(flightPose.eye, 1 - Math.exp(-dt * 7.8))
      this.pose.focus.lerp(flightPose.focus, 1 - Math.exp(-dt * 9.6))
      this.pose.up.lerp(flightPose.up, 1 - Math.exp(-dt * 7.8)).normalize()
      this.keepAboveSurface(this.pose.eye, .16)
    } else if (!this.reduceMotion && (this.autoOrbit || cinema)) {
      const amount = cinema ? .045 : .017
      this.offset.copy(this.pose.eye).sub(this.pose.focus).applyAxisAngle(this.pose.up, dt * amount)
      this.pose.eye.copy(this.pose.focus).add(this.offset)
    }
    if (flightPose) { this.flight.keepCameraClear(this.pose.eye) }

    if (!this.reduceMotion) {
      this.rings.orbit.rotation.y = .37 + this.seconds * .017
      this.clouds.group.rotation.y = this.seconds * .016
      this.ruins.update(this.seconds)
      this.sea.value = this.seconds
    }
    for (const { normal, material } of this.clouds.patches) {
      this.rove.copy(normal).applyAxisAngle(NORTH, this.clouds.group.rotation.y)
      const lit = Math.max(0, this.rove.dot(this.sunDirection))
      material.color.setRGB(.32 + .68 * lit, .41 + .59 * lit, .56 + .44 * lit)
    }
    this.atmosphere.visible = this.pose.eye.length() > 6.74
    this.apply()
    this.renderer.render(this.scene, this.camera)
  }

  wallpaper() {
    const { renderer } = this
    const width = this.host.clientWidth
    const height = this.host.clientHeight
    renderer.setPixelRatio(2)
    this.rings.stardust.uniforms.ratio.value = 2
    if (this.sky) { this.sky.uniforms.ratio.value = 2 }
    renderer.setSize(width, height, false)
    try {
      renderer.render(this.scene, this.camera)
      return new Promise<Blob>((resolve, reject) => {
        renderer.domElement.toBlob(blob => {
          if (blob) { resolve(blob) } else { reject(new Error('无法生成壁纸')) }
        }, 'image/png')
      })
    } finally {
      const ratio = this.pixelRatio()
      renderer.setPixelRatio(ratio)
      this.rings.stardust.uniforms.ratio.value = ratio
      if (this.sky) { this.sky.uniforms.ratio.value = ratio }
      renderer.setSize(width, height, false)
      this.needsDraw = true
    }
  }
}
