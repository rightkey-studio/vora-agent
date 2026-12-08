import { Dialog } from "radix-ui";
import { useNewsPortal } from "../../bridge";
import { IconArrowLeft, IconArrowRight, IconClose } from "../icons";

export interface LightboxImage {
  src: string;
  alt?: string | null;
}

/**
 * Pictures shown full size over the page. Radix keeps focus in the viewer, locks the page behind and
 * returns focus on close; Escape or a click outside the picture closes it (a media viewer, not a form
 * dialog, DESIGN §6.8) and the arrow keys move between pictures.
 */
export function Lightbox({ images, index, onIndex, onClose }: { images: LightboxImage[]; index: number | null; onIndex: (i: number) => void; onClose: () => void }) {
  const portal = useNewsPortal();
  const open = index !== null && !!images[index];
  const current = open ? images[index!]! : null;
  const many = images.length > 1;
  const step = (by: number) => {
    if (index !== null && many) onIndex((index + by + images.length) % images.length);
  };
  const nav = "absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20";
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal container={portal}>
        <Dialog.Overlay className="news-overlay fixed inset-0 z-[80] bg-black/85" />
        <Dialog.Content
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") step(1);
            else if (e.key === "ArrowLeft") step(-1);
            else return;
            e.preventDefault();
          }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
          className="news-overlay fixed inset-0 z-[81] grid cursor-zoom-out place-items-center p-4 outline-none sm:p-10"
        >
          <Dialog.Title className="sr-only">{many && index !== null ? `图片 ${index + 1} / ${images.length}` : "图片"}</Dialog.Title>
          {current && (
            <img key={current.src} src={current.src} decoding="async" alt={current.alt ?? ""} onClick={onClose} className="anim-zoom-in min-h-0 min-w-0 max-h-[calc(100dvh-5rem)] max-w-full rounded-control object-contain" />
          )}
          <Dialog.Close aria-label="关闭" className="absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20">
            <IconClose size={18} />
          </Dialog.Close>
          {many && index !== null && (
            <>
              <button type="button" aria-label="上一张" onClick={() => step(-1)} className={`${nav} left-3 sm:left-5`}>
                <IconArrowLeft size={18} />
              </button>
              <button type="button" aria-label="下一张" onClick={() => step(1)} className={`${nav} right-3 sm:right-5`}>
                <IconArrowRight size={18} />
              </button>
              <span className="num pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/40 px-2.5 py-0.5 text-[12px] text-white/85">
                {index + 1} / {images.length}
              </span>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
