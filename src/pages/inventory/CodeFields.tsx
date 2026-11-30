/** Code type and number, as in "J08-12", or a code typed by hand. */
export function CodeFields({ types, type, number, code, onType, onNumber, onCode }: {
  types: string[];
  /** Empty means the code is typed by hand. */
  type: string;
  number: string;
  code: string;
  onType: (type: string) => void;
  onNumber: (number: string) => void;
  onCode: (code: string) => void;
}) {
  return (
    <>
      {types.length > 0 && (
        <label>
          Code type
          <select value={type} onChange={(e) => onType(e.target.value)}>
            {types.map((t) => <option key={t}>{t}</option>)}
            <option value="">Type my own</option>
          </select>
        </label>
      )}
      {type ? (
        <label>Number<input type="number" min="1" step="1" inputMode="numeric" required value={number} onChange={(e) => onNumber(e.target.value)} /></label>
      ) : (
        <label>Item code<input value={code} placeholder="Filled in if left empty" onChange={(e) => onCode(e.target.value)} /></label>
      )}
    </>
  );
}
