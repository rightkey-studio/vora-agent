import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { requireDSH, DSH_VERSION } from './dsh-runtime.mjs'
const home=await mkdtemp(join(tmpdir(),'remote-rpc-'))
process.env.DSH_PLUGINS_HOME=home
const remote=await import('../packages/dsh-remote/dsh/index.js')
const {Context}=await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/cordis')))
const connection=await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-client-connection')))
const ctx=new Context(),routes=new Map();let credentials
ctx.provide('credentials',{async readRecord(){return credentials},async modifyRecord(_key,mutate){return credentials=await mutate(credentials)},async deleteRecord(){credentials=undefined}})
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname
 const route=[...routes.values()].find(row=>pathname===row.path||pathname.startsWith(row.path+'/'))
 if(!route)return res.writeHead(404).end()
 Promise.resolve(route.handler(req,res)).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end()})
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const port=server.address().port,origin=`http://127.0.0.1:${port}`
ctx.provide('webServer',{port,register(route){assert.ok(!routes.has(route.path));routes.set(route.path,route);return()=>routes.delete(route.path)},tapIndex(){return()=>{}}})
try {
 await ctx.plugin(connection);await ctx.fiber.await()
 let cookie
 const admission=new URL(ctx.connection.authenticatedUrl(origin))
 ctx.connection.authorizeIndex({method:'GET',url:admission.pathname+admission.search,headers:{host:admission.host}},{writeHead(status,headers){assert.equal(status,303);cookie=headers['set-cookie'].split(';')[0]},end(){}})
 async function rpc(method,payload={},headers={}){
  const response=await fetch(origin+'/dsh-remote/'+method,{method:'POST',headers:{'content-type':'application/json',origin,cookie,...headers},body:JSON.stringify({type:'client-request',rpcId:'remote-test',method,payload})})
  return {status:response.status,result:response.status===200?(await response.json()).result:null}
 }
 for(let pass=0;pass<2;pass++){
  const fiber=ctx.plugin(remote);await fiber.await();await ctx.fiber.await()
  const state=await rpc('status');assert.equal(state.status,200);assert.equal(state.result.ok,true);assert.equal(state.result.value.configured,false)
  assert.equal((await rpc('invite')).result.error.code,'SERVICE_NOT_CONFIGURED')
  assert.equal((await rpc('invite',{}, {origin:'https://attacker.test'})).status,403)
  assert.equal((await rpc('status',{}, {cookie:''})).status,401)
  assert.equal((await fetch(origin+'/api/dsh-remote/pair/accept',{method:'POST',headers:{origin,cookie}})).status,404)
  assert.equal((await fetch(origin+'/dsh-remote/api/session/list',{headers:{origin,cookie}})).status,404)
  await fiber.dispose();assert.equal(routes.has('/dsh-remote'),false)
 }
 console.log(`Remote ${DSH_VERSION}: native authentication, local management, unavailable-service state, retired gateway and lifecycle passed`)
} finally {await ctx.fiber.dispose();await new Promise(resolve=>server.close(resolve));await rm(home,{recursive:true,force:true})}
