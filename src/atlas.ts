import { Color, MathUtils, Vector3 } from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

export const RADIUS = 6
export const NORTH = new Vector3(0, 1, 0)
export const TAU = Math.PI * 2
export const smooth = (low: number, high: number, value: number) => MathUtils.smoothstep(value, low, high)

export function direction(latitude: number, longitude: number) {
  const lat = MathUtils.degToRad(latitude)
  const lon = MathUtils.degToRad(longitude)
  return new Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon))
}

export function randomSource(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export type Site = {
  name: string
  title: string
  category: string
  copy: string
  meta: string
  caption: string
  normal: Vector3
  level: number
  clearing: number
  heading: number
  eye: [number, number, number]
  look: number
}

export const sites: Site[] = [
  {
    name: '全景',
    title: '群星环绕的远古星球',
    category: 'ORBITAL OVERVIEW · LIVING ANCIENT BIOSPHERE',
    copy: '双带碎石星环环抱的生机古星。极地雪岭、翡翠明湖、苍蓝内海与向阳花海间，古驿道串联起地貌奇观与远古遗迹。',
    meta: 'RADIUS 6.0 · INLAND SEAS & DRIFTING CLOUDS',
    caption: '群星环绕的远古星球',
    normal: direction(13, -4),
    level: RADIUS,
    clearing: 0,
    heading: 0,
    eye: [0, 0, 0],
    look: 0,
  },
  {
    name: '日晷祭坛',
    title: '赭金高崖日晷祭坛',
    category: 'OCHRE HEIGHTS · SUNDIAL SANCTUARY',
    copy: '砂岩台阶托起古老日晷，青铜刻盘随日光投下细长的影。向下望去，古驿道穿过赭色岩台，通往翡翠明湖。',
    meta: '28°N 38°W · SANDSTONE & BRONZE',
    caption: '赭金高崖 · 日晷铭刻时光的刻度',
    normal: direction(28, -38),
    level: 6.115,
    clearing: 0.123,
    heading: 10,
    eye: [1.00, 1.92, 3.55],
    look: 0.33,
  },
  {
    name: '观星尖阁',
    title: '翡翠湖畔观星尖阁',
    category: 'EMERALD SHORE · ASTRAL OBSERVATORY',
    copy: '观星尖阁立于内海西岸，铜骨天球悬在塔顶。远古观测者在这里辨认群星，也借岸边灯火为归航的船引路。',
    meta: '07°S 17°W · ARMILLARY & LANTERN LIGHT',
    caption: '翡翠湖畔 · 尖阁守望星河',
    normal: direction(-7, -17),
    level: 6.055,
    clearing: 0.097,
    heading: -16,
    eye: [0.99, 1.40, 3.65],
    look: 0.47,
  },
  {
    name: '双环星门',
    title: '冷银雪脊远古双环星门',
    category: 'ALPINE OROGENIC SPINE · ANCIENT STARGATE',
    copy: '矗立在冷银雪脊之巅的巨石门户。连绵雪峰与高纬针叶林环护两侧，中空洞心内嵌的古铜双环悄然回转。',
    meta: '41°N 39°E · GLACIAL RIDGE & ANCIENT RINGS',
    caption: '冷银雪脊 · 双环向群星敞开',
    normal: direction(41, 39),
    level: 6.295,
    clearing: 0.122,
    heading: -17,
    eye: [0.49, 1.42, 3.75],
    look: 0.38,
  },
  {
    name: '黑石碑林',
    title: '玄武断崖黑石碑林与古道遗迹',
    category: 'BASALT ESCARPMENT · ANCIENT MONOLITHS',
    copy: '深嵌在西南玄武岩台地的远古碑林。苍劲针叶林沿崖坡生长，入夜后碑间火光与湖畔村落遥相呼应。',
    meta: '31°S 41°W · BASALT & OLD PILGRIM ROAD',
    caption: '玄武断崖 · 黑石之下尚有余温',
    normal: direction(-31, -41),
    level: 6.135,
    clearing: 0.143,
    heading: 27,
    eye: [1.52, 1.82, 3.66],
    look: 0.40,
  },
  {
    name: '东境花海',
    title: '向阳东境与古拱桥花海',
    category: 'EASTERN BLOOM · VALLEY OF PETALS',
    copy: '东岸斜坡铺满紫色花林，微风把花瓣送入浅蓝水面。走过古拱桥，便能在石柱间眺望正在转动的碎石星环。',
    meta: '07°N 53°E · VIOLET BLOSSOMS & STONE ARCHES',
    caption: '向阳东境 · 花影越过古老石桥',
    normal: direction(7, 53),
    level: 6.030,
    clearing: 0.104,
    heading: -15,
    eye: [0.92, 1.80, 3.78],
    look: 0.22,
  },
]

export const romans = ['I', 'II', 'III', 'IV', 'V', 'VI']
export const sanctuaries = [1, 2, 3, 4]

const noise = new ImprovedNoise()
export const field = (normal: Vector3, frequency: number, offset = 0) =>
  noise.noise(normal.x * frequency + 17.1 + offset, normal.y * frequency + 4.25, normal.z * frequency + 9.54 - offset)

type Basin = {
  normal: Vector3
  east: Vector3
  north: Vector3
  width: number
  length: number
  seed: number
  level: number
}

function basin(lat: number, lon: number, width: number, length: number, rotation: number, seed: number, level = 6.004): Basin {
  const normal = direction(lat, lon)
  const east = new Vector3().crossVectors(NORTH, normal).normalize()
  const north = new Vector3().crossVectors(normal, east)
  east.applyAxisAngle(normal, rotation)
  north.applyAxisAngle(normal, rotation)
  return { normal, east, north, width, length, seed, level }
}

export const basins = [
  basin(-4, 8, .163, .258, .35, 1.2),
  basin(-33, 11, .298, .179, -.13, 4.7, 5.995),
  basin(9, -46, .077, .120, .59, 2.6),
  basin(19, 92, .20, .14, .4, 6.075),
  basin(24, -121, .33, .29, -.3, 3.1, 5.965),
  basin(-25, 153, .21, .317, .25, 8.1, 5.992),
  basin(-36, -93, .23, .155, -.2, .9),
]

export function coastShape(angle: number, seed: number) {
  return 1 + Math.sin(angle * 3 + seed) * .135 + Math.cos(angle * 5 - seed) * .085
    + Math.sin(angle * 8 + seed * 3) * .032 + Math.cos(angle * 13 - seed) * .015
}

export function basinDistance(normal: Vector3, lake: Basin) {
  if (normal.dot(lake.normal) < .86) { return 2 }
  const x = normal.dot(lake.east) / lake.width
  const y = normal.dot(lake.north) / lake.length
  const radial = Math.hypot(x, y)
  if (radial > 1.55) { return 2 }
  return radial / coastShape(Math.atan2(y, x), lake.seed)
}

const dune = direction(-4, -57)
const flower = direction(7, 58)
const basalt = direction(-34, -61)
const woodlands = [
  [4, -13], [-14, 26], [-37, -27], [23, -20], [32, 3], [-45, 24],
  [16, 60], [-13, 60], [20, 125], [-32, -124], [34, -156],
].map(([lat, lon]) => direction(lat, lon))
const peaks = [
  [61, -34, .37, .23], [63, 10, .43, .19], [55, 49, .38, .21], [38, 78, .45, .20],
  [72, -110, .42, .21], [43, -100, .52, .16], [18, -96, .34, .22], [-11, -106, .48, .22],
  [-69, -17, .33, .31], [-58, 72, .42, .22], [37, 152, .39, .26], [-53, 177, .42, .24],
].map(([lat, lon, height, width]) => ({ normal: direction(lat, lon), height, spread: width * width / 2 }))

export function sampleTerrain(normal: Vector3) {
  const broad = field(normal, 2.6, 2)
  const medium = field(normal, 6.8)
  const detail = field(normal, 15, 13)
  const grit = field(normal, 34, 4)
  const sand = smooth(.59, .959, normal.dot(dune) + broad * .21 + medium * .10)
  const blossoms = smooth(.82, .987, normal.dot(flower) + medium * .09)
  const lava = smooth(.83, .997, normal.dot(basalt) + detail * .13)

  let ridge = 0
  for (const peak of peaks) {
    const distance = 1 - normal.dot(peak.normal)
    if (distance < .15) {
      ridge = Math.max(ridge, peak.height * Math.exp(-distance / peak.spread))
    }
  }
  const rock = ridge * (.79 + (1 - Math.abs(field(normal, 12, 5))) ** 3 * .48 + detail * .37)
  let height = RADIUS + .011 + broad * .20 + medium * .125 + detail * .071 + grit * .021 + rock

  let lakeDistance = 2
  for (const lake of basins) {
    const distance = basinDistance(normal, lake)
    lakeDistance = Math.min(lakeDistance, distance)
    if (distance < 1.34) {
      // 水位内压低地形，水位外把沙岸平滑接回原有起伏。
      const shore = lake.level - .161 + .168 * smooth(.48, 1.06, distance)
      height = MathUtils.lerp(shore, height, smooth(.96, 1.34, distance))
    }
  }

  let clearing = 0
  for (const site of sites) {
    if (!site.clearing) { continue }
    const distance = 1 - normal.dot(site.normal)
    const inner = site.clearing * site.clearing / 2
    const amount = 1 - smooth(inner * .45, inner * 1.94, distance)
    if (amount > 0) {
      height = MathUtils.lerp(height, site.level + detail * .019, amount)
      clearing = Math.max(clearing, amount)
    }
  }

  const cold = Math.abs(normal.y) + rock * .85 + broad * .15 + detail * .12
  const snow = smooth(.64, .83, cold) * (1 - smooth(.40, .78, sand) * .84)
  let growth = 0
  for (const woodland of woodlands) {
    growth = Math.max(growth, smooth(.934, .994, normal.dot(woodland)))
  }
  const forest = smooth(-.24, .35, field(normal, 8.8, 18) + medium * .53 + broad * .23 + growth * .42)
  return { height, sand, blossoms, lava, snow, rock, lakeDistance, clearing, forest, detail, grit }
}

const grassDark = new Color('#455130')
const grassLight = new Color('#859455')
const moss = new Color('#35492f')
const earth = new Color('#ab8b60')
const sandstone = new Color('#c7ae81')
const beach = new Color('#d1c79b')
const wetEarth = new Color('#71684c')
const tundra = new Color('#728084')
const snowLight = new Color('#f1f4f4')
const slate = new Color('#4d4d51')
const violet = new Color('#4c4163')

export function terrainColor(sample: ReturnType<typeof sampleTerrain>, target: Color) {
  const { sand, blossoms, lava, snow, rock, lakeDistance, clearing, forest, detail, grit } = sample
  target.copy(grassDark).lerp(grassLight, smooth(-.39, .43, detail) * .85)
  target.lerp(moss, forest * .65)
  target.lerp(earth, smooth(.10, .70, sand) * .78)
  target.lerp(sandstone, sand * .90)
  target.lerp(violet, blossoms * .64)
  target.lerp(slate, lava * .71)
  target.lerp(tundra, smooth(.17, .43, rock) * .72)
  target.lerp(snowLight, snow)
  target.lerp(wetEarth, (1 - smooth(.39, 1.15, lakeDistance)) * .66)
  target.lerp(beach, smooth(.78, .99, lakeDistance) * (1 - smooth(1.03, 1.27, lakeDistance)) * .89)
  target.lerp(earth, clearing * (1 - snow * .7) * .47)
  return target.multiplyScalar(1 + grit * .16)
}

export function ground(normal: Vector3, offset = 0) {
  return normal.clone().multiplyScalar(sampleTerrain(normal).height + offset)
}
