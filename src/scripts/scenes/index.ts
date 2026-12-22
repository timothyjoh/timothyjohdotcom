// Finds the illustrated sections and loads their code only when they are close, and only for visitors
// who have not asked for reduced motion. Everyone else keeps the still picture in the markup.
import type { SceneDef } from './engine'

const scenes: Record<string, () => Promise<{ default: SceneDef }>> = {
	flash: () => import('./flash'),
	magrathea: () => import('./magrathea'),
	flight: () => import('./flight')
}

const motion = matchMedia('(prefers-reduced-motion: no-preference)')

// Wait for the page itself to finish, unless the visitor is already scrolling.
const ready = new Promise<void>((resolve) => {
	addEventListener('scroll', () => resolve(), { once: true, passive: true })
	const idle = () => setTimeout(resolve, 200)
	if (document.readyState === 'complete') idle()
	else addEventListener('load', idle, { once: true })
})

for (const section of document.querySelectorAll<HTMLElement>('[data-scene]')) {
	const load = scenes[section.dataset.scene ?? '']
	if (!load || !('WebGL2RenderingContext' in window)) continue

	let mounted = false
	const watcher = new IntersectionObserver(
		async ([entry]) => {
			if (!entry.isIntersecting) return
			watcher.disconnect()
			await ready
			if (!motion.matches) return
			mounted = true
			try {
				const [engine, scene] = await Promise.all([import('./engine'), load()])
				engine.mountScene(section, scene.default)
			} catch (error) {
				console.warn('Scene shows its still picture:', error)
				section.classList.remove('is-tall')
			}
		},
		{ rootMargin: '150% 0px' }
	)

	// Taking the full height now, long before the scene is on screen, keeps the page from jumping later.
	const arm = () => {
		if (mounted) return
		section.classList.toggle('is-tall', motion.matches)
		watcher.disconnect()
		if (motion.matches) watcher.observe(section)
	}
	motion.addEventListener('change', arm)
	arm()
}
