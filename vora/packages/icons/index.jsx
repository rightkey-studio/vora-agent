/** Shared Vora glyphs. Visible controls own accessible names and semantic color. */
import React, { forwardRef } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AddCircleIcon, AiMagicIcon, Archive03Icon, HelpCircleIcon, BubbleChatIcon, FolderAddIcon, HistoryIcon, MapsIcon, PaintBoardIcon, PuzzleIcon, SparklesIcon,
  Clock01Icon, Folder01Icon, FolderOpenIcon, PlusSignIcon, AlertCircleIcon, ArrowDown01Icon, ArrowDown02Icon, ArrowLeft01Icon,
  ArrowRight01Icon, ArrowUp02Icon, Cancel01Icon, ArrowExpand01Icon, ArrowShrink01Icon, Attachment01Icon, Mic01Icon, Link01Icon,
  Message01Icon, MoreHorizontalIcon, PanelLeftIcon, PanelRightIcon, ArrowReloadHorizontalIcon,
  PauseIcon, PlayIcon, Search01Icon, Settings02Icon, StopIcon, ThumbsDownIcon, ThumbsUpIcon, Tick02Icon, ArrowTurnBackwardIcon, Wrench01Icon,
  UserIcon, UserAccountIcon, PencilEdit02Icon, BrainIcon, Upload02Icon, SlidersHorizontalIcon, ComputerTerminal01Icon, Globe02Icon, CheckListIcon,
  Copy01Icon, DragDropVerticalIcon, FavouriteIcon, StarIcon, MusicNote01Icon, TextAlignLeftIcon,
  FoldersIcon, FrameIcon, GridViewIcon, LaptopIcon, Layers01Icon, LinkSquare02Icon, SmartPhone01Icon, StackStarIcon,
} from '@hugeicons/core-free-icons'

const glyphs = {
  maximizePanel: [['path', { d: 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6', key: 'corners' }]],
  restorePanel: [['path', { d: 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6', key: 'corners' }]],
  addCircle: AddCircleIcon, model: AiMagicIcon, archive: Archive03Icon, help: HelpCircleIcon, chat: BubbleChatIcon, folderAdd: FolderAddIcon, history: HistoryIcon, maps: MapsIcon,
  paint: PaintBoardIcon, puzzle: PuzzleIcon, sparkles: SparklesIcon,
  schedule: Clock01Icon, tasks: CheckListIcon, folder: Folder01Icon, folderOpen: FolderOpenIcon, panelLeft: PanelLeftIcon, panelRight: PanelRightIcon, settings: Settings02Icon, message: Message01Icon,
  link: Link01Icon, openOutside: LinkSquare02Icon, more: MoreHorizontalIcon, close: Cancel01Icon, expand: ArrowExpand01Icon, arrowUp: ArrowUp02Icon,
  arrowDown: ArrowDown02Icon, chevronLeft: ArrowLeft01Icon, chevronRight: ArrowRight01Icon, chevronDown: ArrowDown01Icon,
  check: Tick02Icon, alert: AlertCircleIcon, refresh: ArrowReloadHorizontalIcon, undo: ArrowTurnBackwardIcon, plus: PlusSignIcon, stop: StopIcon,
  play: PlayIcon, pause: PauseIcon, thumbUp: ThumbsUpIcon, thumbDown: ThumbsDownIcon,
  shrink: ArrowShrink01Icon, mic: Mic01Icon, attachment: Attachment01Icon, search: Search01Icon, tool: Wrench01Icon,
  user: UserIcon, account: UserAccountIcon, edit: PencilEdit02Icon, memory: BrainIcon, upload: Upload02Icon, sliders: SlidersHorizontalIcon, terminal: ComputerTerminal01Icon, globe: Globe02Icon,
  canvas: FrameIcon, work: LaptopIcon, assets: FoldersIcon, featured: StackStarIcon, grid: GridViewIcon, layers: Layers01Icon,
  copy: Copy01Icon, grip: DragDropVerticalIcon, heart: FavouriteIcon, star: StarIcon, music: MusicNote01Icon, text: TextAlignLeftIcon, phone: SmartPhone01Icon,
}

/** Use 20px alone, 16px alongside text, and 14px for carets and markers. */
export const Icon = forwardRef(function Icon({ name, size = 20, emphasis, ...props }, ref) {
  return <HugeiconsIcon ref={ref} aria-hidden="true" icon={glyphs[name]} size={size}
    color="currentColor" absoluteStrokeWidth strokeWidth={emphasis ? 2 : 1.5} {...props} />
})
