import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Prints only its children (see the print rules in styles.css). */
export function Print({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  useEffect(() => {
    window.addEventListener('afterprint', onDone, { once: true });
    // Wait one frame so barcodes and images are drawn first.
    const timer = window.setTimeout(() => window.print(), 100);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', onDone);
    };
  }, [onDone]);
  return createPortal(<div className="print-area">{children}</div>, document.body);
}
