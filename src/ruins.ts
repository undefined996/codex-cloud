import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NORTH, TAU, basins, direction, ground, randomSource, sites } from './atlas'
import { stoneGrain } from './surface'

const sand = '#ad7951'
const rim = '#d6a374'
const dark = '#6e4937'
const bronze = '#b68451'
const pale = '#b5a48a'
const basalt = '#605551'

const stone = stoneGrain(new T.MeshStandardMaterial({ vertexColors: true, roughness: .91 }), .53, 106)
const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: .27, roughness: .43 })
const fire = new T.MeshBasicMaterial({ color: '#ffd589', toneMapped: false })
const blueLight = new T.MeshBasicMaterial({ color: '#a4edff', toneMapped: false })
const stoneGroups = [stone, metal, fire, blueLight]

class Ruin {
  private parts: T.BufferGeometry[][] = stoneGroups.map(() => [])
  constructor(readonly object: T.Group) {}

  piece(geometry: T.BufferGeometry, color: string, x = 0, y = 0, z = 0, material = 0) {
    const surface = geometry.index ? geometry.toNonIndexed() : geometry
    if (surface !== geometry) { geometry.dispose() }
    surface.translate(x, y, z)
    const tint = new T.Color(color)
    const vertices = surface.attributes.position.count
    const colors = new Float32Array(vertices * 3)
    for (let i = 0; i < vertices; i++) {
      colors.set([tint.r, tint.g, tint.b], i * 3)
    }
    surface.setAttribute('color', new T.BufferAttribute(colors, 3))
    this.parts[material].push(surface)
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, heading = 0, material = 0) {
    this.piece(new T.BoxGeometry(w, h, d).rotateY(heading), color, x, y, z, material)
  }

  tier(top: number, bottom: number, h: number, y: number, color: string, segments = 12) {
    this.piece(new T.CylinderGeometry(top, bottom, h, segments).rotateY(Math.PI / segments), color, 0, y)
  }

  ring(r: number, thick: number, x: number, y: number, z: number, color: string, material = 1) {
    this.piece(new T.TorusGeometry(r, thick, 8, 68), color, x, y, z, material)
  }

  lamp(x: number, y: number, z: number, size = .018) {
    this.piece(new T.CylinderGeometry(size * 1.4, size * .8, size, 8), dark, x, y, z)
    this.piece(new T.IcosahedronGeometry(size, 0).scale(.82, 1.6, .82), '#fff', x, y + size, z, 2)
  }

  finish(castsShadow = true) {
    this.parts.forEach((parts, index) => {
      if (!parts.length) { return }
      const mesh = new T.Mesh(mergeGeometries(parts), stoneGroups[index])
      mesh.castShadow = castsShadow && index === 0
      mesh.receiveShadow = castsShadow && index < 2
      this.object.add(mesh)
      parts.forEach(part => part.dispose())
    })
    return this.object
  }
}

function anchor(normal: T.Vector3, heading = 0, offset = -.022) {
  const object = new T.Group()
  object.position.copy(ground(normal, offset))
  object.quaternion.setFromUnitVectors(NORTH, normal).multiply(
    new T.Quaternion().setFromAxisAngle(NORTH, T.MathUtils.degToRad(heading)),
  )
  return object
}

function steps(b: Ruin, width: number, depth: number, count: number, color = sand) {
  for (let i = 0; i < count; i++) {
    const offset = count - 1 - i
    b.box(width - i * .077, .044, depth - i * .063, 0, .022 + i * .045, -.013 * i, i % 2 ? rim : color)
    if (offset > 0) {
      b.box(.205 - i * .011, .034, .135 + offset * .045, 0, .022 + i * .044, depth * .41 + offset * .018, color)
    }
  }
}

function sundial(b: Ruin) {
  steps(b, 1.00, .82, 7)
  const top = .34
  b.box(.51, .054, .37, 0, top, -.10, rim)
  for (const side of [-1, 1]) {
    b.box(.10, .20, .21, side * .20, .425, -.087, dark)
    b.box(.13, .04, .25, side * .20, .365, -.087, rim)
    b.piece(new T.CylinderGeometry(.043, .072, .27, 4).rotateZ(side * -.21), sand, side * .195, .49, -.105)
    b.lamp(side * .246, .045, .48, .020)
    for (let i = 0; i < 9; i++) {
      b.box(.027, .014, .006, side * .22 + (i - 4) * .04, .087, .371, dark)
    }
  }
  const y = .67
  const z = -.066
  b.ring(.244, .044, 0, y, z, sand, 0)
  b.ring(.274, .015, 0, y, z + .030, rim)
  b.ring(.215, .013, 0, y, z + .036, bronze)
  b.piece(new T.CylinderGeometry(.202, .202, .029, 40).rotateX(Math.PI / 2), '#d4bd94', 0, y, z - .016)
  for (let i = 0; i < 30; i++) {
    const angle = i / 30 * TAU
    const length = i % 5 === 0 ? .027 : .017
    b.piece(new T.BoxGeometry(.007, length, .008).rotateZ(angle), dark, -Math.sin(angle) * .187, y + Math.cos(angle) * .187, z + .008)
  }
  const needle = new T.ConeGeometry(.076, .206, 3).rotateZ(-.67).rotateX(.51)
  b.piece(needle, '#6b4229', .016, y + .006, z + .074, 1)
}

function observatory(b: Ruin) {
  b.tier(.44, .48, .08, .027, dark)
  b.tier(.403, .445, .057, .086, rim)
  b.tier(.36, .40, .126, .168, sand)
  b.tier(.35, .407, .048, .258, pale)
  b.tier(.26, .30, .089, .293, dark)
  b.tier(.173, .227, .68, .607, '#95785c')
  for (let level = 0; level < 12; level++) {
    const height = .34 + level * .049
    b.tier(.229 - level * .0042, .229 - level * .0042, .008, height, level % 4 === 0 ? pale : '#89705c')
  }
  for (let rib = 0; rib < 8; rib++) {
    const t = rib * TAU / 8
    const dx = Math.sin(t)
    const dz = Math.cos(t)
    b.box(.070, .51, .034, dx * .192, .594, dz * .192, pale, t)
    b.box(.023, .133, .008, dx * .211, .609, dz * .211, '#403a3b', t)
    b.box(.048, .123, .020, dx * .174, 1.015, dz * .174, sand, t)
    b.box(.116, .099, .055, dx * .365, .171, dz * .365, pale, t)
  }
  b.tier(.210, .19, .042, .901, pale)
  b.tier(.202, .210, .053, .952, dark)
  b.tier(.188, .193, .034, 1.088, rim)
  b.tier(.077, .202, .081, 1.145, bronze)
  b.tier(.067, .086, .029, 1.197, '#e1b17a')
  b.piece(new T.CylinderGeometry(.079, .079, .106, 10), '#fff', 0, 1.013, 0, 2)
  b.lamp(-.43, .022, .27)
  b.lamp(.43, .022, .27)
  b.finish()
  const armillary = new T.Group()
  armillary.position.y = 1.348
  const brass = new T.MeshStandardMaterial({ color: '#dba768', metalness: .38, roughness: .33 })
  for (let i = 0; i < 3; i++) {
    const hoop = new T.Mesh(new T.TorusGeometry(.141 - i * .012, .0066, 7, 50), brass)
    hoop.rotation.set(.21 + i * .94, .13 + i * .75, i * .76)
    armillary.add(hoop)
  }
  const bead = new T.Mesh(new T.IcosahedronGeometry(.030, 1), fire)
  armillary.add(bead)
  b.object.add(armillary)
  return armillary
}

function stargate(b: Ruin) {
  steps(b, 1.06, .59, 5, '#8b8982')
  for (const side of [-1, 1]) {
    const x = side * .43
    b.box(.20, .083, .44, x, .224, -.12, dark)
    b.box(.18, .049, .422, x, .283, -.12, pale)
    const tower = new T.CylinderGeometry(.072, .119, .60, 4).rotateY(Math.PI / 4).rotateZ(side * -.10)
    b.piece(tower, '#8f908f', x, .565, -.15)
    b.box(.17, .085, .183, x, .861, -.15, pale, side * .08)
    b.piece(new T.CylinderGeometry(.059, .093, .154, 4).rotateY(.65), '#9c9488', x, .956, -.15)
    for (let i = 0; i < 8; i++) {
      b.box(.031, .014, .004, x, .408 + i * .043, -.054, i % 2 ? bronze : '#71788a', 0, 1)
    }
    b.lamp(x * .87, .200, .218, .027)
  }
  b.ring(.321, .053, 0, .619, -.108, '#706263', 0)
  b.ring(.332, .015, 0, .619, -.053, bronze)
  b.ring(.280, .013, 0, .619, -.051, '#d4ad7b')
  for (let i = 0; i < 26; i++) {
    const angle = i / 26 * TAU
    b.piece(new T.BoxGeometry(.025, .057, .023).rotateZ(angle), i % 2 ? '#a08770' : '#827970',
      -.325 * Math.sin(angle), .619 + .325 * Math.cos(angle), -.095)
  }
  b.finish()
  const portal = new T.Group()
  portal.position.set(0, .619, -.072)
  const bronzeMat = new T.MeshStandardMaterial({ color: '#cfad7d', metalness: .30, roughness: .56 })
  const inner = new T.Mesh(new T.TorusGeometry(.235, .020, 9, 66), bronzeMat)
  const innerAccent = new T.Mesh(new T.TorusGeometry(.209, .004, 5, 64), blueLight)
  innerAccent.position.z = .020
  portal.add(inner, innerAccent)
  b.object.add(portal)
  return portal
}

function monoliths(b: Ruin) {
  b.tier(.563, .61, .081, .018, '#634332', 10)
  b.tier(.54, .56, .055, .082, sand, 10)
  b.tier(.484, .51, .055, .13, dark, 10)
  b.tier(.47, .484, .026, .169, basalt, 10)
  const rand = randomSource(93)
  for (let i = 0; i < 7; i++) {
    const t = (i + .23) * TAU / 7
    const x = Math.sin(t) * .405
    const z = Math.cos(t) * .405
    const height = .48 + rand() * .285
    b.box(.158, .066, .145, x, .188, z, sand, t)
    b.box(.127, .035, .124, x, .23, z, '#baa187', t)
    const monolith = new T.CylinderGeometry(.024, .054, height, 4).rotateY(t + .78)
    b.piece(monolith, i % 2 ? '#5d4b45' : '#757074', x, .24 + height / 2, z)
    b.piece(new T.ConeGeometry(.035, .103, 4).rotateY(t + .78), '#8c6b52', x, .27 + height, z)
    for (let k = 0; k < 6; k++) {
      b.box(.015, .010, .007, x + .045 * Math.sin(t), .345 + k * height / 8, z + .045 * Math.cos(t), '#b28e64', t)
    }
  }
  b.piece(new T.CylinderGeometry(.046, .087, .72, 5), '#554c4c', 0, .50)
  b.piece(new T.ConeGeometry(.049, .144, 5), '#9b7855', 0, .932)
  b.box(.20, .056, .51, 0, .054, .54, sand)
  b.box(.223, .038, .276, 0, .099, .426, pale)
  b.lamp(.132, .12, .36, .025)
  b.lamp(-.132, .12, .36, .025)
}

function arch(b: Ruin, x: number, y: number, z: number, radius: number, material: string) {
  const rings = 11
  const thickness = radius * .26
  for (let i = 0; i < rings; i++) {
    const angle = (i + .5) / rings * Math.PI
    const tile = new T.BoxGeometry(radius * .28, thickness, radius * .51).rotateZ(angle - Math.PI / 2)
    b.piece(tile, i % 3 === 2 ? pale : material, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      b.box(radius * .32, y * .23, radius * .60, x + side * radius, y * (.10 + i * .24), z, i % 3 ? material : rim)
    }
    b.box(radius * .48, radius * .13, radius * .65, x + side * radius, y, z, pale)
  }
}

function flowerCourt(b: Ruin) {
  b.tier(.52, .59, .039, .014, '#9b8978')
  b.tier(.48, .537, .025, .049, pale)
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .193
    arch(b, x, .137, -.14, .105, '#a48a6a')
    b.box(.073, .03, .093, x, .327, -.14, pale)
  }
  b.box(1.05, .048, .126, 0, .307, -.14, '#ac9279')
  b.box(.961, .023, .108, 0, .348, -.14, dark)
  b.tier(.126, .158, .048, .067, rim, 12)
  b.tier(.116, .127, .038, .097, '#789ca0')
  b.lamp(.39, .067, .23)
  b.lamp(-.39, .067, .23)
}

function smallSettlement(b: Ruin, seed: number) {
  const rnd = randomSource(seed)
  const radius = .20 + rnd() * .135
  b.tier(radius, radius * 1.24, .048, .016, dark, 9)
  b.tier(radius * .94, radius, .030, .050, sand, 9)
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7
    const h = .038 + rnd() ** 2 * .115
    const w = .047 + rnd() * .064
    const x = Math.sin(a) * radius * .72
    const z = Math.cos(a) * radius * .72
    b.box(w, h, .08, x, .062 + h * .5, z, i % 2 ? dark : sand, a)
    b.box(w + .012, .012, .09, x, .066 + h, z, rim, a)
    b.box(.015, .015, .009, x + .044 * Math.sin(a), .074 + h * .42, z + .044 * Math.cos(a), '#453127', a)
  }
  if (seed % 2 === 0) {
    b.lamp(.01, .073, .08, .017)
  } else {
    b.tier(.102, .133, .057, .092, sand, 8)
    b.tier(.068, .092, .033, .13, pale, 8)
  }
}

function mesa(b: Ruin, width: number, height: number, seed: number) {
  const rnd = randomSource(seed)
  const count = 8
  for (let i = 0; i < count; i++) {
    const upper = width * (1 - .37 * i / count)
    const tier = new T.CylinderGeometry(upper * .87, upper, height / count + .017, 8, 1)
    const vertices = tier.attributes.position
    for (let j = 0; j < vertices.count; j++) {
      const x = vertices.getX(j)
      const z = vertices.getZ(j)
      const angle = Math.atan2(z, x)
      const crag = 1 + Math.sin(angle * 5 + seed) * .137 + Math.cos(angle * 3 + seed) * .17
      vertices.setXYZ(j, x * crag * (1.1 + seed % 3 * .13), vertices.getY(j) + Math.sin(angle * 4) * .013, z * crag * .72)
    }
    tier.computeVertexNormals()
    tier.translate(i * .013, 0, i * -.010)
    b.piece(tier, rnd() > .5 ? '#9c5d3f' : '#ac734f', 0, i * height / count)
  }
  for (let i = 0; i < 7; i++) {
    const angle = rnd() * TAU
    const r = width * (.80 + rnd() * .25)
    b.piece(new T.IcosahedronGeometry(width * .12, 0).scale(1.4, 1, .7), i % 2 ? sand : dark,
      Math.sin(angle) * r, .018, Math.cos(angle) * r)
  }
}

function path(scene: T.Scene, points: T.Vector3[], width: number) {
  const curve = new T.CatmullRomCurve3(points)
  const attributes: number[] = []
  const uv: number[] = []
  const faces: number[] = []
  for (let i = 0; i <= 95; i++) {
    const t = i / 95
    const pin = curve.getPoint(t).normalize()
    const tangent = curve.getTangent(t).normalize()
    const along = new T.Vector3().crossVectors(tangent, pin).normalize()
    for (const side of [-1, 1]) {
      const direction = pin.clone().addScaledVector(along, side * width * (.69 + Math.sin(i * .38) * .24)).normalize()
      const point = ground(direction, .013)
      attributes.push(point.x, point.y, point.z)
      uv.push(side * .5 + .5, t)
    }
    if (i !== 95) {
      const n = i * 2
      faces.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(attributes, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    color: '#9b7e55', roughness: .98, transparent: true, depthWrite: false, side: T.DoubleSide,
  })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTrail;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrail = uv;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTrail;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= .53 * smoothstep(.03, .25, vTrail.x) * (1. - smoothstep(.73, .97, vTrail.x));')
  }
  scene.add(new T.Mesh(geometry, material))
}

function makeSails(scene: T.Scene) {
  const cloth = new T.MeshStandardMaterial({ color: '#f5e0bd', roughness: .95, side: T.DoubleSide })
  const timber = new T.MeshStandardMaterial({ color: '#73513f', roughness: .88 })
  const boats: { boat: T.Group; lake: typeof basins[number]; phase: number }[] = []
  for (const index of [0, 0, 1, 1, 1, 3, 4, 5]) {
    const lake = basins[index]
    const boat = new T.Group()
    const hull = new T.Mesh(new T.CylinderGeometry(.041, .025, .023, 5).scale(.61, 1, 1.58), timber)
    const mast = new T.Mesh(new T.CylinderGeometry(.0016, .0026, .105, 5).translate(0, .057, .004), timber)
    const sail = new T.BufferGeometry()
    sail.setAttribute('position', new T.Float32BufferAttribute([
      .003, .026, -.047, .015, .074, -.025, .002, .103, .004,
      .003, .026, -.047, .002, .103, .004, .003, .026, .003,
      -.001, .028, .007, .001, .092, .007, .013, .026, .051,
    ], 3))
    sail.computeVertexNormals()
    boat.add(hull, mast, new T.Mesh(sail, cloth))
    scene.add(boat)
    boats.push({ boat, lake, phase: boats.length * 2.399 })
  }
  return boats
}

export function makeRuins(scene: T.Scene) {
  const landmarks = sites.slice(1).map(site => {
    const monument = new Ruin(anchor(site.normal, site.heading))
    scene.add(monument.object)
    return monument
  })
  sundial(landmarks[0])
  const armillary = observatory(landmarks[1])
  const portal = stargate(landmarks[2])
  monoliths(landmarks[3])
  flowerCourt(landmarks[4])
  for (const index of [0, 3, 4]) { landmarks[index].finish() }
  const monuments = landmarks.map(entry => entry.object)
  const structures = [...monuments]

  const settlements = [
    [10, -62], [1, -33], [15, 24], [-17, 24], [-19, -27], [-41, -16], [-48, 18], [-36, 38], [-48, 59],
    [25, 66], [39, 88], [2, 101], [-12, 116], [15, -133], [41, -114], [-25, -126], [41, 144], [-39, 139],
    [3, -85], [23, -8],
  ]
  settlements.forEach(([lat, lon], i) => {
    const object = new Ruin(anchor(direction(lat, lon), i * 93.5, -.026))
    smallSettlement(object, i + 147)
    scene.add(object.finish())
    structures.push(object.object)
  })

  const mesas = [
    [25, -53, .30, .20], [-12, -49, .35, .22], [-35, -17, .26, .18], [10, -27, .21, .24],
    [21, 22, .32, .26], [4, 32, .25, .26], [-12, 39, .22, .17], [-42, 36, .26, .19],
    [25, 56, .31, .19], [-23, -76, .31, .19], [42, -127, .33, .25], [-44, 113, .34, .23],
  ]
  mesas.forEach(([lat, lon, width, height], i) => {
    const object = new Ruin(anchor(direction(lat, lon), i * 113.7, -.011))
    mesa(object, width, height, i + 51)
    scene.add(object.finish())
    structures.push(object.object)
  })

  for (const [lat, lon, angle] of [[-20, 15, -17], [-4, 74, 42]]) {
    const bridge = new Ruin(anchor(direction(lat, lon), angle, -.045))
    for (const x of [-.22, 0, .22]) {
      arch(bridge, x, .123, 0, .11, sand)
    }
    bridge.box(.73, .047, .105, 0, .268, 0, pale)
    bridge.box(.735, .022, .013, 0, .300, .053, dark)
    bridge.box(.735, .022, .013, 0, .300, -.053, dark)
    scene.add(bridge.finish())
    structures.push(bridge.object)
  }

  path(scene, [sites[1].normal, direction(17, -30), direction(4, -28), sites[2].normal], .021)
  path(scene, [sites[2].normal, direction(-16, -28), direction(-27, -28), sites[4].normal], .018)
  path(scene, [sites[3].normal, direction(32, 46), direction(20, 40), sites[5].normal], .018)

  const boats = makeSails(scene)
  const up = new T.Quaternion()
  const heading = new T.Quaternion()
  const position = new T.Vector3()
  return {
    landmarks: monuments,
    structures,
    update(time: number) {
      armillary.rotation.y = time * .43
      portal.rotation.set(.25 * Math.sin(time * .68), time * .62, time * .22)
      for (const { boat, lake, phase } of boats) {
        const angle = phase + time * .052
        position.copy(lake.normal)
          .addScaledVector(lake.east, Math.sin(angle) * lake.width * .55)
          .addScaledVector(lake.north, Math.cos(angle) * lake.length * .48).normalize()
        boat.position.copy(position).multiplyScalar(lake.level + .010 + Math.sin(time * 2 + phase) * .004)
        boat.quaternion.copy(up.setFromUnitVectors(NORTH, position)).multiply(heading.setFromAxisAngle(NORTH, angle + .8))
      }
    },
  }
}
