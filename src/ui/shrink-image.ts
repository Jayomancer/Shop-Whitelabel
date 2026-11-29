const LIMIT = 400 * 1024;

/** Checks the first bytes, so a renamed file is not accepted. */
async function isPicture(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const webp = String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP';
  return jpg || png || webp;
}

/** Redraws a photo as a small JPEG, which also removes anything hidden inside the file. */
export async function shrinkImage(file: File): Promise<string> {
  if (file.size > 10 * 1024 * 1024 || !(await isPicture(file))) throw new Error('Use JPG, PNG or WebP photos up to 10 MB each.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('One of the photos could not be opened.');
  });
  const scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    // Base64 text is about a third longer than the picture itself.
    if (url.length * 0.75 <= LIMIT) return url;
  }
  throw new Error('One photo is too detailed. Please use a smaller one.');
}

const LONGEST = 1600;

/**
 * Makes a product photo smaller before it is uploaded. Moving pictures are left alone,
 * and the original is kept whenever redrawing would not make it smaller.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} could not be opened.`);
  });
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // WebP keeps see-through backgrounds.
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
  const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
  return small && small.size < file.size ? small : file;
}
