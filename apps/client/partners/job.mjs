/**
 * What a partner does, in the one line beside its name.
 * @param {{ jobTitle: string, description: string } | null | undefined} partner
 * @returns {string | undefined} Its job title, or its responsibilities while it has none.
 */
export const jobLine = partner => partner?.jobTitle || partner?.description
