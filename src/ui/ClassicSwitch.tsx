import { classicAddress } from '../core/classic';

/** "New view / Classic view" switch. Classic opens the same screen in the shop's original app. */
export function ClassicSwitch({ classicUrl, path }: { classicUrl?: string; path: string }) {
  const address = classicAddress(classicUrl, path);
  if (!address) return null;
  return (
    <div className="segmented layout classic-switch" role="group" aria-label="View">
      <button type="button" aria-pressed="true">New view</button>
      <button type="button" aria-pressed="false" onClick={() => window.location.assign(address)}>Classic view</button>
    </div>
  );
}
