/** Shared Vora glyphs. Visible controls own accessible names and semantic color. */
import React, { forwardRef } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AddCircleIcon, AiMagicIcon, Archive03Icon, HelpCircleIcon, BubbleChatIcon, FolderAddIcon, HistoryIcon, MapsIcon, PaintBoardIcon, PuzzleIcon, SparklesIcon,
  Clock01Icon, Folder01Icon, FolderOpenIcon, PlusSignIcon, AlertCircleIcon, ArrowDown01Icon, ArrowDown02Icon, ArrowLeft01Icon,
  ArrowRight01Icon, ArrowRight02Icon, ArrowUp02Icon, Cancel01Icon, CenterFocusIcon, ArrowExpand01Icon, ArrowShrink01Icon, Attachment01Icon, Mic01Icon, Link01Icon,
  Message01Icon, MoreHorizontalIcon, PanelLeftIcon, PanelRightIcon, ArrowReloadHorizontalIcon,
  Search01Icon, Settings02Icon, StopIcon, ThumbsDownIcon, ThumbsUpIcon, Tick02Icon, ArrowTurnBackwardIcon, Wrench01Icon,
  Call02Icon, Login03Icon, Logout03Icon, MicOff01Icon, UserIcon, UserAccountIcon, PencilEdit02Icon, UngroupItemsIcon, CopyPlusIcon, BrainIcon, Upload02Icon, Download04Icon, SlidersHorizontalIcon, ComputerTerminal01Icon, Globe02Icon, CheckListIcon,
  Copy01Icon, DragDropVerticalIcon, FavouriteIcon, StarIcon, MusicNote01Icon, TextAlignLeftIcon,
  Analytics01Icon, BookOpen01Icon, Briefcase01Icon, Bug01Icon, Idea01Icon, Megaphone01Icon, PinIcon, Rocket01Icon, Shield01Icon, ShoppingBag01Icon, SmileIcon, TShirtIcon, ViewIcon, SourceCodeIcon, TestTube01Icon, Video01Icon,
  Key01Icon, SquareLock02Icon, SquareUnlock02Icon, Share03Icon, FoldersIcon, FrameIcon, GridViewIcon, LaptopIcon, Layers01Icon, LinkSquare02Icon, PictureInPictureOnIcon, SmartPhone01Icon, StackStarIcon,
  CustomerService01Icon, CommandIcon, LegalDocument01Icon, Mail01Icon, Target02Icon, AiContentGenerator02Icon, AiHdResolutionIcon, AiImage01Icon, AiImageIcon, AiVideo01Icon, ArrowDataTransferHorizontalIcon, ArrowShrink02Icon, ArrowTurnForwardIcon, BendToolIcon, Cursor01Icon, DashboardSquare01Icon,
  DashedLine02Icon, Delete02Icon, Heading01Icon, Heading02Icon, Heading03Icon, HierarchySquare02Icon, Hold03Icon, Image01Icon, ImageUpload01Icon, LeftToRightListBulletIcon, LeftToRightListNumberIcon, MagnetIcon,
  CropIcon, Grid3x3Icon, SquareSplitHorizontalIcon, VolumeHighIcon, VolumeMute02Icon, MinusSignIcon, Note01Icon, ParagraphIcon, ScissorIcon, SolidLine01Icon, TextBoldIcon, TextIcon, TextItalicIcon,
} from '@hugeicons/core-free-icons'
import { PauseSolid, PlaySolid } from './solid.mjs'

const glyphs = {
  maximizePanel: [['path', { d: 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6', key: 'corners' }]],
  restorePanel: [['path', { d: 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6', key: 'corners' }]],
  // Two people, one behind the other: what came out of a group. The set has none that reads as this at 14px.
  group: [
    ['circle', { cx: 9, cy: 7.5, r: 3.5, key: 'head' }],
    ['path', { d: 'M2.75 18C2.75 15.6 5.1 13.75 9 13.75S15.25 15.6 15.25 18C15.25 18.8 14.65 19.5 13.75 19.5H4.25C3.35 19.5 2.75 18.8 2.75 18Z', key: 'body' }],
    ['circle', { cx: 17.75, cy: 9.75, r: 2, key: 'head-behind' }],
    ['path', { d: 'M18 14.5C20.1 14.5 21.5 15.9 21.5 17.75C21.5 18.75 20.8 19.5 19.75 19.5H18.5', key: 'body-behind' }],
  ].map(([tag, shape]) => [tag, { ...shape, stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' }]),
  addCircle: AddCircleIcon, model: AiMagicIcon, archive: Archive03Icon, help: HelpCircleIcon, chat: BubbleChatIcon, folderAdd: FolderAddIcon, history: HistoryIcon, maps: MapsIcon,
  paint: PaintBoardIcon, puzzle: PuzzleIcon, smile: SmileIcon, shirt: TShirtIcon, eye: ViewIcon, sparkles: SparklesIcon,
  schedule: Clock01Icon, tasks: CheckListIcon, folder: Folder01Icon, folderOpen: FolderOpenIcon, panelLeft: PanelLeftIcon, panelRight: PanelRightIcon, settings: Settings02Icon, message: Message01Icon,
  link: Link01Icon, openOutside: LinkSquare02Icon, pip: PictureInPictureOnIcon, more: MoreHorizontalIcon, close: Cancel01Icon, locate: CenterFocusIcon, expand: ArrowExpand01Icon, arrowUp: ArrowUp02Icon,
  arrowDown: ArrowDown02Icon, chevronLeft: ArrowLeft01Icon, chevronRight: ArrowRight01Icon, arrowRight: ArrowRight02Icon, chevronDown: ArrowDown01Icon,
  check: Tick02Icon, alert: AlertCircleIcon, refresh: ArrowReloadHorizontalIcon, undo: ArrowTurnBackwardIcon, plus: PlusSignIcon, stop: StopIcon,
  play: PlaySolid, pause: PauseSolid, thumbUp: ThumbsUpIcon, thumbDown: ThumbsDownIcon,
  shrink: ArrowShrink01Icon, mic: Mic01Icon, attachment: Attachment01Icon, search: Search01Icon, tool: Wrench01Icon,
  call: Call02Icon, callEnd: Call02Icon.map(([tag, shape]) => [tag, { ...shape, fill: 'currentColor', transform: 'rotate(135 12 12)' }]), micOff: MicOff01Icon,
  signIn: Login03Icon, signOut: Logout03Icon, user: UserIcon, account: UserAccountIcon, edit: PencilEdit02Icon, memory: BrainIcon, upload: Upload02Icon, download: Download04Icon, sliders: SlidersHorizontalIcon, terminal: ComputerTerminal01Icon, globe: Globe02Icon,
  canvas: FrameIcon, work: LaptopIcon, assets: FoldersIcon, featured: StackStarIcon, grid: GridViewIcon, layers: Layers01Icon,
  copy: Copy01Icon, grip: DragDropVerticalIcon, heart: FavouriteIcon, star: StarIcon, music: MusicNote01Icon, text: TextAlignLeftIcon, phone: SmartPhone01Icon,
  test: TestTube01Icon, bug: Bug01Icon, code: SourceCodeIcon, video: Video01Icon, book: BookOpen01Icon, rocket: Rocket01Icon, shop: ShoppingBag01Icon, data: Analytics01Icon,
  megaphone: Megaphone01Icon, briefcase: Briefcase01Icon, idea: Idea01Icon, shield: Shield01Icon, lock: SquareLock02Icon, unlock: SquareUnlock02Icon, share: Share03Icon, key: Key01Icon, pin: PinIcon, goal: Target02Icon,
  image: Image01Icon, imageUpload: ImageUpload01Icon, generated: AiImageIcon, makeText: AiContentGenerator02Icon, makeImage: AiImage01Icon, makeVideo: AiVideo01Icon, hd: AiHdResolutionIcon, convert: ArrowDataTransferHorizontalIcon,
  words: TextIcon, frame: DashedLine02Icon, ungroup: UngroupItemsIcon, duplicate: CopyPlusIcon, app: DashboardSquare01Icon, note: Note01Icon, cursor: Cursor01Icon, hand: Hold03Icon, redo: ArrowTurnForwardIcon, magnet: MagnetIcon, bend: BendToolIcon, tidy: HierarchySquare02Icon,
  minus: MinusSignIcon, fit: ArrowShrink02Icon, scissors: ScissorIcon, trash: Delete02Icon, h1: Heading01Icon, h2: Heading02Icon, h3: Heading03Icon, paragraph: ParagraphIcon, bold: TextBoldIcon, italic: TextItalicIcon,
  bullets: LeftToRightListBulletIcon, numbers: LeftToRightListNumberIcon, rule: SolidLine01Icon,
  crop: CropIcon, split: Grid3x3Icon, compare: SquareSplitHorizontalIcon,
  support: CustomerService01Icon, command: CommandIcon, legal: LegalDocument01Icon, mail: Mail01Icon,
  sound: VolumeHighIcon, soundOff: VolumeMute02Icon,
}

/** Use 20px alone, 16px alongside text, and 14px for carets and markers. */
export const Icon = forwardRef(function Icon({ name, size = 20, emphasis, ...props }, ref) {
  return <HugeiconsIcon ref={ref} aria-hidden="true" icon={glyphs[name]} size={size}
    color="currentColor" absoluteStrokeWidth strokeWidth={emphasis ? 2 : 1.5} {...props} />
})
