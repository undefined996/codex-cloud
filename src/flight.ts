import * as T from 'three'
import { NORTH, TAU, direction, sampleTerrain, sanctuaries, sites } from './atlas'

export type CameraPose = { eye: T.Vector3; focus: T.Vector3; up: T.Vector3 }

const route = new T.CatmullRomCurve3([
  direction(-38, 32), direction(-25, 22), direction(-10, 10), sites[2].normal, direction(10, -24),
  sites[1].normal, direction(46, -17), direction(52, 10), sites[3].normal,
  direction(26, 48), sites[5].normal, direction(-24, 44),
  direction(-47, 4), sites[4].normal, direction(-47, -53), direction(-64, -18),
], true, 'centripetal')

function shuttle() {
  const craft = new T.Group()
  const ivory = new T.MeshStandardMaterial({ color: '#e1d5bb', metalness: .19, roughness: .38, emissive: '#8c795e', emissiveIntensity: .27 })
  const gold = new T.MeshStandardMaterial({ color: '#b07a46', metalness: .29, roughness: .39, emissive: '#7f5b32', emissiveIntensity: .15 })
  const glass = new T.MeshPhysicalMaterial({ color: '#101e32', metalness: .72, roughness: .15, clearcoat: .8 })
  const hull = new T.Mesh(new T.SphereGeometry(1, 24, 16).scale(.086, .072, .235), ivory)
  const window = new T.Mesh(new T.SphereGeometry(1, 24, 16).scale(.051, .037, .154), glass)
  window.position.y = .053
  craft.add(hull, window)

  for (const side of [-1, 1]) {
    const wing = new T.Shape()
    wing.moveTo(0, .158)
    wing.quadraticCurveTo(side * .082, .082, side * .139, .035)
    wing.bezierCurveTo(side * .267, -.025, side * .343, -.031, side * .441, -.145)
    wing.quadraticCurveTo(side * .300, -.136, side * .145, -.116)
    wing.quadraticCurveTo(side * .070, -.178, 0, -.187)
    wing.closePath()
    const foil = new T.ExtrudeGeometry(wing, { depth: .006, bevelEnabled: true, bevelThickness: .009, bevelSize: .006, bevelSegments: 2, curveSegments: 10 })
    foil.rotateX(Math.PI / 2)
    craft.add(new T.Mesh(foil, ivory))

    const filigree = new T.CatmullRomCurve3([
      new T.Vector3(side * .072, .016, .133), new T.Vector3(side * .134, .015, .032),
      new T.Vector3(side * .254, .014, -.038), new T.Vector3(side * .419, .012, -.138),
      new T.Vector3(side * .268, .013, -.106), new T.Vector3(side * .115, .014, -.112),
    ])
    craft.add(new T.Mesh(new T.TubeGeometry(filigree, 18, .006, 5), gold))
    const position = new T.Vector3(side * .411, .007, -.132)
    craft.add(new T.Mesh(new T.SphereGeometry(.010, 7, 5).translate(position.x, position.y, position.z),
      new T.MeshBasicMaterial({ color: '#c6f5ff', toneMapped: false })))
  }

  const collar = new T.Mesh(new T.TorusGeometry(.059, .011, 8, 32), gold)
  collar.position.set(0, -.012, -.197)
  craft.add(collar)
  const flame = new T.Mesh(
    new T.ConeGeometry(.047, .53, 20, 1).rotateX(-Math.PI / 2).translate(0, -.012, -.46),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { time: { value: 0 } },
      vertexShader: `
        varying float z;
        void main() { z = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        varying float z;
        uniform float time;
        void main() {
          float hot = smoothstep(-.70, -.24, z);
          vec3 color = mix(vec3(.35, .58, 1.), vec3(1., .92, .66), hot);
          gl_FragColor = vec4(color, hot * (.75 + sin(time * 17. + z * 38.) * .18));
        }
      `,
    }),
  )
  craft.add(flame)
  const pulse = new T.Mesh(
    new T.TorusGeometry(.122, .0037, 6, 44),
    new T.MeshBasicMaterial({ color: '#b0d9ff', transparent: true, opacity: .54, blending: T.AdditiveBlending, depthWrite: false }),
  )
  craft.add(pulse)
  craft.scale.setScalar(.65)
  return { craft, flame, pulse }
}

const trailLength = 76

function makeTrail() {
  const geometry = new T.BufferGeometry()
  const coordinates = new Float32Array(trailLength * 3)
  const position = new T.BufferAttribute(coordinates, 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('fade', new T.Float32BufferAttribute(
    Array.from({ length: trailLength }, (_, i) => (1 - i / trailLength) ** 1.45), 1,
  ))
  const line = new T.Line(geometry, new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      attribute float fade;
      varying float life;
      void main() { life = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
    `,
    fragmentShader: `
      varying float life;
      void main() {
        gl_FragColor = vec4(mix(vec3(.24,.52,1.), vec3(.84,.94,1.), life), life * .88);
      }
    `,
  }))
  line.frustumCulled = false
  return { line, position, coordinates }
}

export class Flight {
  readonly awakened = new Set<number>()
  readonly model = shuttle()
  readonly trails = [makeTrail(), makeTrail()]
  chasing = true
  autopilot = true
  wind = false
  private keys = new Set<string>()
  private taps = new Set<string>()
  private radial = new T.Vector3()
  private forward = new T.Vector3()
  private right = new T.Vector3()
  private work = new T.Vector3()
  private matrix = new T.Matrix4()
  private pose: CameraPose = { eye: new T.Vector3(), focus: new T.Vector3(), up: new T.Vector3() }
  private pathPosition = 0
  private height = 0
  private tilt = 0
  private yaw = 0
  private pitch = 0
  private distance = 1
  private trailClock = 0
  private initialized = false

  constructor(scene: T.Scene, private onAwaken: (name: string) => void) {
    scene.add(this.model.craft, ...this.trails.map(streak => streak.line))
    this.setVisible(false)
  }

  start() {
    this.clearInput()
    this.awakened.clear()
    this.chasing = true
    this.autopilot = true
    this.pathPosition = 0
    this.center()
    this.seedRoute()
    this.setVisible(true)
  }

  setVisible(show: boolean) {
    this.model.craft.visible = show
    for (const streak of this.trails) { streak.line.visible = show }
    if (!show) { this.clearInput() }
  }

  press(key: string) {
    this.autopilot = false
    this.keys.add(key)
    // 渲染帧之间的短按也要保留一次操控输入。
    this.taps.add(key)
  }

  release(key: string) {
    this.keys.delete(key)
  }

  clearInput() {
    this.keys.clear()
    this.taps.clear()
  }

  center() {
    this.yaw = 0
    this.pitch = 0
    this.distance = 1
  }

  viewDrag(x: number, y: number) {
    this.yaw = T.MathUtils.euclideanModulo(this.yaw - x * .006 + Math.PI, TAU) - Math.PI
    this.pitch = T.MathUtils.clamp(this.pitch + y * .004, -.30, 1.04)
  }

  zoom(factor: number) {
    this.distance = T.MathUtils.clamp(this.distance * factor, .69, 2.65)
  }

  resume() {
    let nearest = -Infinity
    for (let i = 0; i < 192; i++) {
      const t = i / 192
      const closeness = route.getPointAt(t, this.work).normalize().dot(this.radial)
      if (closeness > nearest) {
        this.pathPosition = t
        nearest = closeness
      }
    }
    this.clearInput()
    this.autopilot = true
    this.seedRoute()
  }

  private seedRoute() {
    route.getPointAt(this.pathPosition, this.radial).normalize()
    route.getTangentAt(this.pathPosition, this.forward)
    this.forward.addScaledVector(this.radial, -this.forward.dot(this.radial)).normalize()
    this.height = sampleTerrain(this.radial).height + .66
    this.initialized = false
  }

  update(dt: number, time: number): CameraPose {
    const pressed = (key: string) => this.keys.has(key) || this.taps.has(key)
    const left = pressed('a') || pressed('arrowleft')
    const right = pressed('d') || pressed('arrowright')
    const boost = pressed('w') || pressed('arrowup')
    const reverse = pressed('s') || pressed('arrowdown')
    this.taps.clear()
    const turn = Number(left) - Number(right)
    if (this.autopilot) {
      this.pathPosition = (this.pathPosition + dt * .031) % 1
      route.getPointAt(this.pathPosition, this.radial).normalize()
      route.getTangentAt(this.pathPosition, this.forward)
    } else {
      this.forward.applyAxisAngle(this.radial, turn * dt * 1.36)
      const speed = boost ? .57 : reverse ? -.22 : .217
      this.radial.addScaledVector(this.forward, speed * dt).normalize()
    }
    this.forward.addScaledVector(this.radial, -this.forward.dot(this.radial)).normalize()
    this.right.crossVectors(this.radial, this.forward).normalize()
    const surface = sampleTerrain(this.radial).height
    const ahead = this.work.copy(this.radial).addScaledVector(this.forward, .098).normalize()
    const clearance = Math.max(surface, sampleTerrain(ahead).height - .13)
    const target = clearance + .67
    this.height = Math.max(surface + .47, T.MathUtils.damp(this.height, target, 5.5, dt))
    this.tilt = T.MathUtils.damp(this.tilt, turn * .46, 5.5, dt)

    const { craft, flame, pulse } = this.model
    craft.position.copy(this.radial).multiplyScalar(this.height + .023 * Math.sin(time * 3.5))
    craft.quaternion.setFromRotationMatrix(this.matrix.makeBasis(this.right, this.radial, this.forward))
    craft.rotateZ(this.tilt)
    flame.material.uniforms.time.value = time
    const pulsePhase = (time * 1.39) % 1
    pulse.position.set(0, -.013, -.23 - pulsePhase * .61)
    pulse.scale.setScalar(.5 + pulsePhase * 1.22)
    pulse.material.opacity = (1 - pulsePhase) * .59
    craft.updateMatrixWorld()

    this.trailClock += dt
    if (this.trailClock > .022 || !this.initialized) {
      for (let i = 0; i < this.trails.length; i++) {
        const { position, coordinates } = this.trails[i]
        this.work.set(i === 0 ? -.420 : .420, .010, -.140)
        craft.localToWorld(this.work)
        if (!this.initialized) {
          for (let j = 0; j < trailLength; j++) {
            position.setXYZ(j, this.work.x, this.work.y, this.work.z)
          }
        } else {
          coordinates.copyWithin(3, 0, coordinates.length - 3)
          position.setXYZ(0, this.work.x, this.work.y, this.work.z)
        }
        position.needsUpdate = true
      }
      this.trailClock = 0
    }
    this.initialized = true

    for (const id of sanctuaries) {
      if (this.radial.dot(sites[id].normal) > .981 && !this.awakened.has(id)) {
        this.awakened.add(id)
        this.onAwaken(sites[id].name)
      }
    }

    const eye = this.pose.eye
    const back = this.work.copy(this.forward).negate().applyAxisAngle(this.radial, this.yaw + (this.chasing ? 0 : .97))
    eye.copy(craft.position).addScaledVector(back, (this.chasing ? 1.97 : 2.13) * this.distance)
      .addScaledVector(this.radial, (.64 + this.pitch) * this.distance)
    const eyeSurface = sampleTerrain(ahead.copy(eye).normalize()).height
    if (eye.length() < eyeSurface + .18) { eye.setLength(eyeSurface + .18) }
    this.pose.focus.copy(craft.position).addScaledVector(this.forward, this.chasing ? .57 : .18)
      .addScaledVector(this.radial, -.19)
    this.pose.up.copy(this.radial)
    return this.pose
  }
}
