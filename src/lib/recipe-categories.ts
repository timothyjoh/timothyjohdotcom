// Sections of the /recipes index, in the order they are shown.
export const RECIPE_CATEGORIES = [
	'Appetizers & Snacks',
	'Breakfast',
	'Mains',
	'Soups & Stews',
	'Sides',
	'Breads',
	'Desserts',
] as const

export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number]

export const categoryAnchor = (category: RecipeCategory) =>
	category.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')
