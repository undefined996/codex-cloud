import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { NORTH, TAU, direction, randomSource, smooth } from './atlas'
import nebulaUrl from './assets/nebula.webp'

const transparentVertex = `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

function pointMaterial(ratio: number, inOrbit: boolean) {
  return new T.ShaderMaterial({
    uniforms: { ratio: { value: ratio }, perspectiveSize: { value: inOrbit ? 1 : 0 } },
    vertexShader: `
      attribute float weight;
      attribute vec3 tint;
      varying vec3 vTint;
      varying float power;
      uniform float ratio;
      uniform float perspectiveSize;

      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * eye;
        float depth = max(1.0, -eye.z);
        gl_PointSize = clamp(.5 + weight * 4.8, 1.0, 14.0) * ratio
          * mix(1.0, clamp(17.0 / depth, .58, 2.4), perspectiveSize);
        vTint = tint;
        power = clamp(.27 + weight * .42, .23, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      varying float power;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float glow = exp(-d * d * 5.9) * .42 + exp(-d * d * 19.4) * .58;
        gl_FragColor = vec4(vTint, glow * power * smoothstep(1., .65, d));
      }
    `,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
}

function pointGeometry(positions: number[], tints: number[], weights: number[]) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('tint', new T.Float32BufferAttribute(tints, 3))
  geometry.setAttribute('weight', new T.Float32BufferAttribute(weights, 1))
  return geometry
}

export async function makeSky(scene: T.Scene, ratio: number) {
  const map = await new T.TextureLoader().loadAsync(nebulaUrl)
  map.colorSpace = T.SRGBColorSpace
  const sky = new T.Mesh(
    new T.SphereGeometry(144, 56, 30),
    new T.MeshBasicMaterial({ map, side: T.BackSide, toneMapped: false, depthWrite: false }),
  )
  sky.renderOrder = -10
  scene.add(sky)

  const rand = randomSource(21562)
  const starPositions: number[] = []
  const tints: number[] = []
  const sizes: number[] = []
  for (let i = 0; i < 4160; i++) {
    const y = -1 + rand() * 2
    const sweep = rand() * TAU
    const horizontal = Math.sqrt(1 - y * y) * 115
    starPositions.push(horizontal * Math.sin(sweep), y * 115, horizontal * Math.cos(sweep))
    const warm = rand()
    tints.push(.67 + warm * .3, .76 + rand() * .20, 1 - warm * .23)
    const focusStar = i % 41 === 0
    sizes.push(focusStar ? 1.24 + rand() * .94 : .16 + rand() ** 3 * .56)
  }
  const material = pointMaterial(ratio, false)
  scene.add(new T.Points(pointGeometry(starPositions, tints, sizes), material))
  return material
}

function brokenRock(seed: number) {
  const rand = randomSource(seed)
  const noise = new ImprovedNoise()
  const geo = new T.IcosahedronGeometry(1, 1)
  const positions = geo.attributes.position
  const colors = new Float32Array(positions.count * 3)
  for (let index = 0; index < positions.count; index += 3) {
    const brightness = .56 + rand() * .44
    for (let j = index; j < index + 3; j++) {
      const x = positions.getX(j)
      const y = positions.getY(j)
      const z = positions.getZ(j)
      const length = .83 + noise.noise(x * 2 + seed, y * 2, z * 1.8) * .34
      positions.setXYZ(j, x * length, y * length, z * length)
      colors.set([brightness, brightness * .96, brightness * .94], j * 3)
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

export function makeRings(scene: T.Scene, ratio: number) {
  const axis = new T.Vector3(.38, .865, .329).normalize()
  const pivot = new T.Group()
  pivot.quaternion.setFromUnitVectors(NORTH, axis)
  scene.add(pivot)
  const orbit = new T.Group()
  orbit.rotation.y = .37
  pivot.add(orbit)
  const bands = [
    { radius: 10.14, width: .50, strength: .73 },
    { radius: 11.22, width: .46, strength: .55 },
  ]
  for (const band of bands) {
    const width = band.width * 1.63
    const dust = new T.Mesh(
      new T.RingGeometry(band.radius - width, band.radius + width, 260, 8),
      new T.ShaderMaterial({
        uniforms: {
          center: { value: band.radius }, width: { value: width },
          strength: { value: band.strength },
        },
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader: transparentVertex,
        fragmentShader: `
          varying vec3 vLocal;
          uniform float center;
          uniform float width;
          uniform float strength;

          void main() {
            float radial = (length(vLocal.xy) - center) / width;
            float angle = atan(vLocal.y, vLocal.x);
            float ripple = sin(angle * 11. + 1.) * .11 + cos(angle * 27.) * .045;
            float belt = exp(-pow((radial - ripple) * 2.7, 2.));
            float filament = exp(-pow((radial + .31 + ripple) * 9.3, 2.));
            float streaks = .79 + .12 * sin(angle * 37. + radial * 14.) + .09 * sin(angle * 131.);
            float cap = 1. - smoothstep(.67, 1., abs(radial));
            float glow = (belt * .41 + filament * .15) * streaks * cap * strength;
            vec3 tint = mix(vec3(.26, .38, .64), vec3(.47, .47, .60), .5 + .5 * sin(angle - .8));
            gl_FragColor = vec4(tint, glow);
          }
        `,
      }),
    )
    dust.rotation.x = -Math.PI / 2
    orbit.add(dust)
  }

  const random = randomSource(1029)
  const positions: number[] = []
  const tints: number[] = []
  const weights: number[] = []
  for (let i = 0; i < 8540; i++) {
    const band = bands[i % 4 === 0 ? 1 : 0]
    const theta = random() * TAU
    const scatter = (random() + random() + random() - 1.5) * band.width
    const radius = band.radius + scatter - (i % 9 === 0 ? random() * 1.92 : 0)
    positions.push(Math.cos(theta) * radius, (random() - .5) * .18, Math.sin(theta) * radius)
    const warm = random()
    tints.push(.62 + warm * .24, .69 + warm * .22, .96)
    weights.push(.10 + random() ** 4 * .59)
  }
  const stardust = pointMaterial(ratio, true)
  const particles = new T.Points(pointGeometry(positions, tints, weights), stardust)
  orbit.add(particles)

  const dummy = new T.Object3D()
  const tint = new T.Color()
  const ashes = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .97, vertexColors: true })
  const boulders = [1110, 540, 260].map((count, index) => {
    const instanced = new T.InstancedMesh(brokenRock(4 + index * 21), ashes, count)
    for (let i = 0; i < count; i++) {
      const band = bands[random() > .35 ? 0 : 1]
      const t = random() * TAU
      const r = band.radius + (random() + random() - 1) * band.width * 1.15
      const size = .012 + random() ** 5.3 * (i % 43 === 0 ? .169 : .096)
      dummy.position.set(Math.cos(t) * r, (random() - .5) * .24, Math.sin(t) * r)
      dummy.rotation.set(random() * 5.5, random() * 6, random() * 6)
      dummy.scale.set(size * (.85 + random() * .8), size * (.62 + random() * .97), size)
      dummy.updateMatrix()
      instanced.setMatrixAt(i, dummy.matrix)
      tint.setHSL(.088 + random() * .44, .04 + random() * .18, .23 + random() * .26, T.SRGBColorSpace)
      instanced.setColorAt(i, tint)
    }
    orbit.add(instanced)
    return { instanced, count }
  })
  return { orbit, stardust, particles, boulders, particleCount: weights.length }
}

export function makeAtmosphere(scene: T.Scene, sunDirection: T.Vector3) {
  const shell = new T.Mesh(
    new T.SphereGeometry(6.40, 112, 76),
    new T.ShaderMaterial({
      uniforms: { sunDirection: { value: sunDirection } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vWorld;
        void main() {
          vNormal = normalize(position);
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vWorld;
        uniform vec3 sunDirection;
        void main() {
          vec3 outward = normalize(vNormal);
          float edge = abs(dot(outward, normalize(cameraPosition - vWorld)));
          float lit = smoothstep(-.57, .58, dot(outward, sunDirection));
          float glow = pow(edge * 3.8, 1.4) * exp(-edge * 5.0);
          glow *= smoothstep(.06, .22, edge) * (.11 + lit * .92);
          vec3 rim = mix(vec3(.10, .25, .72), vec3(.17, .46, 1.), lit);
          gl_FragColor = vec4(rim, glow * .60);
        }
      `,
      side: T.BackSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  scene.add(shell)
  return shell
}

function cloudTexture(seed: number) {
  const size = 192
  const art = document.createElement('canvas')
  art.width = art.height = size
  const ctx = art.getContext('2d')!
  const cloud = ctx.createImageData(size, size)
  const noise = new ImprovedNoise()
  const random = randomSource(seed)
  const lobes = Array.from({ length: 8 }, () => ({
    x: (random() - .5) * 1.12, y: (random() - .5) * .61,
    width: .24 + random() * .43, height: .2 + random() * .41,
  }))
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = i / size * 2 - 1
      const y = j / size * 2 - 1
      let body = 0
      for (const lobe of lobes) {
        const radius = ((x - lobe.x) / lobe.width) ** 2 + ((y - lobe.y) / lobe.height) ** 2
        body = Math.max(body, Math.exp(-radius))
      }
      const bend = noise.noise(x * 2.5 + 13, y * 2.5, seed) * .24
      const f = noise.noise(x * 4.4 + bend, y * 4.3 + bend, seed) * .43
        + noise.noise(x * 9.2, y * 7.8, seed + 3) * .22
        + noise.noise(x * 18.5, y * 15.5, seed + 2) * .082
      const density = body * .69 + f
      const veil = smooth(0, .25, 1 - Math.abs(x)) * smooth(0, .25, 1 - Math.abs(y))
      const alpha = smooth(.06, .64, density) * veil
      const brightness = 164 + smooth(.10, .65, density - y * .10) * 85
      const index = (j * size + i) * 4
      cloud.data[index] = brightness
      cloud.data[index + 1] = brightness + 4
      cloud.data[index + 2] = brightness + 10
      cloud.data[index + 3] = alpha * 225
    }
  }
  ctx.putImageData(cloud, 0, 0)
  const texture = new T.CanvasTexture(art)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export function makeClouds(scene: T.Scene) {
  const group = new T.Group()
  const maps = [9, 13, 21, 77].map(cloudTexture)
  const banks = [
    [45, -21, 1.25, .71, -.28, 6.56], [37, -2, 1.20, .75, .51, 6.53],
    [32, 17, 1.25, .82, .22, 6.49], [61, 54, 1.35, .67, .72, 6.67],
    [-29, -63, 1.12, .59, -.44, 6.34], [-41, -56, 1.20, .63, -.25, 6.36],
    [-50, 54, .9, .42, -.16, 6.43], [14, 91, 1.18, .43, .46, 6.32],
    [40, -129, 1.27, .55, -.34, 6.43], [33, -147, 1.2, .53, .28, 6.38],
    [-27, 140, 1.55, .66, .60, 6.28], [-14, -144, 1.05, .49, -.67, 6.29],
    [40, 133, 1.60, .73, -.58, 6.57], [-45, -102, .86, .48, .64, 6.44],
  ]
  const patches = banks.map(([lat, lon, x, y, angle, radius], index) => {
    const normal = direction(lat, lon)
    const right = new T.Vector3().crossVectors(NORTH, normal).normalize().applyAxisAngle(normal, angle)
    const up = new T.Vector3().crossVectors(normal, right)
    const plane = new T.PlaneGeometry(2, 2, 12, 8)
    const p = plane.attributes.position
    const point = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      point.copy(normal).multiplyScalar(radius).addScaledVector(right, p.getX(i) * x)
        .addScaledVector(up, p.getY(i) * y).setLength(radius)
      p.setXYZ(i, point.x, point.y, point.z)
    }
    const material = new T.MeshBasicMaterial({
      map: maps[index % maps.length], transparent: true, opacity: .94, depthWrite: false,
      side: T.DoubleSide, toneMapped: false,
    })
    const mesh = new T.Mesh(plane, material)
    mesh.renderOrder = 4
    group.add(mesh)
    return { normal, material }
  })
  scene.add(group)
  return { group, patches }
}
