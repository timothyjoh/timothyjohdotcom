// "It started with Flash.": Tim types in a dim workshop. Monitors spring up on his desk, a robot shows up in
// each, and one after another they climb out into the room.
//
// Placement comes from design/homepage-scenes/flash/mock.png. at() turns a pixel of that picture into a world
// position at any depth; the joint and screen numbers are from MANIFEST.md in the same folder.
import { AlwaysStencilFunc, EqualStencilFunc, ReplaceStencilOp } from 'three'
import type { Group, Material, Mesh } from 'three'
import type { SceneDef, Sprite } from './engine'

type Point = [number, number]

interface Monitor {
	sprite: Sprite
	/** Stencil bits: inside the screen, and anywhere above its lower edge. */
	inside: number
	above: number
	/** World position of a spot along the lower edge of the screen, 0 left to 1 right. */
	sill(u: number): { x: number; y: number }
	/** The lit part of the screen, about its middle. */
	picture: Group
	/** The dark sheet over the unlit screen. */
	off: Mesh
}

interface Bot {
	/** Turned by idle to ride along with something that moves. */
	carry: Group
	/** Feet. The timeline moves and grows it. */
	root: Group
	/** Squash and stretch, from the feet. */
	squash: Group
	/** Somersaults, about the middle. */
	spin: Group
	sprite: Sprite
	/** clip: 0 none, 1 inside the screen, 2 above its lower edge. life: how much it bounces. */
	state: { clip: number; life: number; ride: number }
	from: Monitor
	h: number
	home: { x: number; y: number }
	beat: number
}

const DIM = '#16040a'
/** For lamps and Tim: plain dark turns their yellows olive. */
const WARM_DIM = '#3d0a06'
const art = (name: string) => `/home/scenes/flash/${name}.webp`

const at = (px: number, py: number, z: number) => {
	const k = (10 - z) / 1586
	return { x: (px - 800) * k, y: (500 - py) * k, z }
}

const scene: SceneDef = {
	textures: {
		wall: art('bg-wall'),
		shelves: art('shelves'),
		lampBig: art('lamp-big'),
		lampPair: art('lamp-pair'),
		cables: art('cables'),
		body: art('tim-body'),
		head: art('tim-head'),
		nearUpper: art('arm-near-upper'),
		nearFore: art('arm-near-fore'),
		nearHand: art('arm-near-hand'),
		farFore: art('arm-far-fore'),
		farHand: art('arm-far-hand'),
		desk: art('desk'),
		wide: art('mon-wide'),
		tube: art('mon-tube'),
		small: art('mon-arm'),
		wave: art('robot-wave'),
		lens: art('robot-lens'),
		leap: art('robot-leap'),
		climb: art('robot-climb'),
		gear: art('robot-gear'),
		run: art('robot-run'),
		plant: art('near-plant'),
		toolbox: art('near-toolbox'),
		books: art('near-books'),
		star: art('spark-star'),
		jag: art('spark-jag'),
		cog: art('gear-small'),
		curl: art('paper-curl'),
		fold: art('paper-fold'),
		dart: art('paper-plane'),
		screw: art('screw')
	},
	skipOnMobile: ['cables', 'books', 'screw', 'toolbox'],
	get focus() {
		return matchMedia('(max-width: 900px)').matches ? { x: -2.35, w: 5.5 } : { x: -1.78, w: 6.3 }
	},
	build({ scene, camera, sprite, paint, cover, frame, timeline, mobile, gsap, THREE }) {
		const { MathUtils } = THREE
		const { lerp } = MathUtils

		// The story runs from 0 to 1 on its own clock, then is fitted into the part of the scroll where the stage is in view.
		const story = gsap.timeline({ defaults: { ease: 'power1.inOut' } })
		const [begin, length] = mobile ? [0.08, 0.56] : [0.11, 0.72]

		// Light: everything starts washed toward DIM and clears as the lights come on.
		const light = { room: 0, big: 0, pair: 0 }
		const dimmed: { sprite: Sprite; amount: number; by: keyof typeof light }[] = []
		const dim = (s: Sprite, amount: number, by: keyof typeof light = 'room', color = DIM) => {
			s.setTint(color, amount)
			dimmed.push({ sprite: s, amount, by })
			return s
		}

		const shape = (points: Point[], color: string, opacity: number, z: number, parent: Group) => {
			const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
			const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline), paint(color, opacity))
			mesh.position.z = z
			mesh.frustumCulled = false
			parent.add(mesh)
			return mesh
		}
		const group = (x: number, y: number, z: number, parent?: Group) => {
			const g = new THREE.Group()
			g.position.set(x, y, z)
			;(parent ?? scene).add(g)
			return g
		}

		// ---- Room ----
		// Pinned at the skirting board, so the floor line stays put whatever the shape of the window.
		dim(cover(sprite('wall', { x: -5.13, y: -5.85, z: -14, h: 17.1, anchor: [0.3, 0.155] }), 1.22), 0.5)
		dim(sprite('shelves', { ...at(672, 285, -7), h: 4.7 }), 0.62)
		if (!mobile) {
			// The quiet end of the room, behind the words: more shelves, facing the other way, that never light up.
			const far = sprite('shelves', { ...at(1290, 330, -7.5), h: 4.4 })
			far.scale.x = -1
			far.setTint(DIM, 0.45)
		}

		// Hanging things swing from a point above the frame, on a cord drawn on past the end of the picture.
		const hang = (
			name: string,
			px: number,
			py: number,
			z: number,
			h: number,
			cords: [number, number, string][],
			by: keyof typeof light
		) => {
			const { x, y } = at(px, py, z)
			const pivot = group(x, y + 2.5, z)
			const s = dim(sprite(name, { y: -2.5, h, anchor: [0.5, 1], parent: pivot }), 0.6, by, WARM_DIM)
			for (const [from, to, color] of cords) {
				const [l, r] = [(from - 0.5) * s.size.x, (to - 0.5) * s.size.x]
				shape([[l, -2.52], [r, -2.52], [r, 14], [l, 14]], color, 1, -0.001, pivot)
			}
			return { pivot, sprite: s, x, y: y + 2.5 }
		}
		const lampBig = hang('lampBig', 172, -120, 1, 1.55, [[0.467, 0.495, '#d21f0c'], [0.493, 0.519, '#720407']], 'big')
		const lampPair = hang('lampPair', mobile ? 776 : 806, -110, -3, 2.5, [[0.312, 0.372, '#710107'], [0.45, 0.513, '#d6210e']], 'pair')
		const cables = mobile
			? undefined
			: hang('cables', 520, -130, -2, 1.7, [[0.405, 0.447, '#710009'], [0.472, 0.511, '#7d0008'], [0.522, 0.564, '#ce2608']], 'pair')

		// Light as flat cut paper: a cone under the big lamp and a jagged glow behind the monitors.
		// The cone is drawn behind Tim; idle keeps it lined up with the lamp, which hangs in front of him.
		const beam = group(0, 0, -1.05)
		const cone = ([[0.3, 1.15, 0.95, '#ffb347'], [0.18, 0.7, 0.5, '#ffd27a']] as const).map(([top, right, left, color], i) => {
			const y = -2.5 - 0.88 * lampBig.sprite.size.y
			return shape([[-top * 1.5, y], [top * 1.5, y], [right * 1.5, y - 7], [-left * 1.5, y - 7]], color, 0.1, i * 0.001, beam)
		})
		const burst = (points: number, inner: number, wobble: number): Point[] =>
			Array.from({ length: points * 2 }, (_, i) => {
				const a = (i / points) * Math.PI + 0.2
				const r = (i % 2 ? inner : 1) * (1 - wobble * Math.abs(Math.sin(i * 7.3)))
				return [Math.cos(a) * r, Math.sin(a) * r * 0.78]
			})
		const heart = at(640, 500, -2.4)
		const glows = [3.9, 2.7].map((size, i) => {
			const g = group(heart.x, heart.y, heart.z + i * 0.01)
			shape(burst(9 - i, 0.72, 0.22), i ? '#ff8a2a' : '#e8501c', i ? 0.2 : 0.17, 0, g)
			g.scale.setScalar(0.001)
			return { g, size }
		})

		// ---- Monitors ----
		let bits = 0
		const stencil = (material: Material, bit: number, writes: boolean) => {
			material.stencilWrite = bit > 0
			material.stencilRef = bit
			material.stencilFuncMask = bit
			material.stencilWriteMask = writes ? bit : 0
			material.stencilFunc = writes ? AlwaysStencilFunc : EqualStencilFunc
			if (writes) {
				material.stencilZPass = ReplaceStencilOp
				material.colorWrite = false
			}
		}
		/** corners: top left, top right, bottom right, bottom left. outline: the whole edge when it is not straight. */
		const monitor = (name: string, x: number, y: number, z: number, h: number, corners: Point[], outline = corners): Monitor => {
			const s = dim(sprite(name, { x, y, z, h, anchor: [0.5, 0] }), 0.4)
			const { x: w } = s.size
			const local = ([u, v]: Point): Point => [(u - 0.5) * w, v * h]
			const edge = outline.map(local)
			const [tl, tr, br, bl] = corners.map(local)
			const mid: Point = [(tl[0] + br[0]) / 2, (tl[1] + br[1]) / 2]
			// Off: a dark sheet a hair bigger than the screen. On: the screen colour opening from a line, like an old tube.
			const off = shape(edge.map(([a, b]) => [mid[0] + (a - mid[0]) * 1.012, mid[1] + (b - mid[1]) * 1.018]), '#3a0c0c', 1, 0.002, s)
			const picture = group(mid[0], mid[1], 0.004, s)
			shape(edge.map(([a, b]) => [a - mid[0], b - mid[1]]), '#fee68a', 1, 0, picture)
			picture.scale.set(0.001, 0.02, 1)
			const inside = 1 << bits++
			const above = 1 << bits++
			stencil(shape(edge, '#000', 1, 0.006, s).material, inside, true)
			stencil(shape([bl, br, [tr[0] + 4, tr[1] + 7], [tl[0] - 4, tl[1] + 7]], '#000', 1, 0.007, s).material, above, true)
			return {
				sprite: s,
				inside,
				above,
				picture,
				off,
				sill: (u) => ({ x: x + bl[0] + (br[0] - bl[0]) * u, y: y + bl[1] + (br[1] - bl[1]) * u })
			}
		}
		const switchOn = (m: Monitor, t: number) => {
			story
				.to(m.picture.scale, { x: 1, duration: 0.025, ease: 'power2.out' }, t)
				.to(m.picture.scale, { y: 1, duration: 0.05, ease: 'power3.out' }, t + 0.025)
		}

		const wide = monitor('wide', -1.4, -1.17, -1.6, 1.98, [[0.083, 0.773], [0.867, 0.917], [0.828, 0.5], [0.054, 0.411]])
		const small = monitor('small', -0.2, -1.16, -1.4, 1.62, [[0.138, 0.849], [0.579, 0.908], [0.528, 0.521], [0.09, 0.482]])
		const tube = monitor(
			'tube', -1.09, -1.3, -1.2, 1.21,
			[[0.141, 0.767], [0.62, 0.859], [0.573, 0.339], [0.084, 0.304]],
			[[0.141, 0.767], [0.344, 0.821], [0.62, 0.859], [0.573, 0.339], [0.084, 0.304], [0.084, 0.369], [0.096, 0.496], [0.112, 0.612]]
		)

		// ---- Tim ----
		const tim = group(-4.6, -3.27, -1)
		const part = (name: string, x: number, y: number, z: number, h: number, anchor: Point, rot = 0) =>
			dim(sprite(name, { x: x + 4.6, y: y + 3.27, z, h, anchor, rot, parent: tim }), 0.5, 'room', WARM_DIM)
		/** Hangs a part on a joint of another part. */
		const joint = (name: string, on: Sprite, u: number, v: number, z: number, h: number, anchor: Point, rot = 0) => {
			const [ax, ay] = on.anchor
			return dim(sprite(name, { x: (u - ax) * on.size.x, y: (v - ay) * on.size.y, z, h, anchor, rot, parent: on }), 0.5, 'room', WARM_DIM)
		}
		const farFore = part('farFore', -4.29, -0.78, -0.01, 0.63, [0.15, 0.489], -0.052)
		const farHand = joint('farHand', farFore, 0.931, 0.801, 0.002, 0.72, [0.101, 0.468], 0.12)
		part('body', -6.28, 1.21, 0, 4.48, [0, 1])
		const head = part('head', -4.03, 0.12, 0.005, 1.82, [0.297, 0.302])
		const desk = dim(sprite('desk', { x: -3.44, y: -1.18, z: -0.9, h: 2.3, anchor: [0, 0.82] }), 0.42)
		const nearUpper = part('nearUpper', -4.88, -0.3, 0.11, 1.22, [0.389, 0.716])
		const nearFore = joint('nearFore', nearUpper, 0.749, 0.244, 0.002, 0.76, [0.192, 0.396])
		const nearHand = joint('nearHand', nearFore, 0.923, 0.849, 0.002, 0.52, [0.098, 0.681])

		// ---- Close to the viewer ----
		const plant = dim(sprite('plant', { x: -3.7, y: -2.95, z: 2.5, h: 2.05, anchor: [0.5, 0], warp: 'sway' }), 0.3)
		if (!mobile) {
			dim(sprite('toolbox', { x: -1.75, y: -2.95, z: 2.5, h: 1.2, anchor: [0.5, 0] }), 0.3)
			dim(sprite('books', { x: 3.6, y: -2.95, z: 2.5, h: 1.75, anchor: [0.5, 0] }), 0.3)
		}

		// ---- Robots ----
		const bots: Bot[] = []
		const bot = (name: string, from: Monitor, u: number, inScreen: number, h: number, feet: number): Bot => {
			const z = from.sprite.position.z + 0.05
			const home = from.sill(u)
			const carry = group(0, 0, 0)
			const root = group(home.x, home.y - inScreen * 1.15, z, carry)
			const squash = group(0, 0, 0, root)
			const spin = group(0, h * 0.5, 0, squash)
			const s = sprite(name, { h, anchor: [feet, 0.5], warp: 'sway', parent: spin })
			root.scale.setScalar(inScreen / h)
			const made: Bot = {
				carry, root, squash, spin, sprite: s, from, h, home,
				state: { clip: 1, life: 0.6, ride: 0 },
				beat: bots.length * 1.7
			}
			bots.push(made)
			return made
		}
		/** Pops up inside its screen. */
		const appear = (b: Bot, t: number) => {
			story.to(b.root.position, { y: b.home.y + 0.02, duration: 0.07, ease: 'back.out(2.2)' }, t)
		}
		/** Crouches, then swells up out of the top of the screen with its feet still on the lower edge. */
		const popOut = (b: Bot, t: number, grow: number) => {
			const s = b.root.scale.x
			story
				.to(b.squash.scale, { x: 1.16, y: 0.8, duration: 0.025, ease: 'power2.out' }, t)
				.set(b.state, { clip: 2 }, t + 0.025)
				.to(b.squash.scale, { x: 1, y: 1, duration: 0.08, ease: 'elastic.out(1, 0.5)' }, t + 0.025)
				.to(b.root.scale, { x: s * grow, y: s * grow, duration: 0.05, ease: 'back.out(2.4)' }, t + 0.025)
				.to(b.from.sprite.scale, { x: 1.05, y: 0.94, duration: 0.02 }, t + 0.01)
				.to(b.from.sprite.scale, { x: 1, y: 1, duration: 0.07, ease: 'elastic.out(1.2, 0.4)' }, t + 0.03)
		}
		/** One leap along an arc, stretched on the way up and squashed on landing. */
		const hop = (
			b: Bot,
			t: number,
			d: number,
			from: { y: number },
			to: { x: number; y: number; z: number },
			peak: number,
			{ turns = 0, land = true } = {}
		) => {
			const [rise, drop] = [Math.sqrt(peak - from.y), Math.sqrt(Math.max(peak - to.y, 0.0001))]
			const up = (d * rise) / (rise + drop)
			story
				.set(b.state, { clip: 0 }, t)
				.to(b.root.position, { x: to.x, z: to.z, duration: d, ease: 'sine.out' }, t)
				.to(b.root.position, { y: peak, duration: up, ease: 'power2.out' }, t)
				.to(b.root.position, { y: to.y, duration: d - up, ease: land ? 'power2.in' : 'sine.inOut' }, t + up)
				.to(b.root.scale, { x: 1, y: 1, duration: d, ease: 'power1.inOut' }, t)
				.to(b.squash.scale, { x: 0.86, y: 1.2, duration: d * 0.2, ease: 'power2.out' }, t)
				.to(b.squash.scale, { x: 1, y: 1, duration: d * 0.4 }, t + d * 0.3)
			if (turns) story.to(b.spin.rotation, { z: turns * Math.PI * 2, duration: d * 0.8, ease: 'power1.inOut' }, t + d * 0.1)
			if (land) {
				story
					.to(b.squash.scale, { x: 1.25, y: 0.68, duration: 0.018, ease: 'power2.out' }, t + d)
					.to(b.squash.scale, { x: 1, y: 1, duration: 0.09, ease: 'elastic.out(1.1, 0.45)' }, t + d + 0.018)
			}
			story.to(b.state, { life: 1, duration: 0.05 }, t + d)
		}

		/** A cut-paper flash and a few sparks where a robot breaks out. */
		const spray = (x: number, y: number, z: number, t: number, size = 1) => {
			const flash = group(x, y, z - 0.03)
			shape(burst(8, 0.5, 0.25), '#ffd84a', 1, 0, flash)
			shape(burst(7, 0.5, 0.2).map(([a, b]) => [a * 0.6, b * 0.6]), '#fff3dc', 1, 0.001, flash)
			flash.scale.setScalar(0.001)
			flash.rotation.z = x
			story
				.to(flash.scale, { x: size, y: size, duration: 0.03, ease: 'back.out(2)' }, t)
				.to(flash.scale, { x: 0.001, y: 0.001, duration: 0.04, ease: 'power2.in' }, t + 0.03)
				.to(flash.rotation, { z: x + 0.7, duration: 0.07, ease: 'none' }, t)
			const count = mobile ? 3 : 5
			for (let i = 0; i < count; i++) {
				const a = 0.5 + ((i + 0.5) / count) * 2.2 + Math.sin(x * 9 + i) * 0.25
				const far = size * (1.1 + 0.5 * Math.abs(Math.sin(i * 5 + y)))
				const s = sprite(i % 2 ? 'jag' : 'star', { x, y, z: z + 0.3, h: 0.2 + 0.07 * (i % 3) })
				s.scale.setScalar(0.001)
				story
					.to(s.scale, { x: 1, y: 1, duration: 0.03, ease: 'back.out(2)' }, t + 0.01)
					.to(s.position, { x: x + Math.cos(a) * far * 1.25, y: y + Math.sin(a) * far, duration: 0.12, ease: 'power3.out' }, t + 0.01)
					.to(s.rotation, { z: (i - 2) * 0.9, duration: 0.13, ease: 'none' }, t + 0.01)
					.to(s.scale, { x: 0.001, y: 0.001, duration: 0.05, ease: 'power2.in' }, t + 0.09)
			}
		}

		/** Paper and bits thrown out of a screen, left floating in the room. */
		const drifters: { mesh: Mesh; seed: number; size: number }[] = []
		const toss = (name: string, from: Monitor, t: number, px: number, py: number, z: number, h: number, turn: number) => {
			const start = from.sill(0.5)
			const end = at(px, py, z)
			const s = sprite(name, { x: start.x, y: start.y + 0.4, z: from.sprite.position.z + 0.2, h, warp: 'sway' })
			s.scale.setScalar(0.001)
			story
				.to(s.scale, { x: 1, y: 1, duration: 0.05, ease: 'back.out(2)' }, t)
				.to(s.position, { x: end.x, z, duration: 0.24, ease: 'power2.out' }, t)
				.to(s.position, { y: end.y, duration: 0.24, ease: 'back.out(1.6)' }, t)
				.to(s.rotation, { z: turn, duration: 0.26, ease: 'power2.out' }, t)
			drifters.push({ mesh: s.mesh, seed: drifters.length * 2.1 + 0.5, size: 0.05 + h * 0.25 })
			return s
		}

		// ---- The story ----
		// Monitors arrive: the wide one springs up, the tube drops in, the small one swings up on its arm.
		wide.sprite.scale.set(0.001, 0.001, 1)
		story
			.to(wide.sprite.scale, { x: 1, duration: 0.09, ease: 'back.out(1.7)' }, 0)
			.to(wide.sprite.scale, { y: 1, duration: 0.11, ease: 'back.out(2.6)' }, 0.01)
		switchOn(wide, 0.09)

		const tubeY = tube.sprite.position.y
		tube.sprite.position.y = tubeY + 7
		tube.sprite.rotation.z = 0.35
		story
			.to(tube.sprite.position, { y: tubeY, duration: 0.09, ease: 'power2.in' }, 0.08)
			.to(tube.sprite.rotation, { z: 0, duration: 0.09, ease: 'power1.in' }, 0.08)
			.to(tube.sprite.scale, { x: 1.16, y: 0.74, duration: 0.018, ease: 'power2.out' }, 0.17)
			.to(tube.sprite.scale, { x: 1, y: 1, duration: 0.09, ease: 'elastic.out(1.1, 0.4)' }, 0.188)
			.to(desk.rotation, { z: -0.02, duration: 0.015, ease: 'power2.out' }, 0.17)
			.to(desk.rotation, { z: 0, duration: 0.08, ease: 'elastic.out(1, 0.35)' }, 0.185)
		switchOn(tube, 0.2)

		small.sprite.scale.set(0.001, 0.001, 1)
		small.sprite.rotation.z = -1.5
		story
			.to(small.sprite.scale, { x: 1, y: 1, duration: 0.08, ease: 'power2.out' }, 0.2)
			.to(small.sprite.rotation, { z: 0, duration: 0.15, ease: 'back.out(2.4)' }, 0.2)
		switchOn(small, 0.31)

		// Glow and lamps follow.
		glows.forEach(({ g, size }, i) => {
			story
				.to(g.scale, { x: size * 0.55, y: size * 0.55, duration: 0.08, ease: 'back.out(1.8)' }, 0.11 + i * 0.015)
				.to(g.scale, { x: size * 0.8, y: size * 0.8, duration: 0.06, ease: 'back.out(1.8)' }, 0.22 + i * 0.015)
				.to(g.scale, { x: size, y: size, duration: 0.08, ease: 'back.out(1.8)' }, 0.33 + i * 0.015)
		})
		const flick = (key: 'big' | 'pair', t: number) => {
			story
				.to(light, { [key]: 0.8, duration: 0.012, ease: 'none' }, t)
				.to(light, { [key]: 0.25, duration: 0.012, ease: 'none' }, t + 0.014)
				.to(light, { [key]: 1, duration: 0.03, ease: 'power2.out' }, t + 0.034)
		}
		flick('big', 0.34)
		flick('pair', 0.58)
		story
			.to(light, { room: 0.35, duration: 0.25 }, 0.1)
			.to(light, { room: 0.7, duration: 0.08 }, 0.37)
			.to(light, { room: 1, duration: 0.15 }, 0.6)

		// Waves from the tube, then hops up on top of it.
		const wave = bot('wave', tube, 0.42, 0.6, 1.02, 0.54)
		appear(wave, 0.25)
		popOut(wave, 0.35, 1.3)
		spray(wave.home.x, wave.home.y + 0.6, -1.15, 0.37, 0.8)
		hop(wave, 0.41, 0.12, wave.home, { x: -1.22, y: at(0, 531, -1.1).y, z: -1.1 }, 1)

		// Tumbles back onto Tim's head for a closer look.
		const lens = bot('lens', wide, 0.2, 0.72, 1.0, 0.31)
		const perch = at(238, 309, -0.94)
		appear(lens, 0.17)
		popOut(lens, 0.53, 1.35)
		spray(lens.home.x, lens.home.y + 0.8, -1.55, 0.55)
		hop(lens, 0.59, 0.15, lens.home, perch, 2.0, { turns: 1 })

		// The big one: straight at the viewer.
		const leap = bot('leap', wide, 0.62, 0.68, 1.8, 0.5)
		const star = at(mobile ? 545 : 572, 345, 0.9)
		appear(leap, 0.24)
		popOut(leap, 0.42, 1.5)
		spray(leap.home.x, leap.home.y + 0.8, -1.55, 0.44, 1.3)
		hop(leap, 0.48, 0.2, leap.home, star, star.y + 0.4, { land: false })
		story.to(leap.spin.rotation, { z: 0.5, duration: 0.07 }, 0.48).to(leap.spin.rotation, { z: 0.1, duration: 0.14 }, 0.56)

		story.to(leap.state, { ride: 1, duration: 0.2 }, 0.48)

		// Leaps for the hanging lamps and swings there.
		const climb = bot('climb', small, 0.45, 0.6, 1.15, 0.25)
		const grip = at(mobile ? 746 : 775, 312, -2.9)
		appear(climb, 0.37)
		popOut(climb, 0.62, 1.4)
		spray(climb.home.x, climb.home.y + 0.6, -1.35, 0.64, 0.8)
		hop(climb, 0.68, 0.14, climb.home, grip, grip.y + 0.08, { land: false })
		story.to(climb.state, { ride: 1, duration: 0.03 }, 0.8)

		// Carries its load down to the floor in front, keeping low so it stays clear of the big one. On a phone the
		// copy soon covers the floor, so it lands on the end of the desk.
		const gear = bot('gear', wide, 0.32, 0.7, mobile ? 1.15 : 1.75, 0.49)
		const deskEnd = at(mobile ? 706 : 812, 648, -0.85)
		const floor = at(730, 965, 0.9)
		appear(gear, 0.62)
		popOut(gear, 0.7, 1.3)
		spray(gear.home.x, gear.home.y + 0.7, -1.55, 0.72)
		hop(gear, 0.76, 0.15, gear.home, mobile ? deskEnd : floor, gear.home.y + 0.15)

		// Lands on the far end of the desk with its load of books.
		if (!mobile) {
			const run = bot('run', tube, 0.45, 0.6, 0.95, 0.44)
			appear(run, 0.55)
			popOut(run, 0.66, 1.3)
			hop(run, 0.72, 0.13, run.home, deskEnd, 0.9)
		}

		// Once they are out, small ones keep crossing the empty screens.
		const walkers = [
			{ b: bot('run', wide, 0, 0.62, 0.62, 0.5), speed: 0.16, shift: 0, from: wide },
			{ b: bot('lens', tube, 0, 0.5, 0.5, 0.5), speed: 0.19, shift: 0.3, from: tube }
		]
		const crossing = { on: 0 }
		story.to(crossing, { on: 1, duration: 0.05 }, 0.86)

		toss('fold', tube, 0.37, 434, 366, 0.3, 0.3, 1.2)
		toss('star', wide, 0.55, 545, 215, 0, 0.26, 0.6)
		toss('curl', wide, 0.55, 440, 790, 0.6, 0.34, -0.9)
		const dart = toss('dart', wide, 0.45, 712, 345, 0.6, 0.32, 0.4)
		toss('cog', small, 0.64, 868, 745, 0.4, 0.22, 4)
		toss('jag', small, 0.65, 480, 130, 0, 0.26, 0.5)
		toss('star', tube, 0.7, 820, 330, 0, 0.19, -0.7)
		if (!mobile) toss('screw', small, 0.69, 62, 255, 0.6, 0.22, 2.6)

		story.set({}, {}, 1)
		story.timeScale(1 / length)
		timeline.add(story, begin)

		// As the words leave, the gear robot marches off across the empty floor and the paper plane follows overhead.
		const march = { x: 0 }
		if (!mobile) {
			timeline
				.to(march, { x: 3.1, duration: 0.23, ease: 'sine.inOut' }, 0.77)
				.to(dart.position, { x: at(1400, 0, 0.6).x, duration: 0.24, ease: 'sine.inOut' }, 0.76)
				.to(dart.position, { y: at(0, 520, 0.6).y, duration: 0.11, ease: 'sine.inOut' }, 0.76)
				.to(dart.position, { y: at(0, 300, 0.6).y, duration: 0.13, ease: 'sine.inOut' }, 0.87)
				.to(dart.rotation, { z: -0.75, duration: 0.05 }, 0.76)
				.to(dart.rotation, { z: 0.25, duration: 0.09 }, 0.84)
		}

		// Slow arc around the desk: sideways and in, always aimed at the desk, so depth reads in every layer.
		const reach = mobile ? 0.6 : 1
		camera.position.x = -0.95 * reach
		camera.position.z = 10.9
		timeline.to(camera.position, { x: 0.75 * reach, z: 9.9, duration: 1, ease: 'sine.inOut' }, 0)

		let last = 0
		let push = 0
		let rush = 0
		let keys = 0
		let lift = 0
		return {
			// Taller frames have room above, so the lamp hangs higher and the big robot leaps further.
			// The leap adds to `lift` only once it is under way.
			resize() {
				const top = star.y + leap.h * 1.02
				lift = MathUtils.clamp(frame(star.z).top - 0.3 - top, -0.1, 0.55)
				lampBig.pivot.position.y = lampBig.y + MathUtils.clamp(frame(1).top - 3.05, 0, 0.6)
			},
			idle(time, dt) {
				camera.rotation.y = Math.atan2(camera.position.x, camera.position.z + 1)

				// How fast the page is moving, signed and smoothed: hurries the typing and rocks whatever hangs or floats.
				const now = timeline.progress()
				const speed = dt ? MathUtils.clamp((now - last) / dt, -1, 1) : 0
				last = now
				push = MathUtils.damp(push, speed, 5, dt)
				rush = MathUtils.damp(rush, Math.min(Math.abs(speed) * 5, 1), 4, dt)

				for (const { sprite: s, amount, by } of dimmed) s.mesh.material.uniforms.uTint.value.w = amount * (1 - light[by])
				for (const m of [wide, tube, small]) m.off.visible = m.picture.scale.y < 0.999
				const flicker = 1 + Math.sin(time * 9) * Math.sin(time * 2.3) * 0.08
				for (const mesh of cone) mesh.material.opacity = 0.1 * light.big * flicker

				// Typing: quick taps in bursts, the far hand half a beat behind.
				keys += dt * (9 + rush * 11)
				const effort = 0.45 + 0.35 * Math.max(0, Math.sin(time * 0.9)) + rush * 0.3
				const tap = Math.sin(keys) * effort
				const tapFar = Math.sin(keys + 2.6) * effort
				nearFore.rotation.z = tap * 0.055
				nearHand.rotation.z = -tap * 0.13 + Math.sin(keys * 2.1) * 0.03
				farFore.rotation.z = -0.052 + tapFar * 0.045
				farHand.rotation.z = 0.12 - tapFar * 0.1
				const nod = Math.sin(time * 1.3) * 0.018 + Math.sin(keys * 0.5) * 0.012 * effort + light.room * 0.02
				head.rotation.z = nod
				const breath = Math.sin(time * 1.5) * 0.004
				tim.scale.set(1 - breath * 0.5, 1 + breath, 1)

				const swing = Math.sin(time * 1.15) * 0.022 - push * 0.35
				const swingPair = Math.sin(time * 0.95 + 1) * 0.026 - push * 0.3 + Math.sin(time * 1.9) * 0.018 * climb.state.ride
				lampBig.pivot.rotation.z = swing
				lampPair.pivot.rotation.z = swingPair
				const deeper = (camera.position.z + 1.05) / (camera.position.z - 1)
				beam.position.x = camera.position.x + (lampBig.x - camera.position.x) * deeper
				beam.position.y = lampBig.pivot.position.y * deeper
				beam.scale.setScalar(deeper)
				beam.rotation.z = swing
				if (cables) cables.pivot.rotation.z = Math.sin(time * 1.4 + 2) * 0.03 - push * 0.4
				plant.setWarp(Math.sin(time * 1.1) * 0.03 - push * 0.2)
				glows.forEach(({ g }, i) => (g.rotation.z = Math.sin(time * (0.5 + i * 0.3)) * 0.05))

				for (const b of bots) {
					const { clip, life, ride } = b.state
					const step = Math.abs(Math.sin(time * 2.6 + b.beat))
					b.sprite.position.y = step * 0.05 * life * b.h * (1 - ride)
					b.sprite.setWarp((0.5 - step) * 0.05 * life, 'squash')
					b.sprite.setWarp(Math.sin(time * 1.7 + b.beat) * 0.07 * life)
					stencil(b.sprite.mesh.material, clip ? (clip === 1 ? b.from.inside : b.from.above) : 0, false)
				}
				// Marching: one bob and one rock of the hips per pair of steps, tied to the ground covered.
				if (march.x > 0) {
					gear.carry.position.x = march.x
					const pace = Math.sin(march.x * 5.5)
					const moving = MathUtils.smoothstep(march.x, 0, 0.3) * (1 - MathUtils.smoothstep(march.x, 2.8, 3.1))
					gear.sprite.position.y = lerp(gear.sprite.position.y, Math.abs(pace) * 0.14, moving)
					gear.squash.rotation.z = -pace * 0.07 * moving
				} else gear.carry.position.x = 0
				// The big one hangs in the air instead of bouncing.
				leap.sprite.position.y = Math.sin(time * 1.6) * 0.09 * leap.state.life
				leap.sprite.rotation.z = Math.sin(time * 1.1) * 0.05 * leap.state.life
				leap.sprite.setWarp(0, 'squash')
				leap.carry.position.y = lift * leap.state.ride

				// Two robots ride along: one on Tim's nodding head, one on the swinging lamps.
				const turn = (b: Bot, x: number, y: number, angle: number) => {
					const [c, s] = [Math.cos(angle), Math.sin(angle)]
					b.carry.rotation.z = angle
					b.carry.position.set(x - (x * c - y * s), y - (x * s + y * c), 0)
				}
				const onHead = MathUtils.clamp((lens.state.life - 0.6) / 0.4, 0, 1)
				turn(lens, head.position.x - 4.6, head.position.y - 3.27, nod * onHead)
				turn(climb, lampPair.x, lampPair.y, swingPair * climb.state.ride)

				for (const { b, speed: pace, shift, from } of walkers) {
					b.root.visible = crossing.on > 0.01
					const u = ((time * pace + shift) % 1.5) - 0.25
					const spot = from.sill(u)
					b.root.position.x = spot.x
					b.root.position.y = spot.y + 0.02 - (1 - crossing.on) * 0.7
				}
				for (const { mesh, seed, size } of drifters) {
					mesh.position.x = Math.sin(time * 0.6 + seed) * size - push * 0.4
					mesh.position.y = Math.sin(time * 0.9 + seed * 2) * size
					mesh.rotation.z = Math.sin(time * 0.7 + seed) * 0.35 + push
				}
			}
		}
	}
}

export default scene
