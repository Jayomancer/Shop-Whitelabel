import { useState } from 'react';

/** Item picture, with the first letter of the name when there is no working image. */
export function Thumb({ src, name }: { src: string; name: string }) {
  const [broken, setBroken] = useState('');
  return (
    <span className="thumb" aria-hidden="true">
      {src && broken !== src ? <img src={src} alt="" loading="lazy" onError={() => setBroken(src)} /> : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
