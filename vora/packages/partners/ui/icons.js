import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { AntigravityMark, OpencodeMark } from './avatars.js'
import {
  AlertCircleIcon, ArrowDown01Icon, ArrowExpand01Icon, ArrowReloadHorizontalIcon, ArrowRight01Icon, ArrowShrink01Icon, ArrowUp02Icon,
  Call02Icon, Cancel01Icon, CancelCircleIcon, Attachment01Icon, CheckmarkCircle02Icon, Copy01Icon, Delete02Icon, File01Icon, Folder01Icon, FolderAddIcon as FolderAddShape, Idea01Icon, MoreHorizontalIcon, Search01Icon, StarIcon as StarShape, MessageQuestionIcon, Mic01Icon,
  PencilEdit02Icon, PlusSignIcon, QuoteDownIcon, SecurityWarningIcon, Settings02Icon, Shield01Icon, SquareLock02Icon, Tick02Icon, Upload02Icon, Wrench01Icon,
  ChatGptIcon, ClaudeIcon, DeepseekIcon, GoogleGeminiIcon, GrokIcon, KimiAiIcon, MetaIcon, MistralIcon, QwenIcon, Layers01Icon,
  Clock01Icon, Message01Icon, GridViewIcon, Key01Icon, Route01Icon, EraserIcon,
} from '@hugeicons/core-free-icons'

const h = React.createElement

// Hugeicons Stroke Rounded free icons (MIT), see Hugeicons-LICENSE.md.
function icon(shape, size) {
  return function PartnerChatIcon(props) {
    return h(HugeiconsIcon, { icon: shape, size, strokeWidth: 1.5, 'aria-hidden': true, ...props })
  }
}

export const SendIcon = icon(ArrowUp02Icon, 18)
export const SteerIcon = icon(ArrowUp02Icon, 14)
export const PlusIcon = icon(PlusSignIcon, 18)
export const MicIcon = icon(Mic01Icon, 18)
export const VoiceCallIcon = icon(Call02Icon, 18)
// The handset put down: the library's own marks for it carry an arrow or a cross.
export const EndCallIcon = icon(Call02Icon.map(([tag, shape]) => [tag, { ...shape, fill: 'currentColor', transform: 'rotate(135 12 12)' }]), 18)
export const ExpandIcon = icon(ArrowExpand01Icon, 14)
export const ShrinkIcon = icon(ArrowShrink01Icon, 14)
export const CloseIcon = icon(Cancel01Icon, 14)
export const QuoteIcon = icon(QuoteDownIcon, 14)
export const CopyIcon = icon(Copy01Icon, 14)
export const ContextIcon = icon(Layers01Icon, 14)
export const EditIcon = icon(PencilEdit02Icon, 14)
export const DeleteIcon = icon(Delete02Icon, 14)
export const ChevronIcon = icon(ArrowDown01Icon, 14)
export const AlertIcon = icon(AlertCircleIcon, 16)
export const ThinkingIcon = icon(Idea01Icon, 14)
export const ToolIcon = icon(Wrench01Icon, 14)
export const ApprovedIcon = icon(CheckmarkCircle02Icon, 14)
export const RejectedIcon = icon(CancelCircleIcon, 14)
export const ConversationIcon = icon(Message01Icon, 14)
export const QuestionIcon = icon(MessageQuestionIcon, 14)
export const RebuiltIcon = icon(ArrowReloadHorizontalIcon, 14)
export const SettingsIcon = icon(Settings02Icon, 18)
export const MoreIcon = icon(MoreHorizontalIcon, 18)
export const ForwardIcon = icon(ArrowRight01Icon, 14)
export const CheckIcon = icon(Tick02Icon, 14)
export const UploadIcon = icon(Upload02Icon, 16)
export const AttachmentIcon = icon(Attachment01Icon, 16)
export const FolderIcon = icon(Folder01Icon, 16)
export const FolderAddIcon = icon(FolderAddShape, 16)
export const FileIcon = icon(File01Icon, 16)
export const PlanIcon = icon(Route01Icon, 16)
export const ClearScreenIcon = icon(EraserIcon, 16)
export const ClearChatIcon = icon(Delete02Icon, 16)
export const SearchIcon = icon(Search01Icon, 12)
export const StarIcon = icon(StarShape, 14)
export const RecentIcon = icon(Clock01Icon, 16)
export const FavoritesIcon = icon(StarShape, 16)
export const AllIcon = icon(GridViewIcon, 16)
export const LockIcon = icon(SquareLock02Icon, 16)
export const ShieldIcon = icon(Shield01Icon, 16)
export const ShieldAlertIcon = icon(SecurityWarningIcon, 16)

const modelLogos = new Map()
for (const [families, shape] of [
  [['chatgpt', 'gpt', 'codex', 'openai'], ChatGptIcon],
  [['deepseek', 'deepseek-official', 'deepseek-account'], DeepseekIcon],
  [['claude', 'anthropic'], ClaudeIcon],
  [['gemini'], GoogleGeminiIcon],
  [['grok'], GrokIcon],
  [['kimi', 'moonshot'], KimiAiIcon],
  [['llama'], MetaIcon],
  [['mistral', 'mixtral'], MistralIcon],
  [['qwen'], QwenIcon],
]) {
  const Logo = icon(shape, 16)
  for (const family of families) modelLogos.set(family, Logo)
}

function modelFamily(value) {
  const id = value?.split('/').at(-1).trim().toLowerCase()
  if (/^o[1-9]\b/.test(id)) return 'openai'
  return id?.match(/^(?:meta-)?([a-z]+)/)?.[1]
}

/**
 * @param {object} props Model ID, display name and source ID. A gateway can serve several brands.
 * @returns {React.ReactElement | null} Decorative mark for a recognized model or dedicated source.
 */
export function ModelLogo({ model, name, provider }) {
  const Logo = modelLogos.get(modelFamily(model)) ?? modelLogos.get(modelFamily(name)) ?? modelLogos.get(provider)
  return Logo ? h(Logo, { className: 'pc-model-logo' }) : null
}

const KeyIcon = icon(Key01Icon, 16)
// Programs that serve several brands under the user's plan with them.
const engineMarks = { antigravity: AntigravityMark, opencode: OpencodeMark }

/**
 * @param {object} props Engine, source ID and display name of a model source.
 * @returns {React.ReactElement} The mark of whoever provides it; a key for a brand without one wears a key.
 */
export function SourceMark({ engine, provider, name }) {
  return h(engineMarks[engine] ?? modelLogos.get(provider) ?? modelLogos.get(modelFamily(name)) ?? KeyIcon)
}
