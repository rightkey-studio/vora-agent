// Hugeicons wrappers (1.5px stroke, DESIGN.md §6.10) and WinAigc status glyphs.
import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon,
  AiBrain01Icon,
  AiImageIcon,
  AiVideoIcon,
  Album01Icon,
  ChipIcon,
  ComputerPhoneSyncIcon,
  Download04Icon,
  InformationCircleIcon,
  InstallingUpdates01Icon,
  Settings02Icon,
  StethoscopeIcon,
  Alert02Icon,
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Delete02Icon,
  Film01Icon,
  FolderOpenIcon,
  Image02Icon,
  Loading03Icon,
  RefreshIcon,
  RotateClockwiseIcon,
  Search01Icon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Tick02Icon,
  Upload02Icon,
  VolumeHighIcon,
  VolumeMute02Icon,
} from '@hugeicons/core-free-icons'
import { PauseSolid, PlaySolid } from '../../icons/solid.mjs'

const h = React.createElement

function icon(shape, defaultSize) {
  return function WinAigcIcon({ size = defaultSize, ...props }) {
    return h(HugeiconsIcon, { icon: shape, size, strokeWidth: 1.5, 'aria-hidden': true, ...props })
  }
}

export const AppIcon = icon(SparklesIcon, 16)
export const ImageIcon = icon(Image02Icon, 16)
export const VideoIcon = icon(Film01Icon, 16)
export const SearchIcon = icon(Search01Icon, 14)
export const CloseIcon = icon(Cancel01Icon, 16)
export const ChevronDownIcon = icon(ArrowDown01Icon, 14)
export const ChevronLeftIcon = icon(ArrowLeft01Icon, 16)
export const ChevronRightIcon = icon(ArrowRight01Icon, 16)
export const CheckIcon = icon(Tick02Icon, 14)
export const CheckCircleIcon = icon(CheckmarkCircle02Icon, 16)
export const WarningIcon = icon(Alert02Icon, 16)
export const AlertIcon = icon(AlertCircleIcon, 16)
export const SpinnerIcon = icon(Loading03Icon, 16)
export const SlidersIcon = icon(SlidersHorizontalIcon, 16)
export const PlusIcon = icon(Add01Icon, 14)
export const TrashIcon = icon(Delete02Icon, 16)
export const RefreshIconGlyph = icon(RefreshIcon, 16)
export const RetryIcon = icon(RotateClockwiseIcon, 16)
export const FolderIcon = icon(FolderOpenIcon, 16)
export const UploadIcon = icon(Upload02Icon, 16)
export const CopyIcon = icon(Copy01Icon, 14)
export const PlayGlyph = icon(PlaySolid, 16)
export const PauseGlyph = icon(PauseSolid, 16)
export const VolumeOnGlyph = icon(VolumeHighIcon, 16)
export const VolumeOffGlyph = icon(VolumeMute02Icon, 16)

// Design memory point: compact GPU VRAM arc ring used inside the environment capsule.
export function VramRing({ ratio = 0, tone = 'ok', size = 16 }) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0))
  const r = 6
  const c = 2 * Math.PI * r
  const offset = c * (1 - clamped)
  return h('svg', {
    className: 'wa-vram-ring',
    'data-tone': tone,
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    'aria-hidden': true,
    focusable: 'false',
  },
  h('circle', { className: 'wa-vram-ring-track', cx: 8, cy: 8, r }),
  h('circle', {
    className: 'wa-vram-ring-fill',
    cx: 8,
    cy: 8,
    r,
    strokeDasharray: c.toFixed(2),
    strokeDashoffset: offset.toFixed(2),
    transform: 'rotate(-90 8 8)',
  }))
}
export const SettingsIcon = icon(Settings02Icon, 16)
export const InfoIcon = icon(InformationCircleIcon, 16)
export const DoctorIcon = icon(StethoscopeIcon, 20)
export const TextToImageIcon = icon(AiImageIcon, 20)
export const ImageToVideoIcon = icon(AiVideoIcon, 20)
export const VramIcon = icon(ChipIcon, 20)
export const LibraryIcon = icon(Album01Icon, 20)
export const AgentIcon = icon(AiBrain01Icon, 20)
export const InstallIcon = icon(InstallingUpdates01Icon, 20)
export const ModelDownloadIcon = icon(Download04Icon, 20)
export const RemoteIcon = icon(ComputerPhoneSyncIcon, 20)
