import shop from '@shop';
import { invoiceFileName, layoutInvoice, PAGE_WIDTH } from '../core/invoice-layout';
import { jpegToPdf } from '../core/pdf';
import { today, type Invoice } from '../core/sales';
import type { ReceiptInfo } from '../data/settings';
import { downloadFile } from './download';
import { amount } from './money';
import { showDate } from '../core/dates';

const SCALE = 2;
const LOGO = 96;
const font = (size: number, bold: boolean) => `${bold ? '700 ' : ''}${size}px system-ui, sans-serif`;

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = shop.logo;
  });
}

/** Draws the invoice as a picture and saves it as a JPG or a one-page PDF. */
export async function saveInvoiceFile(invoice: Invoice, info: ReceiptInfo | null, kind: 'jpg' | 'pdf'): Promise<void> {
  const canvas = document.createElement('canvas');
  const draw = canvas.getContext('2d');
  if (!draw) throw new Error('This browser cannot make the file. Use Print instead.');
  const logo = await loadLogo();
  const { marks, height } = layoutInvoice({
    invoice,
    info,
    shopName: shop.name,
    date: showDate(invoice.date),
    amount,
    top: logo ? LOGO : 0,
    measure: (text, size, bold) => {
      draw.font = font(size, bold);
      return draw.measureText(text).width;
    },
  });
  canvas.width = PAGE_WIDTH * SCALE;
  canvas.height = height * SCALE;
  draw.scale(SCALE, SCALE);
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, PAGE_WIDTH, height);
  if (logo) {
    const ratio = Math.min(LOGO / logo.width, LOGO / logo.height) || 1;
    draw.drawImage(logo, (PAGE_WIDTH - logo.width * ratio) / 2, 24, logo.width * ratio, logo.height * ratio);
  }
  for (const mark of marks) {
    if (mark.kind === 'rule') {
      draw.fillStyle = '#ccc';
      draw.fillRect(32, mark.y, PAGE_WIDTH - 64, 1);
      continue;
    }
    draw.fillStyle = '#111';
    draw.font = font(mark.size, mark.bold);
    draw.textAlign = mark.align;
    draw.fillText(mark.text, mark.x, mark.y);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!blob) throw new Error('Could not make the file. Use Print instead.');
  const name = `${invoiceFileName(today(), invoice.customerName, invoice.invoiceNo)}.${kind}`;
  if (kind === 'jpg') return share(name, blob);
  const bytes = jpegToPdf(new Uint8Array(await blob.arrayBuffer()), canvas.width, canvas.height, PAGE_WIDTH * 0.75);
  return share(name, new Blob([bytes as BlobPart], { type: 'application/pdf' }));
}

/** Phones get the share sheet (save or send); computers download the file. */
async function share(name: string, blob: Blob): Promise<void> {
  const file = new File([blob], name, { type: blob.type });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  downloadFile(name, blob);
}
