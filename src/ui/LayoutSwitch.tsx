import { MenuIcon } from './MenuIcon';

/** Switches a list of items between picture cards and a table. */
export function LayoutSwitch({ table, tableTitle, onChange }: { table: boolean; tableTitle?: string; onChange: (table: boolean) => void }) {
  return (
    <div className="segmented layout" role="group" aria-label="Layout">
      <button type="button" className="with-icon" aria-pressed={!table} onClick={() => onChange(false)}><MenuIcon name="grid" />Cards</button>
      <button type="button" className="with-icon" aria-pressed={table} title={tableTitle} onClick={() => onChange(true)}><MenuIcon name="table" />Table</button>
    </div>
  );
}
