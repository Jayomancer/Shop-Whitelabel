import { useEffect, useState } from 'react';
import { readReferral, refCode } from '../core/referrals';
import { referralLink } from '../data/store';

const KEY = 'shop_referral';

function saved() {
  try {
    return readReferral(localStorage.getItem(KEY), Date.now());
  } catch {
    return null;
  }
}
function keep(value: string | null) {
  try {
    if (value === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch {
    /* private browsing: the referral is not remembered */
  }
}

/** The code sent with an order, if the visitor came through a link in the last 30 days. */
export const referralCode = () => saved()?.code ?? '';

/** Remembers the link a visitor used (the newest one wins) and returns that referrer's picks. */
export function useReferral(enabled: boolean) {
  const [referrer, setReferrer] = useState<{ name: string; skus: string[] } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const fresh = refCode(new URLSearchParams(location.search).get('ref'));
    const code = fresh || saved()?.code;
    if (!code) return;
    let current = true;
    referralLink(code).then(
      (found) => {
        // An old saved code that no longer works is forgotten; a bad new link keeps the old one.
        if (!found) {
          if (!fresh) keep(null);
          return;
        }
        // Visiting again without the link does not restart the 30 days.
        if (fresh) keep(JSON.stringify({ code, name: found.name, ts: Date.now() }));
        if (current) setReferrer(found);
      },
      () => undefined,
    );
    return () => void (current = false);
  }, [enabled]);
  return referrer;
}
