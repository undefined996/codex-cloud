import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RADIUS, NORTH, TAU, basins, coastShape, randomSource, sampleTerrain, smooth, terrainColor } from './atlas'

// 在近景保留砂砾和岩层细节。按像素足迹衰减细噪声，避免远景闪烁。
export function stoneGrain(material: T.MeshStandardMaterial, amount: number, scale: number) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = (modelMatrix * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGrain;
      float gritHash(vec3 p) {
        p = fract(p * .1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float gritNoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(mix(gritHash(i), gritHash(i + vec3(1,0,0)), f.x),
                       mix(gritHash(i + vec3(0,1,0)), gritHash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(gritHash(i + vec3(0,0,1)), gritHash(i + vec3(1,0,1)), f.x),
                       mix(gritHash(i + vec3(0,1,1)), gritHash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
    `).replace('#include <color_fragment>', `#include <color_fragment>
      vec3 grainCoord = vGrain * ${scale.toFixed(1)};
      float fine = 1. - smoothstep(.22, 1.15, length(fwidth(grainCoord)));
      float sandGrit = mix(.5, gritNoise(grainCoord), fine);
      float layers = gritNoise(grainCoord * vec3(.061, .26, .061));
      diffuseColor.rgb *= 1. + (sandGrit - .5) * ${amount.toFixed(3)} + (layers - .5) * ${(amount * .67).toFixed(3)};
    `)
  }
  material.customProgramCacheKey = () => `grain-${amount}-${scale}`
  return material
}

export function makeTerrain(scene: T.Scene) {
  const surface = new T.SphereGeometry(RADIUS, 288, 174)
  const vertices = surface.attributes.position
  const colors = new Float32Array(vertices.count * 3)
  const normal = new T.Vector3()
  const color = new T.Color()
  for (let index = 0; index < vertices.count; index++) {
    normal.fromBufferAttribute(vertices, index).normalize()
    const sample = sampleTerrain(normal)
    terrainColor(sample, color)
    colors.set([color.r, color.g, color.b], index * 3)
    normal.multiplyScalar(sample.height)
    vertices.setXYZ(index, normal.x, normal.y, normal.z)
  }
  surface.setAttribute('color', new T.BufferAttribute(colors, 3))
  surface.computeVertexNormals()
  const ground = new T.Mesh(surface, stoneGrain(new T.MeshStandardMaterial({ vertexColors: true, roughness: .99 }), .50, 123))
  ground.receiveShadow = true
  scene.add(ground)
  return ground
}

export function makeWater(scene: T.Scene, sunDirection: T.Vector3) {
  const time = { value: 0 }
  const water = new T.ShaderMaterial({
    uniforms: { time, sunDirection: { value: sunDirection } },
    vertexShader: `
      attribute float coast;
      varying float vCoast;
      varying vec3 vWorld;
      void main() {
        vCoast = coast;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform vec3 sunDirection;
      varying float vCoast;
      varying vec3 vWorld;
      void main() {
        vec3 normal = normalize(vWorld);
        float sunlight = max(0., dot(normal, sunDirection));
        float wave = sin(vWorld.x * 35. + vWorld.z * 19. + time * 1.67
          + 3. * sin(vWorld.y * 14. - vWorld.x * 11.));
        wave += sin(vWorld.y * 49. - vWorld.z * 28. - time * 2.2) * .47;
        float drift = sin(vWorld.x * 19. + vWorld.y * 16. - time * .83 + wave * .29);
        float shallow = smoothstep(.58, 1.03, vCoast + wave * .018);
        vec3 deep = vec3(.014, .124, .19);
        vec3 rim = vec3(.13, .41, .39);
        vec3 tint = mix(deep, rim, shallow);
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 ripple = normalize(normal + .052 * vec3(wave, drift, wave * drift));
        float glare = pow(max(0., dot(ripple, normalize(sunDirection + v))), 37.);
        float foam = smoothstep(.935, .996, vCoast + drift * .019 + wave * .006);
        float angle = 1. - max(0., dot(normal, v));
        vec3 color = tint * (.43 + .77 * sunlight + .034 * drift);
        color += vec3(.50, .72, .65) * (foam * .17 + glare * .16) * (.37 + sunlight * .63);
        color += vec3(.009, .033, .081) * angle * angle;
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  basins.forEach(lake => {
    const width = 92
    const depth = 26
    const coordinates: number[] = []
    const indices: number[] = []
    const coast: number[] = []
    const p = new T.Vector3()
    for (let row = 0; row <= depth; row++) {
      for (let column = 0; column <= width; column++) {
        const t = row / depth * 1.13
        const angle = column / width * TAU
        const radius = t * coastShape(angle, lake.seed)
        const x = Math.cos(angle) * radius * lake.width
        const y = Math.sin(angle) * radius * lake.length
        p.copy(lake.normal).multiplyScalar(Math.sqrt(1 - x * x - y * y))
          .addScaledVector(lake.east, x).addScaledVector(lake.north, y).multiplyScalar(lake.level)
        coordinates.push(p.x, p.y, p.z)
        coast.push(t)
        if (row < depth && column < width) {
          const a = row * (width + 1) + column
          const b = a + width + 1
          indices.push(a, b, b + 1, a, b + 1, a + 1)
        }
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(coordinates, 3))
    geometry.setAttribute('coast', new T.Float32BufferAttribute(coast, 1))
    geometry.setIndex(indices)
    scene.add(new T.Mesh(geometry, water))
  })
  return time
}

function paint(geometry: T.BufferGeometry, color: string, rand: () => number, variation = .17) {
  const surface = geometry.index ? geometry.toNonIndexed() : geometry
  if (surface !== geometry) { geometry.dispose() }
  const tint = new T.Color(color)
  const count = surface.attributes.position.count
  const colors = new Float32Array(count * 3)
  for (let index = 0; index < count; index += 3) {
    const light = 1 - variation + rand() * variation * 2
    for (let corner = index; corner < index + 3; corner++) {
      colors.set([tint.r * light, tint.g * light, tint.b * light], corner * 3)
    }
  }
  surface.setAttribute('color', new T.BufferAttribute(colors, 3))
  return surface
}

function treeGeometry(type: number) {
  const rand = randomSource(221 + type * 23)
  const trunk = paint(new T.CylinderGeometry(.048, .088, .58, 5).translate(0, .24, 0), '#514539', rand)
  const parts = [trunk]
  if (type === 0) {
    // 参差的枝梢在低空视角里仍然能读出针叶树的轮廓。
    for (let level = 0; level < 4; level++) {
      const radius = .40 - level * .077
      const shade = ['#27472d', '#3e6134', '#62803a', '#7a8f48'][level]
      const crown = new T.ConeGeometry(radius, .42 - level * .035, 8, 1)
      crown.rotateY(level * .43).translate((rand() - .5) * .12, .43 + level * .19, (rand() - .5) * .10)
      const vertices = crown.attributes.position
      for (let i = 0; i < vertices.count; i++) {
        const x = vertices.getX(i)
        const z = vertices.getZ(i)
        const uneven = 1 + Math.sin(x * 73. + z * 103. + level) * .15
        vertices.setXYZ(i, x * uneven, vertices.getY(i) + Math.sin(x * 38. + z * 25.) * .042, z * uneven)
      }
      crown.computeVertexNormals()
      parts.push(paint(crown, shade, rand, .27))
    }
  } else {
    const palette = type === 2 ? ['#b97dac', '#755376', '#d6a9cd', '#9764a5'] : ['#426b32', '#315235', '#799447', '#547c36']
    for (let i = 0; i < 6; i++) {
      const angle = i * 2.399 + rand() * .39
      const distance = i === 0 ? .045 : .22 + rand() * .08
      const size = .23 + rand() * .075
      const height = i === 0 ? .85 : .52 + rand() * .24
      const x = Math.cos(angle) * distance
      const z = Math.sin(angle) * distance
      const leaves = new T.IcosahedronGeometry(size, 0).rotateY(angle)
        .scale(1.25, type === 2 ? .56 : .91, 1.15).translate(x, height, z)
      parts.push(paint(leaves, palette[i % palette.length], rand, .24))
    }
  }
  const geometry = mergeGeometries(parts)
  parts.forEach(part => part.dispose())
  return geometry
}

function roughStone(seed: number) {
  const rand = randomSource(seed)
  const original = new T.DodecahedronGeometry(1, 0)
  const vertices = original.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i)
    const y = vertices.getY(i)
    const z = vertices.getZ(i)
    const factor = .93 + .18 * Math.sin(x * 28. + y * 23. + z * 47. + seed)
    vertices.setXYZ(i, x * factor, y * factor, z * factor)
  }
  original.computeVertexNormals()
  return paint(original, '#a3a294', rand, .38)
}

type Instance = { normal: T.Vector3; height: number; size: number; tint: T.Color; tall: number }

function placeInstances(scene: T.Scene, geometry: T.BufferGeometry, items: Instance[], seed: number) {
  const forest = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({
    color: '#fff', vertexColors: true, roughness: .92, flatShading: true,
  }), items.length)
  const random = randomSource(seed)
  const dummy = new T.Object3D()
  const turn = new T.Quaternion()
  items.forEach(({ normal, height, size, tint, tall }, index) => {
    dummy.position.copy(normal).multiplyScalar(height)
    dummy.quaternion.setFromUnitVectors(NORTH, normal).multiply(turn.setFromAxisAngle(NORTH, random() * TAU))
    dummy.scale.set(size, size * tall, size * (.83 + random() * .30))
    dummy.updateMatrix()
    forest.setMatrixAt(index, dummy.matrix)
    forest.setColorAt(index, tint)
  })
  forest.instanceMatrix.needsUpdate = true
  forest.computeBoundingSphere()
  scene.add(forest)
  return { forest, count: items.length }
}

export function makeNature(scene: T.Scene) {
  const random = randomSource(91444)
  const trees: Instance[][] = [[], [], []]
  const stones: Instance[][] = [[], []]
  for (let i = 0; i < 38300; i++) {
    const y = random() * 2 - 1
    const angle = random() * TAU
    const horizontal = Math.sqrt(1 - y * y)
    const normal = new T.Vector3(Math.cos(angle) * horizontal, y, Math.sin(angle) * horizontal)
    const land = sampleTerrain(normal)
    if (land.lakeDistance < 1.02 || land.clearing > .48) { continue }
    const altitude = land.height - .014
    const chance = (.036 + .81 * land.forest ** 2.2) * (1 - land.snow * .98)
      * (1 - land.sand * .88) * (1 - land.lava * .48) + land.blossoms * .15
    if (random() < chance) {
      const isFlower = random() < land.blossoms * .74
      const isPine = isFlower ? false : random() < .53 + land.snow * .4
      const size = (.054 + random() ** 2.1 * .123) * (1 + land.forest * .3)
      const tint = new T.Color().setRGB(.62 + random() * .34, .66 + random() * .34, .67 + random() * .29)
      trees[isFlower ? 2 : isPine ? 0 : 1].push({ normal, height: altitude, size, tint, tall: .87 + random() * .45 })
    }
    if (random() > .15 + land.rock * .8 + land.lava * .14 + land.sand * .09) { continue }
    const big = land.rock > .18 && random() < .108
    const tint = land.snow > .59 ? '#a1aab1' : land.sand > .52 ? '#aa7b4e' : land.lava > .5 ? '#676571' : '#8a8779'
    stones[i % 2].push({
      normal, height: altitude + .004, size: big ? .05 + random() ** 1.6 * .114 : .013 + random() ** 3.2 * .041,
      tint: new T.Color(tint).multiplyScalar(.66 + random() * .67),
      tall: big ? 1.35 + random() * 1.05 : .43 + random() * .60,
    })
  }
  return [
    ...trees.map((items, index) => placeInstances(scene, treeGeometry(index), items, 33 + index)),
    ...stones.map((items, index) => placeInstances(scene, roughStone(index * 53 + 6), items, 551 + index)),
  ]
}
