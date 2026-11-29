import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MenuIcon } from './MenuIcon';

/** A "More" button holding the less used actions. Closes after a choice, a click outside or Escape. */
export function MoreMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div className="more-menu" ref={box}>
      <button type="button" className="with-icon" aria-expanded={open} onClick={() => setOpen(!open)}><MenuIcon name="more" />More</button>
      {open && <div className="more-panel" onClick={(e) => (e.target as HTMLElement).closest('button') && setOpen(false)}>{children}</div>}
    </div>
  );
}
