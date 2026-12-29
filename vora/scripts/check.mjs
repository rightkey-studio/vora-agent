/** Bundle the client with every source rule of independent/client.mjs, writing nothing. */
import { buildClient } from '../independent/client.mjs'

await buildClient()
console.log('client sources passed')
