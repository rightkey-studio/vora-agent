import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AlertCircleIcon, ArrowDown01Icon, ArrowExpand01Icon, ArrowLeft01Icon, ArrowReloadHorizontalIcon, ArrowRight01Icon, ArrowShrink01Icon, ArrowUp02Icon,
  AudioWave01Icon, Cancel01Icon, CancelCircleIcon, Attachment01Icon, CheckmarkCircle02Icon, Copy01Icon, Delete02Icon, File01Icon, Folder01Icon, FolderAddIcon as FolderAddShape, Idea01Icon, MoreHorizontalIcon, Search01Icon, StarIcon as StarShape, MessageQuestionIcon, Mic01Icon,
  PencilEdit02Icon, PlusSignIcon, QuoteDownIcon, SecurityWarningIcon, Settings02Icon, Shield01Icon, SquareLock02Icon, Tick02Icon, Upload04Icon, Wrench01Icon,
  ChatGptIcon, ClaudeIcon, DeepseekIcon, GoogleGeminiIcon, GrokIcon, KimiAiIcon, MetaIcon, MistralIcon, QwenIcon,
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
export const VoiceCallIcon = icon(AudioWave01Icon, 18)
export const ExpandIcon = icon(ArrowExpand01Icon, 14)
export const ShrinkIcon = icon(ArrowShrink01Icon, 14)
export const CloseIcon = icon(Cancel01Icon, 14)
export const QuoteIcon = icon(QuoteDownIcon, 14)
export const CopyIcon = icon(Copy01Icon, 14)
export const EditIcon = icon(PencilEdit02Icon, 14)
export const DeleteIcon = icon(Delete02Icon, 14)
export const ChevronIcon = icon(ArrowDown01Icon, 14)
export const AlertIcon = icon(AlertCircleIcon, 16)
export const ThinkingIcon = icon(Idea01Icon, 14)
export const ToolIcon = icon(Wrench01Icon, 14)
export const ApprovedIcon = icon(CheckmarkCircle02Icon, 14)
export const RejectedIcon = icon(CancelCircleIcon, 14)
export const QuestionIcon = icon(MessageQuestionIcon, 14)
export const RebuiltIcon = icon(ArrowReloadHorizontalIcon, 14)
export const SettingsIcon = icon(Settings02Icon, 18)
export const MoreIcon = icon(MoreHorizontalIcon, 18)
export const BackIcon = icon(ArrowLeft01Icon, 18)
export const ForwardIcon = icon(ArrowRight01Icon, 14)
export const CloseLargeIcon = icon(Cancel01Icon, 18)
export const CheckIcon = icon(Tick02Icon, 14)
export const UploadIcon = icon(Upload04Icon, 16)
export const AttachmentIcon = icon(Attachment01Icon, 16)
export const FolderIcon = icon(Folder01Icon, 16)
export const FolderAddIcon = icon(FolderAddShape, 16)
export const FileIcon = icon(File01Icon, 16)
export const SearchIcon = icon(Search01Icon, 12)
export const StarIcon = icon(StarShape, 14)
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
