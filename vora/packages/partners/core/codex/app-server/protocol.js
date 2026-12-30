// The subset of the Codex app-server JSON-RPC protocol this package uses.
// Modified from Cindy's app-server protocol (Apache-2.0, Copyright 2026
// XD Inc.; see NOTICE): ported from TypeScript to JavaScript, the types kept
// as JSDoc, and `account/read` and the thread, turn and item methods added
// from the schema the installed Codex generates (`codex app-server
// generate-json-schema`), which is the truth for method names and fields.
//
// Codex speaks JSON-RPC 2.0 without the `jsonrpc` field. A message with `id`
// and `method` is a server request, `id` with `result` or `error` a response,
// and `method` alone a notification.

export const JSONRPC_ERROR_CODE = Object.freeze({
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
  /** Codex's own: the model is overloaded. */
  OVERLOADED: -32001,
})

export const Method = Object.freeze({
  Initialize: 'initialize',
  AccountRead: 'account/read',
  AccountRateLimitsRead: 'account/rateLimits/read',
  ModelList: 'model/list',
  SkillsList: 'skills/list',
  ConfigRead: 'config/read',
  ThreadStart: 'thread/start',
  ThreadResume: 'thread/resume',
  ThreadRead: 'thread/read',
  ThreadUnsubscribe: 'thread/unsubscribe',
  ThreadInjectItems: 'thread/inject_items',
  // A manual compaction, run as a turn of its own that reports its id only with turn/started.
  ThreadCompactStart: 'thread/compact/start',
  TurnStart: 'turn/start',
  TurnSteer: 'turn/steer',
  TurnInterrupt: 'turn/interrupt',
  // Experimental: changes the running turn alone; Codex older than 0.180 may not know it.
  TurnSettingsUpdate: 'turn/settings/update',
})

// Notifications about one thread; each carries `threadId`.
export const Notification = Object.freeze({
  Error: 'error',
  TurnStarted: 'turn/started',
  TurnCompleted: 'turn/completed',
  TurnPlanUpdated: 'turn/plan/updated',
  // Deprecated by Codex in favour of the `contextCompaction` item; older servers send only this.
  ContextCompacted: 'thread/compacted',
  TokenUsageUpdated: 'thread/tokenUsage/updated',
  ItemStarted: 'item/started',
  ItemUpdated: 'item/updated',
  ItemCompleted: 'item/completed',
  AgentMessageDelta: 'item/agentMessage/delta',
  ReasoningSummaryTextDelta: 'item/reasoning/summaryTextDelta',
  ReasoningSummaryPartAdded: 'item/reasoning/summaryPartAdded',
  ReasoningTextDelta: 'item/reasoning/textDelta',
})

// Requests the server sends about one thread and waits on; each carries `threadId`.
export const ServerRequest = Object.freeze({
  CommandExecutionApproval: 'item/commandExecution/requestApproval',
  FileChangeApproval: 'item/fileChange/requestApproval',
  PermissionsApproval: 'item/permissions/requestApproval',
  ToolRequestUserInput: 'item/tool/requestUserInput',
  McpServerElicitation: 'mcpServer/elicitation/request',
})

/**
 * @typedef {number | string} JsonRpcId
 * @typedef {{ code: number, message: string, data?: unknown }} JsonRpcErrorObject
 * @typedef {{ name: string, title?: string, version: string }} ClientInfo
 */

/**
 * @typedef {object} InitializeCapabilities
 * @property {boolean} [experimentalApi] - opts into the experimental thread, turn and item fields.
 * @property {string[]} [optOutNotificationMethods] - notifications the server should not send.
 */

/**
 * @typedef {object} InitializeResponse
 * @property {string} userAgent
 * @property {string} codexHome - absolute path of the server's CODEX_HOME.
 * @property {string} [platformFamily]
 * @property {string} [platformOs]
 */

/**
 * `account/read`. `account` is null when nobody is signed in; a provider that
 * needs no OpenAI sign-in reports `requiresOpenaiAuth: false`.
 * @typedef {object} GetAccountResponse
 * @property {{ type: 'apiKey' | 'chatgpt' | 'amazonBedrock' | 'gcp', planType?: string, email?: string | null } | null} account
 * @property {boolean} requiresOpenaiAuth
 */

/**
 * One model of `model/list`; only the fields this package reads.
 * @typedef {object} CodexModelListItem
 * @property {string} id
 * @property {string} model - the slug passed to threads and turns.
 * @property {string} displayName
 * @property {string} description
 * @property {boolean} hidden
 * @property {{ reasoningEffort: string, description: string }[]} supportedReasoningEfforts
 * @property {string} defaultReasoningEffort
 * @property {boolean} isDefault
 */

/**
 * @typedef {object} CodexModelListResponse
 * @property {CodexModelListItem[]} data
 * @property {string | null} nextCursor
 */

/**
 * One skill of `skills/list` (`{ data: { cwd, skills, errors }[] }`); only the
 * fields this package reads. A turn loads one by `{ type: 'skill', name, path }`;
 * a thread's `config['skills.config']` (`{ path, enabled }[]`) switches them by path.
 * @typedef {object} CodexSkillMetadata
 * @property {string} name
 * @property {string} description
 * @property {string | null} [shortDescription]
 * @property {{ shortDescription?: string | null, defaultPrompt?: string | null } | null} [interface]
 * @property {string} path - the skill file.
 * @property {'user' | 'repo' | 'system' | 'admin'} scope
 * @property {boolean} enabled
 */

/**
 * Approval decisions of command and file-change requests.
 * `decline` lets the turn go on; `cancel` also interrupts it.
 * @typedef {'accept' | 'acceptForSession' | 'decline' | 'cancel'} ApprovalDecision
 */

/**
 * One `item/tool/requestUserInput` question.
 * @typedef {object} ToolRequestUserInputQuestion
 * @property {string} id
 * @property {string} header
 * @property {string} question
 * @property {boolean} [isOther] - a written answer is accepted besides the options.
 * @property {boolean} [isSecret]
 * @property {{ label: string, description: string }[] | null} [options]
 */

/**
 * @typedef {{ answers: Record<string, { answers: string[] }> }} ToolRequestUserInputResponse
 */

/**
 * One question of an `agentMessage` item with `delivery: 'async'`, which the model asked without waiting.
 * @typedef {object} AsyncQuestion
 * @property {string} title
 * @property {string[] | null} [options]
 */

/**
 * The error of a failed turn, of an `error` notification and of `turn/completed`.
 * `codexErrorInfo` is a tag (`contextWindowExceeded`, `usageLimitExceeded`, …)
 * or an object with one tag key (`{ httpConnectionFailed: { httpStatusCode } }`).
 * @typedef {object} TurnError
 * @property {string} message
 * @property {string | Record<string, unknown> | null} [codexErrorInfo]
 * @property {string | null} [additionalDetails]
 */

/**
 * @typedef {object} TokenUsageBreakdown
 * @property {number} totalTokens
 * @property {number} inputTokens
 * @property {number} cachedInputTokens
 * @property {number} outputTokens
 * @property {number} reasoningOutputTokens
 */

/** The tag of a CodexErrorInfo, whichever of its two forms it has. */
export function codexErrorInfoTag(info) {
  if (typeof info === 'string') return info
  if (info && typeof info === 'object') return Object.keys(info)[0]
  return undefined
}
