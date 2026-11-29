import { useEffect, useState } from 'react';

/** Says so when the device has no internet, because nothing can be saved then. */
export function Offline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const check = () => setOnline(navigator.onLine);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, []);
  return online ? null : <p className="card error" role="alert">You are offline. Changes cannot be saved until the internet is back.</p>;
}
