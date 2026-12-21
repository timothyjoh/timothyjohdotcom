import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'
import { RECIPE_CATEGORIES } from './lib/recipe-categories'

// 'Website' is a recipe written up on the creator's own site, with no video.
const platform = z.enum(['Instagram', 'TikTok', 'Website'])

const recipes = defineCollection({
	loader: glob({ pattern: '**/*.md', base: './src/content/recipes' }),
	schema: z.object({
		title: z.string(),
		summary: z.string(),
		// Section of the /recipes index this recipe is listed under.
		category: z.enum(RECIPE_CATEGORIES),
		creator: z.string(),
		creatorHandle: z.string().optional(),
		platform,
		sourceUrl: z.string().url(),
		// Extra sources when one page combines several creators' methods.
		alsoFrom: z
			.array(
				z.object({
					creator: z.string(),
					creatorHandle: z.string().optional(),
					platform,
					sourceUrl: z.string().url(),
				})
			)
			.default([]),
		posted: z.coerce.date().optional(),
		added: z.coerce.date(),
		facts: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
		tags: z.array(z.string()).default([]),
		// Safety warning shown above the ingredients, e.g. for raw fish.
		caution: z.string().optional(),
		// Plain strings, or a headed sub-list such as { heading: 'Sauce', items: [...] }.
		ingredients: z.array(
			z.union([z.string(), z.object({ heading: z.string(), items: z.array(z.string()) })])
		),
		steps: z.array(z.string()),
	}),
})

export const collections = { recipes }
