import { WorkbenchCoordinator } from './coordinator.js'
import { ensureWorkbenchRoot, WORKBENCH_DB } from './model/location.js'
import { WorkbenchStore } from './model/store.js'
import { Workbench } from './model/workbench.js'
import { createRpcHandler, RPC_CHANNEL, WorkbenchRpc } from './rpc.js'
import { createAssistantTools, ORGANIZER_SKILL_DIRECTORY } from './tools.js'

export const name = 'dsh-workbench'
// connection.register reads webServer from the owner Context, which Cordis
// only allows for declared dependencies (KB-109).
export const inject = ['agents', 'connection', 'webServer']

const MODEL_RUNTIME = ['llm', 'assistantMain', 'sessionProjections', 'agentDefaultModel']


export async function apply(ctx) {
  ensureWorkbenchRoot()
  const store = new WorkbenchStore(WORKBENCH_DB)
  // Cordis undoes effects in reverse order, also when a later step of apply
  // throws, but starts each disposer without awaiting the previous one. The
  // store's effect therefore comes first and awaits every asynchronous
  // teardown itself before closing.
  const teardown = []
  ctx.effect(() => async () => {
    await Promise.allSettled(teardown.map((dispose) => dispose()))
    store.close()
  }, 'dsh-workbench: store')
  const workbench = new Workbench(store)
  // Optional services: the workbench works without a model; only the motto
  // and the advice need one.
  const runtime = {}
  ctx.inject(MODEL_RUNTIME, (scope) => {
    for (const service of MODEL_RUNTIME) runtime[service] = scope[service]
    scope.effect(() => () => {
      for (const service of MODEL_RUNTIME) if (runtime[service] === scope[service]) delete runtime[service]
    }, 'dsh-workbench: model runtime')
  })
  const parentGet = typeof ctx.get === 'function' ? ctx.get.bind(ctx) : undefined
  const coordinator = new WorkbenchCoordinator({ agents: ctx.agents, get: (service, optional) => runtime[service] ?? parentGet?.(service, optional) }, workbench)
  teardown.push(() => coordinator.close())
  ctx.provide('workbenchCapture', { version: 2, submit: (payload) => coordinator.capture(payload) })
  ctx.connection.register(ctx, RPC_CHANNEL, createRpcHandler(new WorkbenchRpc(workbench, coordinator)))

  // Vora's main task gets the workbench tools and the organizer skill on
  // whichever engine runs it; the Assistant may arrive after this plugin.
  ctx.inject(['assistantMain'], (scope) => {
    scope.effect(() => scope.assistantMain.provideCapabilities('工作台', { tools: createAssistantTools(workbench), skills: [ORGANIZER_SKILL_DIRECTORY] }), 'dsh-workbench: assistant capabilities')
  })
}
