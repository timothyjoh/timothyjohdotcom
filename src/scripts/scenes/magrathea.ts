// "Magrathea": the camera drifts in on a workshop floating in space. Small planets roll out of a furnace, get
// hammered, checked, painted and polished on a belt, and a claw lifts one off and throws it out among the big ones.
//
// The timeline only turns one number, `story.p`. Everything else is worked out from it (or from the clock) in pose(),
// so the wheels, the belt and the planets always agree, forwards and backwards.
// Joint numbers are from design/homepage-scenes/magrathea/MANIFEST.md.
import { AlwaysStencilFunc, EqualStencilFunc, ReplaceStencilOp } from 'three'
import type { Group, Material } from 'three'
import type { SceneDef, Sprite } from './engine'

type Point = [number, number]

const TAU = Math.PI * 2
const BELT_Y = -1.2
/** Where planets pause under the hammer. */
const FORGE = 1.95
const BELT_LEFT = -0.45

const HOT = [1, 0.87, 0.42]
const CLAY = [0.6, 0.25, 0.12]

// Moments in the story.
const GRAB = 0.36
const RELEASE = 0.745
const ARRIVE = 0.875

const art = (name: string) => `/home/scenes/magrathea/${name}.webp`

const scene: SceneDef = {
	textures: {
		space: art('bg-space'),
		ringed: art('far-ringed'),
		banded: art('far-banded'),
		built: art('far-built'),
		skyline: art('skyline'),
		furnace: art('furnace'),
		conveyor: art('conveyor'),
		roller: art('roller'),
		cog: art('gear-teal'),
		brass: art('gear-gold'),
		upper: art('arm-upper'),
		fore: art('arm-fore'),
		clawOpen: art('claw-open'),
		clawClosed: art('claw-closed'),
		saffron: art('planet-saffron'),
		scarlet: art('planet-scarlet'),
		flags: art('planet-flags'),
		striped: art('planet-striped'),
		double: art('planet-double'),
		crater: art('planet-crater'),
		tim: art('tim-body'),
		timArm: art('tim-arm'),
		hammerer: art('robot-hammer'),
		hammer: art('robot-hammer-arm'),
		painter: art('robot-paint'),
		brush: art('robot-paint-arm'),
		polisher: art('robot-polish'),
		checker: art('robot-check'),
		rockBig: art('near-rock-big'),
		rockSmall: art('near-rock-small'),
		chain: art('near-chain'),
		pipe: art('near-pipe')
	},
	skipOnMobile: ['built', 'skyline', 'polisher', 'checker', 'striped', 'crater', 'rockBig', 'chain', 'pipe'],
	get focus() {
		return matchMedia('(max-width: 900px)').matches ? { x: 2.5, w: 4.8 } : { x: 2.55, w: 6.55 }
	},
	build({ scene, camera, sprite, paint, cover, frame, timeline, mobile, gsap, THREE }) {
		const { MathUtils } = THREE
		const { clamp, lerp } = MathUtils

		/** Where planets pause under the brush. Wide frames have two more robots, so they need a longer belt. */
		const FINISH = mobile ? 4.13 : 4.38
		const STEP = FINISH - FORGE
		const BELT_RIGHT = mobile ? 5.1 : 5.4
		const longer = mobile ? 1 : 1.055
		/** Moves a place on the belt as drawn to where it is on the longer one. */
		const stretch = (x: number) => (mobile ? x : (x - 2.33) * longer + 2.5)

		const story = { p: 0 }
		if (mobile) {
			// The picture is only in full view for the middle third of the scroll on a phone.
			timeline.to(story, { p: 0.33, duration: 0.28, ease: 'none' }, 0)
			timeline.to(story, { p: 1, duration: 0.44, ease: 'none' }, 0.28)
		} else {
			timeline.to(story, { p: 1, duration: 1, ease: 'none' }, 0)
		}

		/** How far the story is through the stretch from a to b, eased. */
		const during = (a: number, b: number, ease = 'power1.inOut') =>
			gsap.parseEase(ease)(clamp((story.p - a) / (b - a), 0, 1))
		/** 0 outside a..b, 1 in the middle. */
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
		const ribbon = (quads: number, color: string, z: number) => {
			const geometry = new THREE.BufferGeometry()
			const points = new THREE.Float32BufferAttribute(new Float32Array(quads * 12), 3)
			geometry.setAttribute('position', points)
			geometry.setIndex(Array.from({ length: quads }, (_, i) => [0, 1, 2, 2, 1, 3].map((n) => n + i * 4)).flat())
			const mesh = new THREE.Mesh(geometry, paint(color))
			mesh.position.z = z
			mesh.frustumCulled = false
			scene.add(mesh)
			return { mesh, points }
		}
		const starPoints = (r: number, waist: number, spikes = 4): Point[] =>
			Array.from({ length: spikes * 2 }, (_, i) => {
				const a = (i / (spikes * 2)) * TAU + Math.PI / 2
				const d = i % 2 ? r * waist : r
				return [Math.cos(a) * d, Math.sin(a) * d]
			})

		// ---- Far away ----
		cover(sprite('space', { z: -24, h: 24.7 }), 1.42)
		const stars = Array.from({ length: mobile ? 14 : 30 }, (_, i) => {
			const across = (i * 0.618 + 0.13) % 1
			return {
				mesh: shape(starPoints(1, 0.3), i % 5 ? '#ffe9a8' : '#8fe3d5', 1, undefined, -23),
				// Crowded toward the picture's side, sparse behind the words.
				u: 1 - across ** 1.6 * 1.05,
				v: (i * 0.755 + 0.31) % 1,
				size: 0.1 + 0.16 * ((i * 0.37) % 1),
				beat: 0.7 + ((i * 0.53) % 1) * 1.6
			}
		})
		const ringed = sprite('ringed', { z: -18, h: 7.4 })
		const built = mobile ? null : sprite('built', { z: -16, h: 2.1 })
		const banded = sprite('banded', { x: 7.6, y: -10.2, z: -14, h: 12 })
		const skyline = mobile ? null : sprite('skyline', { x: 4.6, y: -0.4, z: -8, h: 4.3 })

		// Loose rocks between the workshop and the sky.
		const drift = (mobile ? [1, 3] : [0, 1, 2, 3]).map((i) => {
			const s = sprite('rockSmall', { z: -5 + i * 0.7, h: 0.42 + (i % 3) * 0.16, rot: i * 1.7 })
			s.setTint('#125a60', 0.6)
			return { s, x: [2.2, 6.6, 9.2, 5][i], y: [3.6, 0.7, -3.5, -3.1][i], far: [5, 6, 7, 6][i], seed: i * 1.9 }
		})

		// ---- Furnace ----
		const FURNACE_H = 3.29
		const furnace = group(0.55, -1.61, -1.6)
		sprite('furnace', { h: FURNACE_H, anchor: [0.5, 0.0043], parent: furnace })
		/** A pixel of furnace.webp as a point in the furnace group. */
		const inFurnace = (px: number, py: number): Point => [
			(px / 1172 - 551 / 1172) * FURNACE_H,
			(1 - py / 1172 - 0.0043) * FURNACE_H
		]
		const mouth = inFurnace(735, 850)
		const halos = [1.24, 1.1].map((size, i) => {
			const arch: Point[] = [[480, 1010], [488, 800], [560, 660], [680, 585], [850, 590], [950, 690], [985, 830], [985, 1010]]
			const mesh = shape(arch.map(([px, py]) => inFurnace(px, py)).map(([x, y]) => [x - mouth[0], y - mouth[1]]), '#ff9a2e', 0.1, furnace)
			mesh.position.set(mouth[0], mouth[1], 0.004)
			return { mesh, size, beat: i }
		})
		const flames = [
			{ color: '#f2700f', base: 0.62, wild: 0.2, speed: 5.1, inset: 0 },
			{ color: '#ff9d1c', base: 0.42, wild: 0.18, speed: 6.7, inset: 0.05 },
			{ color: '#ffdf6a', base: 0.2, wild: 0.12, speed: 8.3, inset: 0.11 }
		].map((f, i) => {
			const strip = ribbon(8, f.color, 0)
			furnace.add(strip.mesh)
			strip.mesh.position.z = 0.005 + i * 0.001
			return { ...f, ...strip }
		})
		const [fireLeft, fireY] = inFurnace(566, 1008)
		const [fireRight] = inFurnace(956, 1008)

		const chimney = inFurnace(580, 150)
		const puffs = Array.from({ length: 6 }, (_, i) => {
			const g = group(0, 0, -1.7 - i * 0.004)
			const blobs = [[-0.62, -0.08, 0.5], [0, 0.22, 0.66], [0.64, 0, 0.46], [0.1, -0.24, 0.56]]
			for (const [layer, color] of ['#17626a', '#27807f'].entries()) {
				for (const [x, y, r] of blobs) {
					const blob = new THREE.Mesh(new THREE.CircleGeometry(r * (layer ? 0.7 : 1), 9), paint(color))
					blob.position.set(x - layer * 0.1, y + layer * 0.13, layer * 0.001)
					blob.rotation.z = i + x
					g.add(blob)
				}
			}
			return g
		})

		// ---- Tim, who comes up from behind the belt ----
		const tim = group(0, 0, -1.2)
		/** Scene units per pixel of the cut-out both pieces came from. */
		const TIM_PX = 0.0036
		const timBody = sprite('tim', { h: 1392 * TIM_PX, anchor: [0.1064, 0.2184], parent: tim })
		const timShoulder: Point = [(900 - 380) * TIM_PX, (1088 - 710) * TIM_PX]
		/** From the shoulder to the middle of the wrench's jaws. */
		const reachOut: Point = [(62 - 900) * TIM_PX, (710 - 612) * TIM_PX]
		const timArm = sprite('timArm', {
			x: timShoulder[0],
			y: timShoulder[1],
			z: 0.02,
			h: 465 * TIM_PX,
			anchor: [0.8823, 0.628],
			parent: tim
		})
		// He only shows above the belt; this marks the part of the frame where he may be drawn.
		const stage = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), paint('#000'))
		stage.position.set(2, 10 - 1.56, -1.3)
		stage.frustumCulled = false
		scene.add(stage)
		const marker = stage.material as Material
		marker.colorWrite = false
		marker.stencilWrite = true
		marker.stencilRef = 1
		marker.stencilFunc = AlwaysStencilFunc
		marker.stencilZPass = ReplaceStencilOp
		for (const part of [timBody, timArm]) {
			const material = part.mesh.material as Material
			material.stencilWrite = true
			material.stencilRef = 1
			material.stencilFunc = EqualStencilFunc
		}

		// ---- Belt ----
		sprite('conveyor', { x: stretch(2.33), y: -2.01, h: 1.65 }).scale.x = longer
		const slats = ribbon(48, '#3f9d9b', 0.01)
		const SLAT_GAP = 0.27
		const rollers = Array.from({ length: 8 }, (_, i) =>
			sprite('roller', { x: stretch(0.083 + i * 0.6415), y: -1.476, z: 0.02, h: 0.3, rot: i * 0.35 })
		)
		// Ten teeth against eight, so they mesh. The brass one carries the underside of the belt.
		const brass = sprite('brass', { x: 1.42, y: -2.2, z: 0.1, h: 0.96 })
		const cog = sprite('cog', { x: 2.36, y: -2.5, z: 0.08, h: 1.2 })
		cog.setTint('#06343a', 0.5)

		const scale = mobile ? 1.04 : 0.92
		const ledge = (x: number, w: number) => {
			const g = group(x, BELT_Y - 0.05, 0.36)
			shape([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.03, -0.055], [-w / 2 + 0.03, -0.055]], '#a6e0dc', 1, g)
			shape([[-w / 2 + 0.03, -0.055], [w / 2 - 0.03, -0.055], [w / 2 - 0.12, -0.13], [-w / 2 + 0.12, -0.13]], '#1d7c7d', 1, g, 0.001)
		}
		const robot = (name: string, x: number, h: number, anchor: Point, z = 0.4) => {
			ledge(x, h * 0.62 * scale)
			const root = group(x, BELT_Y - 0.045, z)
			const body = sprite(name, { h: h * scale, anchor, warp: 'breathe', parent: root })
			return { root, body }
		}
		const limb = (body: Sprite, root: Group, name: string, at: Point, h: number, anchor: Point, z: number) =>
			sprite(name, {
				x: (at[0] - body.anchor[0]) * body.size.x,
				y: (at[1] - body.anchor[1]) * body.size.y,
				z,
				h: h * body.size.y,
				anchor,
				parent: root
			})
		const hammerer = robot('hammerer', FORGE - (mobile ? 0.86 : 0.82), 1.14, [0.614, 0.013])
		const hammer = limb(hammerer.body, hammerer.root, 'hammer', [0.88, 0.487], 0.58, [0.801, 0.135], 0.02)
		// Turned over, so that the face of the hammer leads the swing.
		hammer.scale.x = -1
		const painter = robot('painter', FINISH - (mobile ? 0.95 : 0.8), 1.14, [0.474, 0.01])
		const brush = limb(painter.body, painter.root, 'brush', [0.353, 0.488], 0.56, [0.134, 0.123], 0.02)
		const checker = mobile ? null : robot('checker', FORGE + 0.72, 1.1, [0.506, 0.01], 0.37)
		const polisher = mobile ? null : robot('polisher', FINISH + 0.74, 1.04, [0.688, 0.009])

		const sparks = Array.from({ length: 6 }, (_, i) =>
			shape(starPoints(0.09 + (i % 3) * 0.025, 0.36), i % 2 ? '#ffe27a' : '#ff8d1f', 1, undefined, 0.45)
		)
		const tick = group(0, 0, 0.46)
		shape(starPoints(0.31, 0.84, 8), '#073238', 1, tick)
		shape([[-0.18, 0.0], [-0.1, 0.09], [-0.04, 0.02], [0.12, 0.2], [0.21, 0.12], [-0.03, -0.15]], '#ffd34d', 1, tick, 0.001)
		const glints = Array.from({ length: mobile ? 0 : 3 }, (_, i) =>
			shape(starPoints(0.13 - i * 0.02, 0.24), '#fff6d6', 1, undefined, 0.44)
		)

		// ---- Planets ----
		// Number i is under the hammer when the belt has moved i steps. Number 0 is the one that gets lifted.
		const order: [string, number][] = mobile
			? [['flags', 0.8], ['scarlet', 0.66], ['saffron', 0.68], ['flags', 0.8], ['scarlet', 0.66], ['double', 0.68], ['flags', 0.8]]
			: [['striped', 0.68], ['double', 0.66], ['saffron', 0.68], ['flags', 0.8], ['scarlet', 0.66], ['striped', 0.68], ['crater', 0.68]]
		const planets = order.map(([name, h], n) => {
			const i = n - 2
			const root = group(0, 0, 0.3)
			const middle = name === 'flags' ? 0.4372 : 0.5
			const s = sprite(name, { h, anchor: [0.5, middle], parent: root })
			return { i, root, s, name, foot: (middle - 0.012) * h, tint: s.mesh.material.uniforms.uTint.value }
		})
		const hero = planets[2]

		// ---- Claw ----
		const UPPER_H = 0.82
		const FORE_H = 0.41
		const CLAW_H = 1.47
		const upperLength = Math.hypot(0.7325 * 871, 0.0558 * 287) * (UPPER_H / 287)
		const upperTilt = Math.atan2(-0.0558 * 287, 0.7325 * 871)
		const foreLength = 0.8107 * 745 * (FORE_H / 141)
		const GRIP = 0.649 * CLAW_H
		const post = group(0, 0, 0.49)
		shape([[-0.15, 0], [0.15, 0], [0.15, 24], [-0.15, 24]], '#1c7f80', 1, post)
		shape([[-0.15, 0], [-0.04, 0], [-0.04, 24], [-0.15, 24]], '#53b5b2', 1, post, 0.001)
		const upper = sprite('upper', { z: 0.5, h: UPPER_H, anchor: [0.132, 0.4669] })
		const claw = group(0, 0, 0.52)
		const clawOpen = sprite('clawOpen', { h: CLAW_H * (502 / 504), anchor: [0.5111, 0.8705], parent: claw })
		const clawClosed = sprite('clawClosed', { h: CLAW_H, anchor: [0.4878, 0.871], parent: claw })
		// A nut on each knuckle. Tim tightens the one on his side before the throw.
		const NUT: Point = [0.43, -0.8]
		const nuts = [-1, 1].map((side) => {
			const g = group(0, 0, 0.001, claw)
			const hex = (radius: number, from = 0, to = 6): Point[] =>
				Array.from({ length: to - from + 1 }, (_, i) => [Math.cos(((from + i) / 6) * TAU) * radius, Math.sin(((from + i) / 6) * TAU) * radius])
			shape(hex(0.15), '#0d4a50', 1, g)
			const turning = group(0, 0, 0.001, g)
			shape(hex(0.108), '#f6b62d', 1, turning)
			shape(hex(0.108, 3, 6), '#c47a12', 1, turning, 0.0005)
			shape(starPoints(0.045, 1, 5), '#5a2f0c', 1, turning, 0.001)
			return { side, g, turning }
		})
		const chips = Array.from({ length: 3 }, (_, i) => {
			const s = shape(starPoints(0.17 - i * 0.035, 0.24), i ? '#ffe27a' : '#fff6d6', 1, undefined, 0.6)
			s.renderOrder = 2
			return s
		})
		const fore = sprite('fore', { z: 0.54, h: FORE_H, anchor: [0.0933, 0.4716] })

		// ---- The throw ----
		const trails = [ribbon(26, '#ff8d1f', 0), ribbon(26, '#ffe9a8', 0)]
		for (const t of trails) t.mesh.renderOrder = 1
		const burst = Array.from({ length: 7 }, (_, i) => shape(starPoints(0.13, 0.34), i % 2 ? '#ffe27a' : '#fff6d6'))
		const newStar = shape(starPoints(1, 0.2), '#fff6d6')
		const path: Point[] = [[0.84, 1], [0.25, 2.9], [2.0, 3.35], [2.76, 2.3]]
		const along = (t: number): Point => {
			const k = 1 - t
			const w = [k * k * k, 3 * k * k * t, 3 * k * t * t, t * t * t]
			return [0, 1].map((axis) => path.reduce((sum, point, i) => sum + point[axis] * w[i], 0)) as Point
		}

		// ---- Close to the camera ----
		const rockBig = mobile ? null : sprite('rockBig', { z: 3, h: 1.32 })
		const rockSmall = sprite('rockSmall', { z: 3.1, h: 0.5 })
		const chain = mobile ? null : sprite('chain', { x: 0.36, y: 2.42, z: 2.5, h: 1.3, anchor: [0.5, 0.9917] })
		const pipe = mobile ? null : sprite('pipe', { x: 3.5, y: -1.98, z: 3.2, h: 1.42 })

		const place = { ringedY: 2.1, builtX: 4.42, builtY: 2.78, top: 3.15 }
		let swing = 0
		let lastWrist = 0

		const pose = (time: number, dt: number) => {
			const { p } = story

			// Camera: in from the left and far back, then a slow sideways drift.
			const near = during(-0.12, 0.5, 'sine.inOut')
			const late = during(0.5, 1, 'sine.inOut')
			camera.position.set(lerp(-3.1, 0, near) + late * 0.06, lerp(-0.75, 0, near) + late * 0.12, lerp(15.2, 10, near))

			// Far things slide on their own as well, each at its own pace.
			ringed.position.set(lerp(5.6, 3.3, p), place.ringedY * 2.8 + Math.sin(time * 0.3) * 0.12, -18)
			ringed.rotation.z = lerp(0.08, -0.06, p) + Math.sin(time * 0.22) * 0.015
			banded.position.x = lerp(9.6, 6.4, p)
			banded.rotation.z = lerp(-0.2, 0.12, p)
			if (built) {
				built.position.set(place.builtX * 2.6 + lerp(-1.6, 0, during(0.1, 0.6)), place.builtY * 2.6 + Math.sin(time * 0.4 + 2) * 0.1, -16)
			}
			if (skyline) {
				skyline.position.y = -0.4 + Math.sin(time * 0.45) * 0.05
				skyline.mesh.position.x = lerp(1.3, -0.3, p)
			}
			for (const r of drift) {
				r.s.position.set(r.x - p * r.far, r.y + Math.sin(time * 0.5 + r.seed) * 0.12, r.s.position.z)
				r.s.rotation.z = r.seed + p * 3 + time * 0.08
			}
			for (const s of stars) {
				const blink = 0.62 + 0.38 * Math.sin(time * s.beat + s.beat * 9)
				s.mesh.scale.setScalar(s.size * (0.45 + 0.75 * blink))
			}

			// The belt rolls the whole time but slows as planets reach the robots.
			const even = p < 0.34 ? p / 0.34 : 1 + (p - 0.34) / 0.23
			const turns = even - (0.8 / TAU) * Math.sin(even * TAU)
			const travel = turns * STEP
			const work = 1 - MathUtils.smoothstep(Math.abs(turns - Math.round(turns)), 0.08, 0.3)
			rollers.forEach((r, i) => {
				r.rotation.z = i * 0.35 - travel / 0.15
			})
			brass.rotation.z = travel / 0.42
			cog.rotation.z = 0.16 - (travel / 0.42) * 0.8
			for (let i = 0; i < 48; i++) {
				const under = i >= 24
				const n = i % 24
				const shift = (((under ? -travel : travel) % SLAT_GAP) + SLAT_GAP) % SLAT_GAP
				const left = (under ? 0.1 : BELT_LEFT) + (n - 1) * SLAT_GAP + shift
				const [from, to] = under ? [stretch(0.02), stretch(4.7)] : [BELT_LEFT, BELT_RIGHT]
				const a = clamp(left, from, to)
				const b = clamp(left + 0.045, from, to)
				const y = under ? -1.695 : BELT_Y - 0.02
				const h = under ? 0.055 : 0.06
				slats.points.setXYZ(i * 4, a, y, 0)
				slats.points.setXYZ(i * 4 + 1, a, y - h, 0)
				slats.points.setXYZ(i * 4 + 2, b, y, 0)
				slats.points.setXYZ(i * 4 + 3, b, y - h, 0)
			}
			slats.points.needsUpdate = true

			// Fire and smoke.
			const breath = 0.5 + 0.5 * Math.sin(time * 2.1)
			for (const h of halos) {
				h.mesh.scale.setScalar(h.size + 0.035 * Math.sin(time * 2.1 - h.beat))
				;(h.mesh.material as Material).opacity = 0.09 + breath * 0.1
			}
			for (const f of flames) {
				const left = fireLeft + f.inset
				const width = fireRight - f.inset - left
				const height = (n: number) =>
					f.base * Math.sin((n / 8) * Math.PI) ** 0.6 +
					(n % 2 ? f.wild : -f.wild * 0.5) * Math.sin((n / 8) * Math.PI) * (0.65 + 0.35 * Math.sin(time * f.speed + n * 1.9))
				for (let n = 0; n < 8; n++) {
					const [x1, x2] = [left + (width * n) / 8, left + (width * (n + 1)) / 8]
					f.points.setXYZ(n * 4, x1, fireY + Math.max(0, height(n)), 0)
					f.points.setXYZ(n * 4 + 1, x1, fireY, 0)
					f.points.setXYZ(n * 4 + 2, x2, fireY + Math.max(0, height(n + 1)), 0)
					f.points.setXYZ(n * 4 + 3, x2, fireY, 0)
				}
				f.points.needsUpdate = true
			}
			puffs.forEach((g, i) => {
				const life = (time * 0.09 + p * 1.2 + i / puffs.length) % 1
				g.position.x = furnace.position.x + chimney[0] - life * life * 1.1 + Math.sin(life * 7 + i) * 0.07
				g.position.y = furnace.position.y + chimney[1] - 0.1 + life * 2.7
				g.scale.setScalar(Math.max(0.001, (0.1 + life * 0.34) * (1 - MathUtils.smoothstep(life, 0.6, 1))))
				g.rotation.z = Math.sin(life * 3 + i) * 0.3
			})

			// Hammerer: a slow lift, a fast hit.
			const beat = (time * 0.95) % 1
			const lift = beat < 0.55 ? MathUtils.smoothstep(beat, 0.08, 0.55) : beat < 0.66 ? 1 - ((beat - 0.55) / 0.11) ** 2 : 0
			const blow = 1 - lift
			const hit = work * bump(beat, 0.64, 0.86)
			hammerer.root.rotation.z = lerp(-0.03 + Math.sin(time * 1.7) * 0.02, lerp(0.14, -0.16, blow), work)
			hammerer.root.position.x = FORGE - (mobile ? 0.86 : 0.82) + work * lerp(-0.05, 0.1, blow)
			hammer.rotation.z = lerp(0.35 + Math.sin(time * 1.7) * 0.06, lerp(0.45, -0.52, blow), work)
			hammerer.body.setWarp(Math.sin(time * 2.2) * 0.025)
			sparks.forEach((s, i) => {
				const life = beat < 0.655 ? 1 : (beat - 0.655) / 0.3
				const a = 0.35 + i * 0.5
				const r = 0.12 + (1 - (1 - Math.min(life, 1)) ** 3) * (0.42 + (i % 3) * 0.1)
				s.position.set(FORGE - 0.04 + Math.cos(a) * r, BELT_Y + 0.7 + Math.sin(a) * r * 0.8, 0.45)
				s.scale.setScalar(life >= 1 ? 0.001 : Math.max(0.001, work * (1 - life * life)))
				s.rotation.z = life * 2 + i
			})

			// Painter: long strokes, leaning into them.
			const stroke = Math.sin(time * 3.4)
			painter.root.rotation.z = lerp(Math.sin(time * 1.3 + 1) * 0.025, -0.07 + stroke * 0.05, work)
			brush.rotation.z = lerp(-0.75 + Math.sin(time * 1.3) * 0.05, -0.86 - stroke * 0.16, work)
			painter.body.setWarp(Math.sin(time * 1.9 + 1) * 0.025)

			// Checker: nods along, and ticks off each planet as it leaves.
			if (checker) {
				checker.root.rotation.z = Math.sin(time * 1.5 + 2) * 0.018 + work * Math.max(0, Math.sin(time * 2.6)) * 0.06
				checker.body.setWarp(Math.sin(time * 2 + 2) * 0.025)
				const past = turns - Math.floor(turns)
				const pop = past < 0.04 ? 0 : past < 0.2 ? gsap.parseEase('back.out(3)')((past - 0.04) / 0.16) : 1 - MathUtils.smoothstep(past, 0.42, 0.56)
				tick.position.set(FORGE + 0.36, BELT_Y + 1.12 + past * 0.3, 0.46)
				tick.scale.setScalar(Math.max(0.001, pop * 1.05))
				tick.rotation.z = Math.sin(time * 3) * 0.06
			} else tick.visible = false

			// Polisher: quick little rubs.
			if (polisher) {
				const rub = Math.sin(time * 7)
				polisher.root.rotation.z = lerp(Math.sin(time * 1.4) * 0.015, 0.03 + rub * 0.035, work)
				polisher.root.position.x = FINISH + 0.74 + work * rub * 0.022
				polisher.body.setWarp(Math.sin(time * 2.1 + 3) * 0.025)
			}
			glints.forEach((g, i) => {
				const life = (time * 0.7 + i / 3) % 1
				g.position.set(FINISH + [-0.14, 0.06, -0.24][i], BELT_Y + [0.6, 0.72, 0.32][i], 0.44)
				g.scale.setScalar(Math.max(0.001, work * bump(life, 0, 0.6)))
				g.rotation.z = life
			})

			// Planets along the belt.
			for (const planet of planets) {
				const { i, root, s, foot } = planet
				const u = turns - i
				const out = MathUtils.smoothstep(u, -0.66, -0.3)
				const x = FORGE + u * STEP
				const over = Math.max(0, x - BELT_RIGHT - 0.1)
				const away = over * over * 0.22
				root.visible = u > -0.66
				const bob = Math.sin(time * 1.6 + i * 2.1)
				const flat = Math.abs(u) < 0.3 ? hit * 0.13 : 0
				const size = lerp(0.2, 1, out) * (1 + bump(u, -0.42, -0.2) * 0.1)
				root.position.set(
					lerp(furnace.position.x + mouth[0], x, out),
					lerp(furnace.position.y + mouth[1] + 0.1, BELT_Y + foot * (1 - flat) + 0.012, out) + bump(out, 0, 1) * 0.16 + away,
					out < 1 ? lerp(-1.55, 0.3, out) : 0.3 - Math.min(over, 3)
				)
				root.scale.set(size * (1 + flat), size * (1 - flat), 1)
				if (planet.name === 'striped') s.rotation.z = -x / 0.34
				else s.rotation.z = bob * 0.035 + bump(u, -0.6, 0) * 0.16 + away * 0.4
				// White-hot from the furnace, then dull clay until the painter has been over it.
				const cool = MathUtils.smoothstep(u, -0.5, -0.12)
				const done = MathUtils.smoothstep(u, 0.82, 1.02)
				const tint = HOT.map((c, k) => lerp(c, CLAY[k], cool))
				planet.tint.set(tint[0], tint[1], tint[2], lerp(0.8, 0.5, cool) * (1 - done))
			}

			// Claw: down over the finished planet, up and across, a dip, then the throw.
			const reach = during(0.13, GRAB - 0.015, 'power2.inOut')
			const carry = during(GRAB + 0.012, 0.5, 'power2.inOut')
			const wind = during(0.695, 0.73, 'power2.inOut')
			const fling = during(0.73, 0.765, 'power2.out')
			const rest = during(0.762, 0.85, 'sine.in')
			const gripX = FINISH + 0.01
			const gripY = BELT_Y + hero.foot + 0.012 + GRIP
			const hold: Point = [1.2, 1.5]
			const high = place.top + 3.4
			const hover = p > 0.45 && p < 0.695 ? Math.sin(time * 1.1) * 0.025 : 0
			const wrist: Point = [
				lerp(lerp(3.3, gripX, reach), hold[0], carry) + wind * 0.14 - fling * 0.55,
				lerp(lerp(high, gripY, reach), hold[1], carry) + bump(carry, 0, 1) * 0.3 - wind * 0.42 + fling * 0.98 + rest * 3.4 + hover
			]
			const base: Point = [
				lerp(lerp(2.2, 3.0, reach), 0.52, carry) ,
				lerp(lerp(high + 2.4, 3.28, reach), 3.5, carry) + rest * 3.4
			]
			const gap = clamp(Math.hypot(wrist[0] - base[0], wrist[1] - base[1]), 0.4, upperLength + foreLength - 0.001)
			const heading = Math.atan2(wrist[1] - base[1], wrist[0] - base[0])
			const shoulder = heading + Math.acos(clamp((upperLength ** 2 + gap ** 2 - foreLength ** 2) / (2 * upperLength * gap), -1, 1))
			const elbow: Point = [base[0] + Math.cos(shoulder) * upperLength, base[1] + Math.sin(shoulder) * upperLength]
			const forearm = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0])
			post.position.set(base[0], base[1], 0.49)
			upper.position.set(base[0], base[1], 0.5)
			upper.rotation.z = shoulder - upperTilt
			fore.position.set(elbow[0], elbow[1], 0.54)
			fore.rotation.z = forearm
			const hand: Point = [elbow[0] + Math.cos(forearm) * foreLength, elbow[1] + Math.sin(forearm) * foreLength]
			// What hangs from it lags behind.
			if (dt > 0) {
				const pull = clamp(((hand[0] - lastWrist) / dt) * -0.09, -0.4, 0.4)
				swing = MathUtils.damp(swing, pull, 5, dt)
			}
			lastWrist = hand[0]
			const loose = carry > 0 ? 1 : 0.15
			const tilt = (swing + Math.sin(time * 1.3) * 0.035 * carry) * loose - fling * (1 - rest) * 0.55
			claw.position.set(hand[0], hand[1], 0.52)
			claw.rotation.z = tilt
			const held = p >= GRAB && p < RELEASE
			clawOpen.visible = !held
			clawClosed.visible = held
			if (held) {
				hero.root.position.set(hand[0] + Math.sin(tilt) * GRIP, hand[1] - Math.cos(tilt) * GRIP, 0.51)
				hero.s.rotation.z = tilt
				hero.root.scale.setScalar(1)
				hero.root.visible = true
				hero.tint.w = 0
			}

			// Tim: a peek, then up with a bounce, wrench on the nut, a few turns, and clear before the throw.
			const peek = during(0.42, 0.46, 'back.out(1.6)')
			const up = during(0.48, 0.565, 'back.out(1.5)')
			const sink = lerp(lerp(4.9, 3.35, peek), 0, up)
			const engaged = during(0.55, 0.59, 'power2.inOut') * (1 - during(0.665, 0.695, 'power2.inOut'))
			// Each turn: a steady push, then a quick swing back for the next bite.
			const crank = time * 0.62
			const phase = crank % 1
			const push = MathUtils.smoothstep(phase, 0.05, 0.5)
			const back = MathUtils.smoothstep(phase, 0.66, 0.95)
			const pulled = during(0.745, 0.8, 'back.out(2)')
			const timTilt = lerp(-0.05, 0, up) + Math.sin(time * 0.9) * 0.005 + engaged * (push - back) * 0.012
			const armTurn = lerp(lerp(0.12, -0.07, pulled) + Math.sin(time * 1.4) * 0.02, lerp(-0.03, 0.035, push - back), engaged)
			nuts.forEach(({ side, g, turning }) => {
				g.position.set(NUT[0] * side - 0.005, NUT[1], 0.001)
				turning.rotation.z = side > 0 ? ((Math.floor(crank) + push) * TAU) / 6 : 0.3
			})
			/** Where Tim has to stand for his wrench to meet a spot on the claw's plane. */
			const standFor = (x: number, y: number, turn: number, lean: number): Point => {
				const k = (camera.position.z + 1.2) / (camera.position.z - 0.52)
				const c = Math.cos(turn)
				const d = Math.sin(turn)
				const jaw = [timShoulder[0] + reachOut[0] * c - reachOut[1] * d, timShoulder[1] + reachOut[0] * d + reachOut[1] * c]
				return [
					camera.position.x + (x - camera.position.x) * k - (jaw[0] * Math.cos(lean) - jaw[1] * Math.sin(lean)),
					camera.position.y + (y - camera.position.y) * k - (jaw[0] * Math.sin(lean) + jaw[1] * Math.cos(lean))
				]
			}
			const waiting = standFor(hold[0] + NUT[0], hold[1] + NUT[1], 0, 0)
			const nutX = hand[0] + NUT[0] * Math.cos(tilt) - NUT[1] * Math.sin(tilt)
			const nutY = hand[1] + NUT[0] * Math.sin(tilt) + NUT[1] * Math.cos(tilt)
			const working = standFor(nutX, nutY, armTurn, timTilt)
			tim.position.set(
				lerp(waiting[0] + 0.12, working[0], engaged),
				lerp(waiting[1] + Math.sin(time * 1.4) * 0.012, working[1], engaged) - sink,
				-1.2
			)
			tim.rotation.z = timTilt
			tim.visible = sink < 4.8
			timArm.rotation.z = armTurn
			// Up from behind the belt with the rest of him, then in front of the claw.
			timArm.mesh.renderOrder = p > 0.55 ? 1 : 0
			// His elbow comes down as far as the painter's antenna, which stays in front.
			painter.root.traverse((part) => {
				part.renderOrder = p > 0.55 ? 2 : 0
			})
			chips.forEach((s, i) => {
				const life = clamp((phase - 0.42 - i * 0.03) / 0.26, 0, 1)
				const a = 1.9 + i * 1.25
				s.position.set(nutX + Math.cos(a) * (0.2 + life * 0.22), nutY + Math.sin(a) * (0.2 + life * 0.22), 0.6)
				s.scale.setScalar(Math.max(0.001, engaged * bump(life, 0, 1)))
				s.rotation.z = life
			})

			// The throw. The path is where it appears on screen; depth only shrinks it and puts it behind things.
			const fly = during(RELEASE, ARRIVE, 'power1.out')
			const flying = p >= RELEASE
			// In front of the claw that threw it, however far off it is.
			hero.s.mesh.renderOrder = flying ? 1 : 0
			if (flying) {
				const depth = lerp(0.6, -15, fly ** 1.3)
				const k = (10 - depth) / 10
				const [x, y] = along(fly)
				hero.root.visible = true
				hero.root.position.set(x * k, y * k, depth)
				hero.root.scale.setScalar(k * lerp(1.05, 0.44, fly))
				hero.s.rotation.z = -fly * 5.4 + Math.sin(time * 0.8) * 0.06
				hero.tint.w = 0
				const tail = Math.max(0, fly - 0.62 * (1 - during(ARRIVE - 0.02, 1, 'power1.in') * 0.72))
				trails.forEach(({ mesh, points }, layer) => {
					mesh.position.z = depth - 0.02 + layer * 0.005
					const edge = (n: number) => {
						const t = n / 26
						const at = lerp(tail, fly, t)
						const [ax, ay] = along(at)
						const [bx, by] = along(Math.min(1, at + 0.01))
						const length = Math.hypot(bx - ax, by - ay) || 1
						// Stepped, like cut paper.
						const wide = (Math.ceil(t * 5) / 5) * lerp(0.27, 0.12, fly) * (layer ? 0.42 : 1)
						const [nx, ny] = [(-(by - ay) / length) * wide, ((bx - ax) / length) * wide]
						return [(ax + nx) * k, (ay + ny) * k, (ax - nx) * k, (ay - ny) * k]
					}
					for (let n = 0; n < 26; n++) {
						const a = edge(n)
						const b = edge(n + 1)
						points.setXYZ(n * 4, a[0], a[1], 0)
						points.setXYZ(n * 4 + 1, a[2], a[3], 0)
						points.setXYZ(n * 4 + 2, b[0], b[1], 0)
						points.setXYZ(n * 4 + 3, b[2], b[3], 0)
					}
					points.needsUpdate = true
				})
			}
			for (const { mesh } of trails) mesh.visible = flying && fly > 0.01
			burst.forEach((s, i) => {
				const life = clamp((p - RELEASE) / 0.05, 0, 1)
				const a = (i / burst.length) * TAU + 0.4
				const r = 0.3 + life * 0.55
				s.position.set(path[0][0] + Math.cos(a) * r, path[0][1] + Math.sin(a) * r, 0.6)
				s.scale.setScalar(flying ? Math.max(0.001, 1 - life) : 0.001)
				s.rotation.z = life * 2
			})
			const twinkle = during(ARRIVE - 0.03, ARRIVE + 0.015, 'back.out(3)') * (0.8 + 0.2 * Math.sin(time * 3))
			newStar.position.set(path[3][0] * 2.52, path[3][1] * 2.52, -15.2)
			newStar.scale.setScalar(Math.max(0.001, twinkle * 0.8))
			newStar.rotation.z = Math.sin(time * 0.7) * 0.1

			// Rocks and pipework slip past close to the camera.
			if (rockBig) {
				rockBig.position.set(lerp(2.3, -1.5, p), -2.2 + Math.sin(time * 0.6) * 0.04, 3)
				rockBig.rotation.z = lerp(0.5, -0.35, p) + Math.sin(time * 0.35) * 0.02
			}
			rockSmall.position.set(lerp(5.4, mobile ? -9 : -11, p), lerp(-1.1, -2.6, Math.min(1, p * 2.5)) + Math.sin(time * 0.7 + 1) * 0.04, 3.1)
			rockSmall.rotation.z = p * 2.4 + time * 0.06
			if (chain) {
				// Always from the top edge, however far back the camera is.
				chain.position.y = camera.position.y + (place.top / 10) * (camera.position.z - 2.5) + 0.1
				chain.rotation.z = Math.sin(time * 0.9) * 0.035 + swing * 0.12
			}
			if (pipe) pipe.position.x = lerp(4.6, 3.55, near)
		}

		return {
			idle: pose,
			resize() {
				const f = frame()
				const extra = Math.max(0, f.top - 3.15)
				place.top = f.top
				place.ringedY = 2.05 + extra * 0.45
				place.builtX = 4.42 + Math.max(0, f.right - 5) * 0.72
				place.builtY = 2.78 + extra * 0.75
				ringed.scale.setScalar(1 + Math.min(extra, 6) * 0.09)
				if (skyline) skyline.position.x = 4.6 + Math.max(0, f.right - 5) * 0.7
				path[2][1] = 3.35 + extra * 0.75
				path[3][1] = 2.3 + extra * 0.5
				const far = frame(-23)
				for (const s of stars) s.mesh.position.set(far.left + far.width * s.u, far.bottom + far.height * s.v, -23)
				pose(0, 0)
			}
		}
	}
}

export default scene
