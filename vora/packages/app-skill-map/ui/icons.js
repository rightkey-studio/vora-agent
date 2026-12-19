// Hugeicons stroke icons at the three sizes DESIGN.md §6.10 allows, decorative by default.
import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon, AlertCircleIcon, ArrowDown01Icon, Cancel01Icon, CloudDownloadIcon, Copy01Icon, FilterHorizontalIcon,
  FullScreenIcon, Loading03Icon, MapsIcon, MinusSignIcon, PlusSignIcon, Refresh01Icon, Search01Icon, Settings02Icon, Tick02Icon,
} from '@hugeicons/core-free-icons'

const h = React.createElement

function icon(shape, size) {
  return function SkillMapIcon(props) {
    return h(HugeiconsIcon, { icon: shape, size, strokeWidth: 1.5, 'aria-hidden': true, ...props })
  }
}

export const AppIcon = icon(MapsIcon, 16)
export const AddIcon = icon(Add01Icon, 16)
export const RescanIcon = icon(Refresh01Icon, 16)
export const UpdateIcon = icon(CloudDownloadIcon, 16)
export const SearchIcon = icon(Search01Icon, 14)
export const CloseIcon = icon(Cancel01Icon, 16)
export const SmallCloseIcon = icon(Cancel01Icon, 14)
export const CheckIcon = icon(Tick02Icon, 14)
export const CopyIcon = icon(Copy01Icon, 14)
export const ChevronDownIcon = icon(ArrowDown01Icon, 14)
export const ZoomInIcon = icon(PlusSignIcon, 16)
export const ZoomOutIcon = icon(MinusSignIcon, 16)
export const FitIcon = icon(FullScreenIcon, 16)
export const FilterIcon = icon(FilterHorizontalIcon, 16)
export const SpinnerIcon = icon(Loading03Icon, 16)
export const AlertIcon = icon(AlertCircleIcon, 16)
export const SettingsIcon = icon(Settings02Icon, 16)
