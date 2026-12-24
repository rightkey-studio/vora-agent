#!/usr/bin/env node
/**
 * Create the key pair that update manifests are signed with (apps/desktop/update-manifest.mjs), once per product.
 *
 *   node vora/scripts/update-signing-key.mjs [--repo owner/name]
 *
 * The public key goes into independent/brand.mjs, to be committed. The private key goes to the repository secret
 * VORA_UPDATE_SIGNING_KEY, which publish-release.mjs signs with, and to a backup file only this user can read: GitHub
 * never shows a secret again, and installed copies accept no other key. A run that stopped half way is run again and
 * keeps using the key in the backup. Requires the gh CLI with admin rights.
 */
import { execFileSync } from 'node:child_process'
import { createPublicKey, generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { PRODUCT_UPDATE_FEED_URL, PRODUCT_UPDATE_PUBLIC_KEY } from '../independent/brand.mjs'

const { values } = parseArgs({ options: { repo: { type: 'string' } } })
const repo = values.repo ?? new URL(PRODUCT_UPDATE_FEED_URL).pathname.split('/').slice(1, 3).join('/')
const brand = join(import.meta.dirname, '..', 'independent', 'brand.mjs')
const backup = join(homedir(), '.config', 'vora-agent', 'update-signing-key.pem')
const empty = "export const PRODUCT_UPDATE_PUBLIC_KEY = ''"

if (PRODUCT_UPDATE_PUBLIC_KEY) throw new Error('update-signing-key: brand.mjs already has a public key; replacing it would cut installed copies off from updates')
const source = readFileSync(brand, 'utf8')
if (!source.includes(empty)) throw new Error('update-signing-key: brand.mjs has no empty PRODUCT_UPDATE_PUBLIC_KEY to fill')

if (!existsSync(backup)) {
  mkdirSync(dirname(backup), { recursive: true, mode: 0o700 })
  writeFileSync(backup, generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' })
}
const privateKey = readFileSync(backup, 'utf8')
const publicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })
execFileSync('gh', ['secret', 'set', 'VORA_UPDATE_SIGNING_KEY', '--repo', repo], { input: privateKey, stdio: ['pipe', 'inherit', 'inherit'] })
writeFileSync(brand, source.replace(empty, `export const PRODUCT_UPDATE_PUBLIC_KEY = \`${publicKey}\``))
console.log(`update-signing-key: secret VORA_UPDATE_SIGNING_KEY set on ${repo}; public key written to independent/brand.mjs, commit it.
Backup of the private key: ${backup}
Move it to a password manager: if both copies are lost, every installed Vora Agent has to be reinstalled by hand.`)
