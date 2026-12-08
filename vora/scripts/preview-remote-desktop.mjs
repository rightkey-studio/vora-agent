import { startFixture } from './desktop/fixture.mjs'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
mkdirSync(resolve('output/eva-mobile'),{recursive:true})
const home=mkdtempSync(join(tmpdir(),'eva-dsh-desktop-'))
const instance=await startFixture(process.argv[2],home,19391,{plugins:['@dsh-plugins/dsh-remote']})
writeFileSync(join(home,'plugins/config.json'),JSON.stringify({'dsh-remote':{serviceOrigin:process.env.EVA_ORIGIN}}),{mode:0o600})
const origin='http://127.0.0.1:19391'
const admission=instance.ctx.connection.authenticatedUrl(origin+'/')
const response=await fetch(admission,{redirect:'manual'})
const cookie=response.headers.get('set-cookie')?.split(';')[0]
if(!cookie)throw Error('Desktop admission failed')
writeFileSync(resolve('output/eva-mobile/desktop-session.json'),JSON.stringify({origin,admission,cookie}),{mode:0o600})
console.log('Isolated DSH Desktop RPC and browser are ready on port 19391')
let stopping=false
async function stop(){if(stopping)return;stopping=true;await instance.ctx.fiber.dispose();rmSync(home,{recursive:true,force:true});rmSync(resolve('output/eva-mobile/desktop-session.json'),{force:true});process.exit(0)}
process.once('SIGINT',stop);process.once('SIGTERM',stop)
