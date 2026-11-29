import JsBarcode from 'jsbarcode';
import { useEffect, useRef } from 'react';
import type { Item } from '../core/items';
import { amount } from './money';

function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, value, { format: 'CODE128', height: 40, width: 1.5, fontSize: 12, margin: 4 });
    } catch {
      // Codes with unusual characters cannot be drawn; the label still shows the text.
      ref.current.replaceChildren();
    }
  }, [value]);
  return <svg ref={ref} role="img" aria-label={`Barcode ${value}`} />;
}

export function Labels({ item, copies }: { item: Item; copies: number }) {
  return (
    <div className="labels">
      {Array.from({ length: copies }, (_, i) => (
        <div className="label" key={i}>
          <strong>{item.name}</strong>
          <Barcode value={item.sku} />
          <span>{item.sku}, {amount(item.price)}</span>
        </div>
      ))}
    </div>
  );
}
