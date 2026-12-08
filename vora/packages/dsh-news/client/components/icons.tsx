// The plugin's icons, all from Hugeicons at one stroke width (DESIGN.md §6.10). Decorative by default;
// pass aria-label to name one that stands alone.
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  ArrowDown01Icon, ArrowLeft02Icon, ArrowRight01Icon, ArrowRight02Icon, ArrowUp02Icon, ArrowUpRight01Icon, Bookmark02Icon,
  ChartDecreaseIcon, ChartHistogramIcon, ChartIncreaseIcon, Clock01Icon, ComputerIcon, Copy01Icon, Cancel01Icon,
  DashboardSquare02Icon, Download01Icon, FavouriteIcon, FireIcon, FlashIcon, GridViewIcon, Image01Icon, InformationCircleIcon,
  LeftToRightListBulletIcon, LinkSquare02Icon, Menu01Icon, Message01Icon, MinusSignIcon, Moon02Icon, News01Icon, PlugSocketIcon,
  Search01Icon, Share08Icon, Sun03Icon, Tick02Icon, UserGroupIcon, WorkHistoryIcon,
} from "@hugeicons/core-free-icons";
import type { SVGProps } from "react";

type P = Omit<SVGProps<SVGSVGElement>, "ref"> & { size?: number };

function icon(shape: IconSvgElement) {
  return function NewsIcon({ size = 18, strokeWidth, ...rest }: P) {
    const named = rest["aria-label"] !== undefined;
    return <HugeiconsIcon icon={shape} size={size} strokeWidth={Number(strokeWidth ?? 1.8)} aria-hidden={named ? undefined : true} role={named ? "img" : undefined} {...(rest as object)} />;
  };
}

export const IconBolt = icon(FlashIcon);
export const IconHeart = icon(FavouriteIcon);
export const IconApps = icon(DashboardSquare02Icon);
export const IconUsers = icon(UserGroupIcon);
export const IconDoc = icon(News01Icon);
export const IconList = icon(LeftToRightListBulletIcon);
export const IconFlame = icon(FireIcon);
export const IconGrid = icon(GridViewIcon);
const Bookmark = icon(Bookmark02Icon);
/** Filled while the item is starred: the outline's own shape takes the stroke colour. */
export const IconBookmark = ({ filled, className = "", ...rest }: P & { filled?: boolean }) => (
  <Bookmark {...rest} className={`${filled ? "[&_path]:fill-current" : ""} ${className}`} />
);
export const IconChart = icon(ChartHistogramIcon);
export const IconClock = icon(Clock01Icon);
export const IconPlug = icon(PlugSocketIcon);
export const IconInfo = icon(InformationCircleIcon);
export const IconHistory = icon(WorkHistoryIcon);
export const IconMessage = icon(Message01Icon);
export const IconSearch = icon(Search01Icon);
export const IconSun = icon(Sun03Icon);
export const IconMoon = icon(Moon02Icon);
export const IconMonitor = icon(ComputerIcon);
export const IconArrowLeft = icon(ArrowLeft02Icon);
export const IconArrowRight = icon(ArrowRight02Icon);
export const IconArrowUpRight = icon(ArrowUpRight01Icon);
export const IconChevronDown = icon(ArrowDown01Icon);
export const IconChevronRight = icon(ArrowRight01Icon);
export const IconExternal = icon(LinkSquare02Icon);
export const IconDownload = icon(Download01Icon);
export const IconImage = icon(Image01Icon);
export const IconShare = icon(Share08Icon);
export const IconMenu = icon(Menu01Icon);
export const IconClose = icon(Cancel01Icon);
export const IconArrowUp = icon(ArrowUp02Icon);
export const IconTrendUp = icon(ChartIncreaseIcon);
export const IconTrendDown = icon(ChartDecreaseIcon);
export const IconMinus = icon(MinusSignIcon);
export const IconCheck = icon(Tick02Icon);
export const IconCopy = icon(Copy01Icon);
