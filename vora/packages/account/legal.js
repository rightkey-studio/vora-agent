/** Vora's legal pages on the documentation site, open to anyone. */
const page = name => 'https://vora.rightkey.studio/docs/legal/' + name

export const LEGAL = { terms: page('terms'), privacy: page('privacy'), aup: page('aup') }
