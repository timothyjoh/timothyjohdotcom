// "Flight", the end of the page: the biplane takes off from an airstrip in the hills, turns back over the clouds,
// flies one big loop and settles beside the closing words.
//
// There is one path. It is worked out as points in space, and the plane's place, heading and size, the dashes it
// leaves behind and the paper planes that follow all read from those points, so they cannot disagree.
// The timeline only turns one number, `story.p`; pose() works everything out from it and from the clock.
// Art notes are in design/homepage-scenes/flight/MANIFEST.md.
import { CatmullRomCurve3, Vector3 } from 'three'
import type { Group } from 'three'
import type { SceneDef, Sprite } from './engine'

type Point = [number, number]
/** Where something is on screen (in frame units, camera at rest) and how wide the plane is drawn there. */
type Knot = [x: number, y: number, size: number]

const TAU = Math.PI * 2
const SAMPLES = 900
const FAR = -11.8
const HILLS_Z = -12
/** How far the camera rises: enough that the clouds the ending rests on start out of sight above it. */
const CLIMB = 12.5

const art = (name: string) => `/home/scenes/flight/${name}.webp`

const scene: SceneDef = {
	closing: true,
	textures: {
		sky: art('sky'),
		hills: art('hills'),
		plane: art('plane'),
		cockpit: art('cockpit'),
		robot: art('robot'),
		balloon: art('balloon'),
		chute: art('chute'),
		cloudA: art('cloud-a'),
		cloudB: art('cloud-b'),
		cloudC: art('cloud-c'),
		cloudD: art('cloud-d'),
		cloudE: art('cloud-e'),
		pines: art('near-pines'),
		tree: art('near-tree'),
		ringed: '/home/scenes/magrathea/far-ringed.webp',
		paper: '/home/scenes/flash/paper-plane.webp'
	},
	skipOnMobile: ['chute'],
	build({ scene, camera, sprite, paint, cover, frame, timeline, mobile, gsap, THREE }) {
		const { MathUtils } = THREE
		const { clamp, lerp, smoothstep } = MathUtils

		const story = { p: 0 }
		timeline.to(story, { p: 1, duration: 1, ease: 'none' }, 0)

		const bump = (x: number, a: number, b: number) => (x <= a || x >= b ? 0 : Math.sin(((x - a) / (b - a)) * Math.PI))
		const group = (x: number, y: number, z: number, parent?: Group) => {
			const g = new THREE.Group()
			g.position.set(x, y, z)
			;(parent ?? scene).add(g)
			return g
		}
		const shape = (points: Point[], color: string, opacity = 1, parent?: Group, z = 0) => {
			const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
			const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline), paint(color, opacity))
			mesh.position.z = z
			mesh.frustumCulled = false
			;(parent ?? scene).add(mesh)
			return mesh
		}
		/** A strip of quads whose corners are set again every frame. */
		const ribbon = (quads: number, color: string, z: number, parent?: Group) => {
			const geometry = new THREE.BufferGeometry()
			const points = new THREE.Float32BufferAttribute(new Float32Array(quads * 12), 3)
			geometry.setAttribute('position', points)
			geometry.setIndex(Array.from({ length: quads }, (_, i) => [0, 1, 2, 2, 1, 3].map((n) => n + i * 4)).flat())
			const mesh = new THREE.Mesh(geometry, paint(color))
			mesh.position.z = z
			mesh.frustumCulled = false
			;(parent ?? scene).add(mesh)
			return { mesh, points }
		}
		const starPoints = (r: number, waist: number, spikes = 4): Point[] =>
			Array.from({ length: spikes * 2 }, (_, i) => {
				const a = (i / (spikes * 2)) * TAU + Math.PI / 2
				const d = i % 2 ? r * waist : r
				return [Math.cos(a) * d, Math.sin(a) * d]
			})

		// ---- Camera: it climbs with the plane, then holds still for the loop ----
		const shot = (p: number): Point => [
			lerp(-0.8, 0, smoothstep(p, 0.26, 0.52)),
			lerp(0, CLIMB, smoothstep(p, mobile ? 0.34 : 0.315, 0.55))
		]
		/** The point in space seen at (x, y) on screen, at a depth, when the story is at p. */
		const seenAt = (x: number, y: number, z: number, p: number): Point => {
			const k = (10 - z) / 10
			const [cx, cy] = shot(p)
			return [cx + x * k, cy + y * k]
		}

		// ---- Sky, sun, hills ----
		const sky = cover(sprite('sky', { y: CLIMB / 2, z: -24, h: 20 }), 1.2)
		const sun = group(0, 0, -22)
		const rays = group(0, 0, 0, sun)
		for (let i = 0; i < 12; i++) {
			const a = (i / 12) * TAU
			const half = 0.075 + (i % 3) * 0.03
			shape(
				[[Math.cos(a) * 2.9, Math.sin(a) * 2.9], [Math.cos(a - half) * 70, Math.sin(a - half) * 70], [Math.cos(a + half) * 70, Math.sin(a + half) * 70]],
				'#fff6da',
				0.34,
				rays
			)
		}
		for (const [i, [r, color]] of ([[2.75, '#ffd873'], [2.3, '#ffbe45'], [1.75, '#ffa62b']] as [number, string][]).entries()) {
			const disc = new THREE.Mesh(new THREE.CircleGeometry(r * (mobile ? 0.66 : 1), 26 - i * 4), paint(color))
			disc.position.z = 0.01 + i * 0.01
			disc.rotation.z = i
			sun.add(disc)
		}
		const ringed = sprite('ringed', { z: -21, h: mobile ? 2 : 2.7, rot: 0.1 })
		ringed.setTint('#ffd9a0', 0.58)
		const HILLS_RATIO = 1774 / 383
		const hills = sprite('hills', { z: HILLS_Z, h: 1, anchor: [0.5, 0] })

		// ---- Things hung in the sky, each placed by where it should be seen and when ----
		interface Hung {
			s: Group
			/** Shares of half the frame, from its centre. */
			at: Point
			when: number
			drift: number
			seed: number
		}
		const hung: Hung[] = []
		const hang = <T extends Group>(s: T, at: Point, when: number, drift = 0): T => {
			hung.push({ s, at, when, drift, seed: hung.length * 1.7 })
			return s
		}
		const cloud = (name: string, h: number, z: number, at: Point, when: number, drift = 0.25, flip = false) => {
			const s = hang(sprite(name, { z, h }), at, when, drift)
			if (flip) s.scale.x = -1
			return s
		}
		const small = mobile ? 0.7 : 1
		// Over the hills, then passed on the way up.
		cloud('cloudC', 1.5 * small, -13.5, [-0.6, 0.4], 0.26)
		cloud('cloudD', 1.3 * small, -13, [0.24, 0.62], 0.26, 0.3)
		cloud('cloudE', 1.9 * small, -9, [0.9, 0.1], 0.38, 0.3)
		cloud('cloudB', 2.6 * small, -4, [-0.62, 0], 0.4, 0.3, true)
		cloud('cloudD', 1.5 * small, 1.8, [0.5, 0.1], 0.41, 0.3)
		cloud('cloudA', 1.8 * small, -7.6, [0.24, 0.7], 0.54, 0.35)
		// The bank the ending rests on.
		cloud('cloudE', 3.2 * small, -13, [0.38, -0.3], 1, 0.2)
		cloud('cloudC', 3 * small, -12.6, [-0.3, -0.34], 1, 0.2, true)
		cloud('cloudA', 5.4 * small, -9, [-0.82, -0.66], 1, 0.14)
		cloud('cloudB', 5.6 * small, -8.4, [0.86, -0.6], 1, 0.14)
		cloud('cloudB', 4.6 * small, -5, [-0.2, -0.98], 1, 0.12, true)
		cloud('cloudA', 4.2 * small, -2.4, [-1.02, -0.98], 1, 0.1, true)
		cloud('cloudA', 4.2 * small, -2.2, [1.02, -1.0], 1, 0.1)

		const balloon = hang(sprite('balloon', { z: -3, h: mobile ? 1.7 : 3.3, anchor: [0.5, 0.9] }), mobile ? [-0.58, 0.72] : [-0.76, 0.84], mobile ? 0.56 : 1, 0.12)
		const chute = mobile ? null : sprite('chute', { z: -9.6, h: 2.8, anchor: [0.5, 0.95] })

		const flock = hang(group(0, 0, -11), mobile ? [0.2, 0.36] : [0.5, 0.42], 0.27, 0)
		const birds = Array.from({ length: 5 }, (_, i) => {
			const g = group([0, 0.75, 1.35, -0.55, 2.1][i], [0, 0.32, -0.12, -0.3, 0.26][i], 0, flock)
			const wings = [-1, 1].map((side) => {
				const wing = shape([[0, 0], [0.2, 0.13], [0.42, 0.05], [0.2, 0.06]], '#7a3a2a', 1, g)
				wing.scale.x = side
				return wing
			})
			return { wings, beat: 5 + (i % 3) * 0.8, g }
		})

		// Dark shapes by the camera at the start; they drop away as it climbs.
		const pines = sprite('pines', { z: 2.4, h: mobile ? 1.7 : 2.7, anchor: [0.5, 0] })
		const tree = sprite('tree', { z: 2.8, h: mobile ? 1.5 : 2.5, anchor: [0.5, 0] })

		// ---- The plane, one unit wide ----
		const craft = group(0, 0, 0)
		const PLANE_H = 535 / 1000
		/** A pixel of plane.webp as a point in the craft. */
		const px = (x: number, y: number): Point => [x / 1000 - 0.5, PLANE_H / 2 - y / 1000]
		sprite('cockpit', { h: PLANE_H, parent: craft })
		sprite('plane', { h: PLANE_H, z: 0.004, parent: craft })
		const SEAT = px(696, 192)
		const ROBOT_H = 0.2395
		const robot = sprite('robot', { h: ROBOT_H, z: 0.002 })

		const hub = px(996, 292)
		const prop = group(hub[0], hub[1], 0.006, craft)
		const blur = new THREE.Mesh(new THREE.CircleGeometry(1, 20), paint('#fff3d0', 0.5))
		blur.scale.set(0.015, 0.178, 1)
		prop.add(blur)
		const blades = [0, 1].map((i) => {
			const blade = group(0.002, 0, 0.0001 + i * 0.0001, prop)
			for (const side of [-1, 1]) {
				const half = shape([[-0.006, 0], [-0.013, 0.09], [-0.009, 0.168], [0.004, 0.18], [0.012, 0.1], [0.006, 0]], i ? '#7c1d0c' : '#4b1408', 1, blade)
				half.scale.y = side
			}
			return blade
		})
		shape([[-0.016, 0.02], [0.006, 0.013], [0.014, 0], [0.006, -0.013], [-0.016, -0.02]], '#ffb02e', 1, prop, 0.0006)

		// Tim's scarf: a wrap at the neck and two tails that fly.
		const knot = px(341, 172)
		const tails = [
			{ ...ribbon(12, '#e07a10', 0.0045, craft), length: 0.24, drop: -0.02, speed: 7.2, phase: 1.2 },
			{ ...ribbon(12, '#ffc02e', 0.0046, craft), length: 0.3, drop: 0.016, speed: 6.1, phase: 0 }
		]
		shape([[334, 158], [350, 163], [378, 181], [409, 186], [406, 200], [370, 197], [342, 184], [331, 174]].map(([x, y]) => px(x, y)), '#ffc02e', 1, craft, 0.0047)
		shape([[331, 174], [342, 184], [370, 197], [406, 200], [404, 206], [366, 204], [336, 190]].map(([x, y]) => px(x, y)), '#e07a10', 1, craft, 0.0048)

		/** Followers, each this many plane lengths behind. */
		const followers = (mobile ? [1.25, 1.85] : [1.2, 1.75, 2.3]).map((lag, i) => {
			const g = group(0, 0, 0)
			sprite('paper', { h: 0.17 - i * 0.016, rot: -0.62, parent: g }).setTint('#e4502a', 0.62)
			return { g, lag, seed: i * 2.1 }
		})

		const catchStars = Array.from({ length: 7 }, (_, i) => shape(starPoints(0.05, 0.3), i % 2 ? '#fff6d6' : '#ffb52e'))

		// ---- The path ----
		// How fast the story moves along the path: warm up on the strip, take off, ease to a hover.
		const pace = [0]
		for (let i = 1; i <= 400; i++) {
			const p = i / 400
			pace.push(pace[i - 1] + smoothstep(p, 0.2, 0.36) * (1 - 0.94 * smoothstep(p, 0.84, 0.99)))
		}
		const total = pace[400]
		for (let i = 0; i <= 400; i++) pace[i] /= total
		const progress = (p: number) => {
			const i = clamp(p, 0, 1) * 400
			const n = Math.min(399, Math.floor(i))
			return lerp(pace[n], pace[n + 1], i - n)
		}

		interface Path {
			x: Float32Array
			y: Float32Array
			z: Float32Array
			size: Float32Array
			/** Share of the flight done at each sample, 0 to 1. */
			done: Float32Array
			/** Distance flown, in plane lengths. */
			flown: Float32Array
		}
		const path: Path = {
			x: new Float32Array(SAMPLES + 1),
			y: new Float32Array(SAMPLES + 1),
			z: new Float32Array(SAMPLES + 1),
			size: new Float32Array(SAMPLES + 1),
			done: new Float32Array(SAMPLES + 1),
			flown: new Float32Array(SAMPLES + 1)
		}
		/** Moments in the flight, as shares of it. */
		const mark = { rollA: 0, rollB: 0, top: 0, bottom: 0, up: 0 }

		/** The sample number (with a fraction) where a rising list reaches a value. */
		const find = (list: Float32Array, value: number) => {
			let a = 0
			let b = SAMPLES
			while (b - a > 1) {
				const m = (a + b) >> 1
				if (list[m] <= value) a = m
				else b = m
			}
			return a + clamp((value - list[a]) / (list[b] - list[a] || 1), 0, 1)
		}
		const read = (list: Float32Array, i: number) => {
			const n = Math.min(SAMPLES - 1, Math.max(0, Math.floor(i)))
			return lerp(list[n], list[n + 1], clamp(i - n, 0, 1))
		}

		const plot = () => {
			const { right: hw, top: hh } = frame()
			const strip = (x: number, y: number): Point => {
				const w = hills.scale.x * HILLS_RATIO
				const k = (10 - HILLS_Z) / 10
				const [cx, cy] = shot(0)
				return [
					(hills.position.x + (x / 1774 - 0.5) * w - cx) / k,
					(hills.position.y + ((383 - y) / 383) * hills.scale.y - cy) / k
				]
			}
			// Taller than wide: the same flight, squeezed in from the sides.
			const narrow = hw < hh
			const unit = narrow ? clamp(hw / 2.6, 0.56, 1) : clamp(hw / 5.05, 0.78, 1.12)
			const knots: Knot[] = []
			const names: Partial<Record<keyof typeof mark, number>> = {}
			const go = (x: number, y: number, size: number, name?: keyof typeof mark) => {
				if (name) names[name] = knots.length
				knots.push([x, y, size * unit])
			}
			/** Points round a circle, from one angle to another, sizes changing evenly. */
			const turn = (cx: number, cy: number, r: number, from: number, to: number, s0: number, s1: number, named: Record<number, keyof typeof mark> = {}) => {
				const n = Math.round(Math.abs(to - from) / (Math.PI / 4))
				for (let i = 0; i <= n; i++) {
					const a = lerp(from, to, i / n)
					go(cx + Math.cos(a) * r, cy + Math.sin(a) * r, lerp(s0, s1, i / n), named[i])
				}
			}
			const start = narrow ? 1.05 : 0.72
			const lift = start * unit * PLANE_H * 0.46
			const [ax, ay] = strip(425, 200)
			const [bx, by] = strip(655, 188)
			go(ax, ay + lift, start)
			go(lerp(ax, bx, 0.5), lerp(ay, by, 0.5) + lift, start)
			go(bx, by + lift + 0.015, start, 'up')

			// Out to the right, up and over, and back to the left.
			const r1 = Math.min(hh * 0.27, hw * 0.34)
			const c1: Point = [hw * (narrow ? 0.42 : 0.6), hh * 0.12]
			turn(c1[0], c1[1], r1, -Math.PI / 2, Math.PI / 2, 0.95, 1.2)
			const y1 = c1[1] + r1
			go(hw * (narrow ? 0.04 : 0.28), y1 + hh * (narrow ? 0.03 : 0.05), 1.32, 'rollA')
			if (!narrow) go(hw * -0.2, y1 + hh * 0.03, 1.5)

			// Round the left side and down.
			const r2 = Math.min(hh * 0.36, hw * 0.5)
			turn(hw * (narrow ? -0.42 : -0.56), hh * 0.08, r2, Math.PI / 2, Math.PI * 1.5, 1.75, 2.35, { 2: 'rollB' })

			// The big loop.
			const r3 = Math.min(hh * 0.56, hw * 0.7)
			const c3: Point = [hw * (narrow ? 0.06 : 0.02), hh * 0.2]
			turn(c3[0], c3[1], r3, -Math.PI / 2, Math.PI * 1.5, 2.45, 2.75, { 4: 'top', 8: 'bottom' })

			// Out, up and to rest.
			go(hw * (narrow ? 0.4 : 0.36), c3[1] - r3 * 0.76, 3.1)
			go(hw * (narrow ? 0.38 : 0.56), hh * 0.04, narrow ? 3.3 : 3.5)
			go(hw * (narrow ? 0.02 : 0.52), hh * (narrow ? 0.37 : 0.36), narrow ? 3.7 : 3.8)

			const small = knots[0][2]
			const large = knots[knots.length - 1][2]
			const curve = new CatmullRomCurve3(knots.map(([x, y, s]) => new Vector3(x, y, s)), false, 'centripetal')
			const at = new Vector3()
			const seen: Knot[] = []
			for (let i = 0; i <= SAMPLES; i++) {
				curve.getPoint(i / SAMPLES, at)
				seen.push([at.x, at.y, Math.max(small * 0.8, at.z)])
				const d = i ? Math.hypot(seen[i][0] - seen[i - 1][0], seen[i][1] - seen[i - 1][1]) : 0
				path.flown[i] = i ? path.flown[i - 1] + d / seen[i][2] : 0
				// Closer means faster, but not by as much as it should, or the start would crawl.
				path.done[i] = i ? path.done[i - 1] + d / seen[i][2] ** 0.55 : 0
			}
			const whole = path.done[SAMPLES]
			let step = 0
			for (let i = 0; i <= SAMPLES; i++) {
				path.done[i] /= whole
				while (step < 400 && pace[step] < path.done[i]) step++
				const [x, y, size] = seen[i]
				const z = lerp(FAR, 0.2, smoothstep(size, small, large))
				const p = step ? step - 1 + (path.done[i] - pace[step - 1]) / (pace[step] - pace[step - 1] || 1) : 0
				;[path.x[i], path.y[i]] = seenAt(x, y, z, p / 400)
				path.z[i] = z
				path.size[i] = (size * (10 - z)) / 10
			}
			for (const [name, n] of Object.entries(names) as [keyof typeof mark, number][]) {
				mark[name] = read(path.done, (n / (knots.length - 1)) * SAMPLES)
			}
			lay()
		}

		// ---- Dashes left behind ----
		const GAP = 0.17
		const DASH = 0.095
		const BENDS = 3
		const PER = 8
		const strips = Array.from({ length: 26 }, () => ribbon(PER * BENDS, '#0a7f7c', 0))
		/** For each edge of each piece of dash: its middle (x, y, z), and which way is sideways. */
		let edges = new Float32Array(0)
		let dashes = 0
		const lay = () => {
			dashes = Math.min(strips.length * PER, Math.floor(path.flown[SAMPLES] / GAP))
			edges = new Float32Array(dashes * (BENDS + 1) * 5)
			for (let d = 0; d < dashes; d++) {
				for (let b = 0; b <= BENDS; b++) {
					const i = find(path.flown, d * GAP + (DASH * b) / BENDS)
					const [i0, i1] = [Math.max(0, i - 2), Math.min(SAMPLES, i + 2)]
					const dx = read(path.x, i1) - read(path.x, i0)
					const dy = read(path.y, i1) - read(path.y, i0)
					const wide = (0.0125 * read(path.size, i)) / (Math.hypot(dx, dy) || 1)
					edges.set([read(path.x, i), read(path.y, i), read(path.z, i), -dy * wide, dx * wide], (d * (BENDS + 1) + b) * 5)
				}
			}
			strips.forEach((s, n) => {
				s.mesh.visible = n * PER < dashes
				// Sorted by its farthest dash, so whatever flies along the line is always in front of it.
				if (s.mesh.visible) s.mesh.position.z = Math.min(...[n, n + 1].map((end) => read(path.z, find(path.flown, end * PER * GAP)))) - 0.06
			})
		}

		/** Place and heading at a sample, as the camera sees it now. */
		const where = (i: number, reach = 7) => {
			const see = (n: number): Point => {
				const k = 10 / (camera.position.z - read(path.z, n))
				return [(read(path.x, n) - camera.position.x) * k, (read(path.y, n) - camera.position.y) * k]
			}
			const a = see(Math.max(0, i - reach))
			const b = see(Math.min(SAMPLES, i + reach))
			return {
				x: read(path.x, i),
				y: read(path.y, i),
				z: read(path.z, i),
				size: read(path.size, i),
				heading: Math.atan2(b[1] - a[1], b[0] - a[0])
			}
		}
		/** Which way up: 1, then -1 after the first roll, then 1 again. */
		const roll = (done: number) => Math.cos(Math.PI * (smoothstep(done, mark.rollA - 0.02, mark.rollA + 0.03) + smoothstep(done, mark.rollB - 0.025, mark.rollB + 0.025)))
		/** A point in the craft as a point in space. */
		const outOf = (at: Point, craft: { x: number; y: number; size: number; heading: number }, flip = 1): Point => {
			const [c, s] = [Math.cos(craft.heading) * craft.size, Math.sin(craft.heading) * craft.size]
			return [craft.x + at[0] * c - at[1] * flip * s, craft.y + at[0] * s + at[1] * flip * c]
		}

		const pose = (time: number) => {
			const { p } = story
			;[camera.position.x, camera.position.y] = shot(p)
			const { right: hw, top: hh } = frame()

			// Sky things.
			sky.position.x = camera.position.x * 0.6
			const [sx, sy] = seenAt(hw * (mobile ? 0.5 : 0.7), hh * lerp(-0.42, 0.02, smoothstep(p, 0, 0.9)), -22, p)
			sun.position.set(sx, sy, -22)
			rays.rotation.z = time * 0.025 + p * 0.5
			const [mx, my] = seenAt(hw * (mobile ? -0.62 : -0.42), hh * lerp(1.3, 0.8, smoothstep(p, 0.4, 0.9)), -21, p)
			ringed.position.set(mx, my, -21)
			ringed.rotation.z = 0.1 + Math.sin(time * 0.2) * 0.03
			for (const h of hung) {
				const z = h.s.position.z
				const [x, y] = seenAt(h.at[0] * hw, h.at[1] * hh, z, h.when)
				h.s.position.x = x + (h.when - p) * h.drift * 6 + Math.sin(time * 0.16 + h.seed) * h.drift * 0.6
				h.s.position.y = y + Math.sin(time * 0.4 + h.seed) * 0.04
			}
			// A phone has no room for it beside the loop, so there it floats away first.
			if (mobile) balloon.position.y += smoothstep(p, 0.56, 0.72) * 3.4
			balloon.rotation.z = Math.sin(time * 0.7) * 0.035
			if (chute) {
				// Down on the right, and into the clouds before the plane comes to rest there.
				const drop = clamp((p - 0.5) / 0.42, 0, 1)
				const [x, y] = seenAt(hw * 0.88 + Math.sin(time * 0.5) * 0.06, hh * lerp(1.7, -0.75, drop), -9.6, p)
				chute.position.set(x, y, -9.6)
				chute.rotation.z = Math.sin(time * 1.1) * 0.09
			}
			flock.position.x += (0.27 - p) * 9
			for (const [i, b] of birds.entries()) {
				const flap = Math.sin(time * b.beat + i)
				for (const wing of b.wings) wing.scale.y = 0.35 + flap * 0.75
			}

			// The plane.
			const done = progress(p)
			const i = find(path.done, done)
			const now = where(i)
			const air = smoothstep(done, mark.up, mark.up + 0.08)
			const rest = smoothstep(done, 0.95, 1)
			const flip = roll(done)
			const caught = bump(done, mark.bottom, mark.bottom + 0.05)
			// It comes out of the last climb level and hangs there.
			const level = Math.atan2(Math.sin(0.1 - now.heading), Math.cos(0.1 - now.heading))
			now.heading += level * smoothstep(done, 0.9, 1) + Math.sin(time * 1.3) * (0.008 * air + 0.018 * rest)
			now.y += now.size * (Math.sin(time * 1.9) * 0.012 * air + Math.sin(time * 34) * 0.003 * (1 - air) - caught * 0.035)
			now.x += now.size * Math.sin(time * 0.8) * 0.02 * rest
			craft.position.set(now.x, now.y, now.z)
			craft.rotation.z = now.heading
			craft.scale.set(now.size, now.size * flip, 1)
			blades.forEach((b, n) => {
				b.scale.y = Math.cos(time * 27 + n * 1.57)
			})
			;(blur.material as { opacity: number }).opacity = 0.42 + Math.sin(time * 41) * 0.08

			for (const t of tails) {
				const spine = (n: number): Point => {
					const u = n / 12
					const wave = Math.sin(time * t.speed - u * 7 + t.phase) * 0.034 * u ** 0.8 + Math.sin(time * 2.3 - u * 3) * 0.012 * u
					return [knot[0] - u * t.length, knot[1] + t.drop * u + 0.05 * u * u + wave]
				}
				for (let n = 0; n < 12; n++) {
					const [a, b] = [spine(n), spine(n + 1)]
					const [wa, wb] = [0.011 + 0.012 * (n / 12), 0.011 + 0.012 * ((n + 1) / 12)]
					t.points.setXYZ(n * 4, a[0], a[1] + wa, 0)
					t.points.setXYZ(n * 4 + 1, a[0], a[1] - wa, 0)
					// The last piece is cut to a swallowtail point.
					t.points.setXYZ(n * 4 + 2, b[0] - (n === 11 ? 0.02 : 0), b[1] + wb, 0)
					t.points.setXYZ(n * 4 + 3, b[0], b[1] - wb, 0)
				}
				t.points.needsUpdate = true
			}

			// The passenger: out at the top of the loop, straight down, and back in the seat at the bottom.
			const fall = clamp((done - mark.top) / (mark.bottom - mark.top), 0, 1)
			const wave = Math.sin(time * 5.5)
			if (fall > 0 && fall < 1) {
				const from = outOf(SEAT, where(find(path.done, mark.top)))
				const to = outOf(SEAT, where(find(path.done, mark.bottom)))
				const down = 0.35 * fall + 0.65 * fall * fall
				robot.position.set(lerp(from[0], to[0], fall), lerp(from[1], to[1], down), now.z + (fall < 0.07 || fall > 0.94 ? 0.002 : 0.05))
				robot.rotation.z = Math.PI + smoothstep(fall, 0.06, 0.96) * Math.PI * 3 + wave * 0.05
				robot.scale.setScalar(now.size)
			} else {
				const seat = outOf([SEAT[0], SEAT[1] + (wave * 0.004 - caught * 0.03) * (1 - rest * 0.3)], now, flip)
				robot.position.set(seat[0], seat[1], now.z + 0.002)
				robot.rotation.z = now.heading + wave * 0.035 * flip
				robot.scale.set(now.size, now.size * flip, 1)
			}
			const pop = clamp((done - mark.bottom) / 0.045, 0, 1)
			catchStars.forEach((s, n) => {
				const a = 0.25 + (n / 6) * (Math.PI - 0.5)
				const [cx, cy] = outOf([SEAT[0] + Math.cos(a) * (0.1 + pop * 0.16), SEAT[1] + 0.04 + Math.sin(a) * (0.1 + pop * 0.16)], now)
				s.position.set(cx, cy, now.z + 0.06)
				s.scale.setScalar(Math.max(0.001, bump(pop, 0, 1) * now.size))
				s.rotation.z = pop * 2 + n
			})

			// Dashes grow in just behind the tail and shrink away with age.
			const flown = read(path.flown, i)
			const TAIL = mobile ? 7 : 8.5
			for (let d = 0; d < dashes; d++) {
				const { mesh, points } = strips[Math.floor(d / PER)]
				const age = flown - d * GAP
				const full = smoothstep(age, 0.6, 0.8) * (1 - smoothstep(age, TAIL * 0.55, TAIL))
				// Thinner than this it would break up into specks.
				const wide = full < 0.16 ? 0 : full
				for (let b = 0; b < BENDS; b++) {
					const v = ((d % PER) * BENDS + b) * 4
					for (const end of [0, 1]) {
						const e = (d * (BENDS + 1) + b + end) * 5
						const z = edges[e + 2] - 0.06 - mesh.position.z
						points.setXYZ(v + end * 2, edges[e] + edges[e + 3] * wide, edges[e + 1] + edges[e + 4] * wide, z)
						points.setXYZ(v + end * 2 + 1, edges[e] - edges[e + 3] * wide, edges[e + 1] - edges[e + 4] * wide, z)
					}
				}
				points.needsUpdate = true
			}

			for (const f of followers) {
				const n = find(path.flown, flown - f.lag)
				const at = where(n, 5)
				f.g.visible = flown > f.lag + 0.2
				f.g.position.set(at.x, at.y + at.size * Math.sin(time * 2.4 + f.seed) * 0.018, at.z - 0.02)
				f.g.rotation.z = at.heading + Math.sin(time * 1.7 + f.seed) * 0.09
				f.g.scale.set(at.size, at.size * roll(read(path.done, n)), 1)
			}
		}

		return {
			idle: pose,
			resize() {
				const { right: hw, top: hh } = frame()
				const far = frame(HILLS_Z)
				const tall = Math.max(far.height * (mobile ? 0.3 : 0.37), (far.width * 1.14) / HILLS_RATIO)
				hills.scale.setScalar(tall)
				const width = tall * HILLS_RATIO
				const [cx, cy] = shot(0)
				// Narrow frames show only the part of the hills with the airstrip on it.
				const shown = clamp(cx - far.width * 0.2 - (540 / 1774 - 0.5) * width, cx + far.width * 0.56 - width / 2, cx - far.width * 0.56 + width / 2)
				hills.position.set(mobile ? shown : cx + 0.4, cy + far.bottom - 0.35, HILLS_Z)
				const by = (s: Sprite, u: number, sink: number) => {
					const [x, y] = seenAt(hw * u, -hh, s.position.z, 0)
					s.position.set(x, y - sink, s.position.z)
				}
				by(pines, mobile ? -0.95 : -0.93, 0.25)
				by(tree, mobile ? 1 : 0.92, 0.3)
				plot()
				pose(0)
			}
		}
	}
}

export default scene
