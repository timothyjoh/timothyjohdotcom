// Scroll-driven illustrated scenes: flat cut-paper sprites on planes at different depths, drawn with
// three.js and scrubbed by one GSAP timeline per section. Loaded on demand by ./index.ts.
//
// Colour: everything runs in plain sRGB with no conversion anywhere, so art matches its files exactly
// and blends the way the browser would blend it.
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
	BufferGeometry,
	CircleGeometry,
	Color,
	ColorManagement,
	CustomBlending,
	DoubleSide,
	Float32BufferAttribute,
	Group,
	LinearSRGBColorSpace,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	OneFactor,
	OneMinusSrcAlphaFactor,
	PerspectiveCamera,
	PlaneGeometry,
	RepeatWrapping,
	RingGeometry,
	Scene,
	ShaderMaterial,
	Shape,
	ShapeGeometry,
	Texture,
	Vector2,
	Vector3,
	Vector4,
	WebGLRenderer
} from 'three'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true })
ColorManagement.enabled = false

// The handful of three.js classes scenes tend to need. Anything else can be imported from 'three'.
const THREE = {
	BufferGeometry,
	CircleGeometry,
	Color,
	Float32BufferAttribute,
	Group,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	RingGeometry,
	ShaderMaterial,
	Shape,
	ShapeGeometry,
	Vector2,
	Vector3,
	Vector4
}

const FOV = 35
const CAMERA_Z = 10
/** Height of the frame at z = 0, in world units. */
const FRAME = 2 * CAMERA_Z * Math.tan(MathUtils.degToRad(FOV / 2))
const MIN_ZOOM = 0.5
const MAX_PIXELS = 4.2e6

export type WarpMode = 'sway' | 'breathe' | 'squash'

export interface SpriteOptions {
	x?: number
	y?: number
	z?: number
	/** Height in world units. Width follows from the texture. */
	h: number
	/** Pivot, 0..1 from the bottom-left of the image. Default is the centre. */
	anchor?: [number, number]
	/** Starting rotation in radians. */
	rot?: number
	opacity?: number
	/** Allows bending; `true` means 'sway'. The string sets the default mode for setWarp. */
	warp?: boolean | WarpMode
	/** Tile the texture instead of clamping it, for use with setUV. */
	repeat?: boolean
	/** Add to this object instead of the scene. x, y and z are then local to it. */
	parent?: Group
}

/** The visible frame, in world units, with the camera at rest. */
export interface Frame {
	left: number
	right: number
	top: number
	bottom: number
	width: number
	height: number
}

export interface SceneCtx {
	scene: Scene
	camera: PerspectiveCamera
	tex(name: string): Texture
	sprite(name: string, opts: SpriteOptions): Sprite
	/** Flat colour material for shapes built from geometry. */
	paint(color: string, opacity?: number): MeshBasicMaterial
	/** Keeps a backdrop scaled up so that it always fills the frame at its depth, `pad` times over. */
	cover(sprite: Sprite, pad?: number): Sprite
	/** The visible frame at a depth. Changes on resize, so read it inside SceneRig.resize. */
	frame(z?: number): Frame
	timeline: gsap.core.Timeline
	mobile: boolean
	gsap: typeof gsap
	THREE: typeof THREE
}

export interface SceneRig {
	/** Every frame while on screen. `time` is seconds spent on screen. */
	idle?(time: number, dt: number): void
	/** Once after build, then whenever the stage changes size. */
	resize?(aspect: number): void
}

export interface SceneDef {
	textures: Record<string, string>
	/** Names not loaded at 900px and under; build must not use them when ctx.mobile. */
	skipOnMobile?: string[]
	/** The box at z = 0 holding the main art: centre x and width. The engine keeps it centred beside
	 *  the copy on desktop and in the middle of the stage on mobile. */
	focus?: { x: number; w: number }
	/** For the last section on the page, whose copy arrives over a stage that stays full height at every width.
	 *  The story runs until the bottom of the section reaches the bottom of the window. */
	closing?: boolean
	build(ctx: SceneCtx): SceneRig
}

const vertexShader = /* glsl */ `
	uniform vec2 uSize;
	uniform vec3 uWarp;
	varying vec2 vUv;
	void main() {
		vUv = uv;
		vec2 p = position.xy;
		p.x *= 1.0 + uWarp.y * sin(3.14159265 * uv.y);
		p *= vec2(1.0 + uWarp.z, 1.0 - uWarp.z);
		vec2 q = p * uSize;
		q.x += uWarp.x * uSize.y * p.y * abs(p.y);
		q.y -= 0.5 * uWarp.x * uWarp.x * uSize.y * p.y * p.y * p.y;
		gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 0.0, 1.0);
	}
`

// Texture colours arrive already multiplied by alpha, which is what keeps soft edges free of fringes.
const fragmentShader = /* glsl */ `
	uniform sampler2D uMap;
	uniform vec4 uUv;
	uniform vec4 uTint;
	uniform float uOpacity;
	varying vec2 vUv;
	void main() {
		vec4 c = texture2D(uMap, vUv * uUv.zw + uUv.xy);
		c.rgb = mix(c.rgb, uTint.rgb * c.a, uTint.a);
		gl_FragColor = c * uOpacity;
	}
`

/** A Group whose origin is the pivot, holding one textured plane. Animate the group. */
export class Sprite extends Group {
	readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>
	readonly anchor: [number, number]
	private readonly h: number
	private readonly lookup: (name: string) => Texture
	private readonly warpMode: WarpMode

	constructor(name: string, opts: SpriteOptions, lookup: (name: string) => Texture) {
		super()
		this.name = name
		this.h = opts.h
		this.lookup = lookup
		this.anchor = opts.anchor ?? [0.5, 0.5]
		this.warpMode = typeof opts.warp === 'string' ? opts.warp : 'sway'
		const geometry = new PlaneGeometry(1, 1, 1, opts.warp ? 20 : 1)
		geometry.translate(0.5 - this.anchor[0], 0.5 - this.anchor[1], 0)
		const material = new ShaderMaterial({
			vertexShader,
			fragmentShader,
			uniforms: {
				uMap: { value: null },
				uSize: { value: new Vector2() },
				uWarp: { value: new Vector3() },
				uUv: { value: new Vector4(0, 0, 1, 1) },
				uTint: { value: new Vector4(0, 0, 0, 0) },
				uOpacity: { value: 1 }
			},
			transparent: true,
			depthTest: false,
			depthWrite: false,
			side: DoubleSide,
			blending: CustomBlending,
			blendSrc: OneFactor,
			blendDst: OneMinusSrcAlphaFactor
		})
		this.mesh = new Mesh(geometry, material)
		// The vertex shader sizes the plane, so three's own bounds would be wrong.
		this.mesh.frustumCulled = false
		this.add(this.mesh)
		this.setTexture(name)
		if (opts.repeat) {
			const map = lookup(name)
			map.wrapS = map.wrapT = RepeatWrapping
		}
		this.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0)
		this.rotation.z = opts.rot ?? 0
		this.opacity = opts.opacity ?? 1
	}

	/** World size before any scaling. */
	get size(): Vector2 {
		return this.mesh.material.uniforms.uSize.value
	}

	get opacity(): number {
		return this.mesh.material.uniforms.uOpacity.value
	}

	set opacity(value: number) {
		this.mesh.material.uniforms.uOpacity.value = value
		this.mesh.visible = value > 0.001
	}

	/** 0 is flat, 0.1 is gentle, 0.4 is a lot. Modes add together. */
	setWarp(amount: number, mode: WarpMode = this.warpMode): void {
		const warp: Vector3 = this.mesh.material.uniforms.uWarp.value
		if (mode === 'sway') warp.x = amount
		else if (mode === 'breathe') warp.y = amount
		else warp.z = amount
	}

	/** Blend the art toward a flat colour: 0 is untouched, 1 is a silhouette. */
	setTint(color: string, amount: number): void {
		const c = new Color(color)
		this.mesh.material.uniforms.uTint.value.set(c.r, c.g, c.b, amount)
	}

	/** Shift and tile the image, in whole-image units. */
	setUV(offsetX: number, offsetY: number, repeatX = 1, repeatY = 1): void {
		this.mesh.material.uniforms.uUv.value.set(offsetX, offsetY, repeatX, repeatY)
	}

	/** Swap the picture (a new pose, say), keeping height and pivot. */
	setTexture(name: string): void {
		const map = this.lookup(name)
		const image = map.image as HTMLImageElement
		this.mesh.material.uniforms.uMap.value = map
		this.size.set((this.h * image.naturalWidth) / image.naturalHeight, this.h)
	}
}

export function mountScene(section: HTMLElement, def: SceneDef): void {
	const stage = section.querySelector<HTMLElement>('.scene-stage')
	if (!stage) return
	const motion = matchMedia('(prefers-reduced-motion: no-preference)')
	const small = matchMedia('(max-width: 900px)')
	let stop: (() => void) | undefined
	let broken = false

	const restart = () => {
		stop?.()
		stop = undefined
		const live = motion.matches && !broken
		section.classList.toggle('is-tall', live)
		if (live) stop = run(section, stage, def, small.matches, fail)
	}
	const fail = (reason: unknown) => {
		if (reason) console.warn('Scene shows its still picture:', reason)
		broken = true
		restart()
	}
	motion.addEventListener('change', restart)
	small.addEventListener('change', restart)
	restart()
}

/** Runs the live scene and returns a function that removes every trace of it. */
function run(
	section: HTMLElement,
	stage: HTMLElement,
	def: SceneDef,
	mobile: boolean,
	fail: (reason: unknown) => void
): () => void {
	const canvas = document.createElement('canvas')
	canvas.className = 'scene-canvas'
	canvas.setAttribute('aria-hidden', 'true')
	const undo: (() => void)[] = []
	const listening = new AbortController()
	const { signal } = listening
	const stop = () => {
		if (signal.aborted) return
		listening.abort()
		for (const step of undo.reverse()) step()
		stage.classList.remove('is-live', 'is-lost')
		canvas.remove()
	}

	const start = async () => {
		// Ask for the context here because WebGLRenderer logs an error when it cannot have one.
		const context = canvas.getContext('webgl2', {
			alpha: false,
			antialias: true,
			depth: false,
			stencil: true,
			failIfMajorPerformanceCaveat: true
		})
		if (!context) return fail(null)

		const renderer = new WebGLRenderer({ canvas, context, alpha: false, depth: false, stencil: true })
		undo.push(() => {
			renderer.dispose()
			if (!context.isContextLost()) renderer.forceContextLoss()
		})
		renderer.outputColorSpace = LinearSRGBColorSpace
		// Far to near by true world depth, whatever the camera or nesting does; ties draw in creation order.
		renderer.setTransparentSort(
			(a, b) =>
				a.groupOrder - b.groupOrder ||
				a.renderOrder - b.renderOrder ||
				a.object.matrixWorld.elements[14] - b.object.matrixWorld.elements[14] ||
				a.id - b.id
		)

		const skipped = mobile ? (def.skipOnMobile ?? []) : []
		const textures = new Map<string, Texture>()
		await Promise.all(
			Object.entries(def.textures).map(async ([name, src]) => {
				if (skipped.includes(name)) return
				const image = new Image()
				image.src = src
				await image.decode().catch(() => {
					throw new Error(`could not load ${src}`)
				})
				const texture = new Texture(image)
				texture.premultiplyAlpha = true
				texture.anisotropy = 4
				texture.needsUpdate = true
				textures.set(name, texture)
			})
		)
		if (signal.aborted) return

		const scene = new Scene()
		scene.background = new Color(getComputedStyle(stage).getPropertyValue('--scene-bg').trim() || '#000')
		const camera = new PerspectiveCamera(FOV, 1, 0.1, 200)
		camera.position.z = CAMERA_Z
		// The scene moves the camera; pointer drift moves this holder, so neither overwrites the other.
		const holder = new Group()
		holder.add(camera)
		scene.add(holder)

		const view = { left: 0, bottom: 0, width: 0, height: 0 }
		const covers: (() => void)[] = []
		const tex = (name: string) => {
			const texture = textures.get(name)
			if (!texture) throw new Error(`no texture named ${name}`)
			return texture
		}
		const frame = (z = 0): Frame => {
			const k = (CAMERA_Z - z) / CAMERA_Z
			return {
				left: view.left * k,
				right: (view.left + view.width) * k,
				top: (view.bottom + view.height) * k,
				bottom: view.bottom * k,
				width: view.width * k,
				height: view.height * k
			}
		}

		const copy = section.querySelector<HTMLElement>('.scene-copy')
		let size = ''
		let aimY = 0
		// Sizes the canvas and aims the camera. The aim is a lens shift, which crops the picture
		// without changing perspective.
		const layout = () => {
			const w = stage.clientWidth
			const h = stage.clientHeight
			const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (w * h)))
			const next = `${w} ${h} ${ratio}`
			if (!w || !h || next === size) return false
			size = next
			renderer.setDrawingBufferSize(w, h, ratio)

			let free = w
			let centre = 0.5
			if (!mobile && copy && def.focus) {
				const outer = stage.getBoundingClientRect()
				const inner = copy.getBoundingClientRect()
				const before = inner.left - outer.left
				const after = outer.right - inner.right
				free = Math.max(before, after)
				centre = before > after ? free / 2 / w : 1 - free / 2 / w
			}
			const focus = def.focus ?? { x: 0, w: 0.01 }
			const zoom = MathUtils.clamp(((free / h) * FRAME) / focus.w, MIN_ZOOM, 1)
			view.height = FRAME / zoom
			view.width = (view.height * w) / h
			view.left = focus.x - centre * view.width
			// Pulling back adds sky, never floor: the bottom edge stays put.
			view.bottom = -FRAME / 2
			camera.zoom = zoom
			aimY = -(0.5 + view.bottom / view.height) * h
			camera.setViewOffset(w, h, (0.5 + view.left / view.width) * w, aimY, w, h)
			for (const cover of covers) cover()
			rig?.resize?.(w / h)
			return true
		}

		const timeline = gsap.timeline({ paused: true, defaults: { ease: 'power1.inOut' } })
		let rig: SceneRig | undefined
		layout()
		// The gsap context collects any stray tweens a scene starts, so stopping kills them too.
		const owned = gsap.context(() => {
			rig = def.build({
				scene,
				camera,
				tex,
				frame,
				timeline,
				mobile,
				gsap,
				THREE,
				sprite(name, opts) {
					const sprite = new Sprite(name, opts, tex)
					const parent = opts.parent ?? scene
					parent.add(sprite)
					return sprite
				},
				paint(color, opacity = 1) {
					return new MeshBasicMaterial({
						color,
						opacity,
						transparent: true,
						depthTest: false,
						depthWrite: false,
						side: DoubleSide,
						forceSinglePass: true
					})
				},
				cover(sprite, pad = 1.15) {
					const { x, y, z } = sprite.position
					const [ax, ay] = sprite.anchor
					const fit = () => {
						const f = frame(z)
						const { x: w, y: h } = sprite.size
						// An anchor on an edge means the art is meant to stop there, so that side is not filled.
						const ratio = (gap: number, reach: number) => (reach > 0.001 ? (gap * pad) / reach : 0)
						sprite.mesh.scale.setScalar(
							Math.max(
								1,
								ratio(x - f.left, ax * w),
								ratio(f.right - x, (1 - ax) * w),
								ratio(y - f.bottom, ay * h),
								ratio(f.top - y, (1 - ay) * h)
							)
						)
					}
					covers.push(fit)
					fit()
					return sprite
				}
			})
		})
		undo.push(() => {
			owned.revert()
			timeline.kill()
		})
		if (timeline.duration() > 1.0001) {
			console.warn(`Scene timeline runs to ${timeline.duration().toFixed(3)}; it should end by 1.`)
		}
		timeline.set({}, {}, 1)
		rig?.resize?.(stage.clientWidth / stage.clientHeight)

		// Upload one texture per frame so a big scene does not freeze the scroll above it.
		for (const texture of textures.values()) {
			await new Promise((done) => setTimeout(done))
			if (signal.aborted) return
			renderer.initTexture(texture)
		}

		// The last section's story ends where the page stops, or sooner if its copy is so tall that it would hide the ending.
		const closingEnd = () => {
			const bottom = section.getBoundingClientRect().bottom - innerHeight
			const covered = copy ? copy.getBoundingClientRect().top - innerHeight * 0.45 : bottom
			return scrollY + Math.min(bottom, covered)
		}
		const trigger = ScrollTrigger.create({
			trigger: section,
			animation: timeline,
			scrub: 0.5,
			start: 'top 75%',
			// On mobile the copy panel slides up over the art, so finish while the art can still be seen.
			...(def.closing
				? { end: closingEnd }
				: mobile && copy
					? { endTrigger: copy, end: 'top 15%' }
					: { end: 'bottom 60%' })
		})
		undo.push(() => trigger.kill())
		trigger.refresh()
		trigger.getTween()?.progress(1)
		timeline.progress(trigger.progress)

		const pointer = { x: 0, y: 0 }
		if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
			addEventListener(
				'pointermove',
				(e) => {
					pointer.x = (e.clientX / innerWidth) * 2 - 1
					pointer.y = 1 - (e.clientY / innerHeight) * 2
				},
				{ passive: true, signal }
			)
		}

		let time = 0
		const draw = (dt: number) => {
			time += dt
			holder.position.x = MathUtils.damp(holder.position.x, pointer.x * 0.12, 3, dt)
			holder.position.y = MathUtils.damp(holder.position.y, pointer.y * 0.07, 3, dt)
			// As the mobile copy panel rises over the stage, lift the picture so the art stays in the part still showing.
			if (mobile && copy && camera.view && !def.closing) {
				const covered = stage.getBoundingClientRect().bottom - copy.getBoundingClientRect().top
				camera.view.offsetY = aimY + MathUtils.clamp(covered, 0, stage.clientHeight) * 0.55
				camera.updateProjectionMatrix()
			}
			rig?.idle?.(time, dt)
			renderer.render(scene, camera)
		}
		const tick = (_: number, ms: number) => {
			try {
				draw(Math.min(ms / 1000, 0.1))
			} catch (error) {
				fail(error)
			}
		}

		let visible = false
		let lost = false
		const pace = () => {
			gsap.ticker.remove(tick)
			if (visible && !lost && !signal.aborted) gsap.ticker.add(tick)
		}
		undo.push(() => gsap.ticker.remove(tick))

		const watcher = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting
			pace()
		})
		watcher.observe(stage)
		undo.push(() => watcher.disconnect())

		// Resizing clears a canvas, so draw again straight away.
		const sizer = new ResizeObserver(() => {
			if (layout() && !lost) draw(0)
		})
		sizer.observe(stage)
		// Anything above the section that changes height moves its scroll positions.
		const shifter = new ResizeObserver(() => trigger.refresh())
		shifter.observe(document.body)
		undo.push(() => {
			sizer.disconnect()
			shifter.disconnect()
		})

		let giveUp = 0
		canvas.addEventListener(
			'webglcontextlost',
			(e) => {
				e.preventDefault()
				lost = true
				pace()
				stage.classList.remove('is-live')
				stage.classList.add('is-lost')
				// The still covers for a short loss. Phones drop contexts in the background, so only count visible time.
				const wait = () => {
					giveUp = window.setTimeout(() => (document.hidden ? wait() : fail('WebGL context lost')), 8000)
				}
				wait()
			},
			{ signal }
		)
		canvas.addEventListener(
			'webglcontextrestored',
			() => {
				clearTimeout(giveUp)
				lost = false
				size = ''
				layout()
				draw(0)
				stage.classList.remove('is-lost')
				stage.classList.add('is-live')
				pace()
			},
			{ signal }
		)
		undo.push(() => clearTimeout(giveUp))

		draw(0)
		stage.querySelector('.scene-still')?.after(canvas)
		stage.classList.add('is-live')
	}

	start().catch((error) => {
		if (!signal.aborted) fail(error)
	})
	return stop
}
