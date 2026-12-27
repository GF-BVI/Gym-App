import { useEffect, useRef, useState, type ReactNode } from 'react';

export const fmtDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const fmtTime = (secs: number) => {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
};

/** Reads "42,5" and "42.5" alike. */
export const toNumber = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
};

export function NumField({ label, value, onChange, unit, hideLabel, max = 9999, whole }: {
  label: string; value?: number; onChange: (n: number | undefined) => void; unit?: string; hideLabel?: boolean; max?: number; whole?: boolean;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const own = useRef(value);
  useEffect(() => {
    if (value !== own.current) { own.current = value; setText(value === undefined ? '' : String(value)); }
  }, [value]);
  return (
    <label className="field">
      <span className={hideLabel ? 'sr' : undefined}>{label}</span>
      <span className="input">
        <input
          inputMode={whole ? 'numeric' : 'decimal'} value={text} onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setText(e.target.value);
            let n = toNumber(e.target.value);
            if (n !== undefined) { n = Math.min(max, n); if (whole) n = Math.round(n); }
            own.current = n;
            onChange(n);
          }}
          onBlur={() => setText(own.current === undefined ? '' : String(own.current))}
        />
        {unit && <i>{unit}</i>}
      </span>
    </label>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div>
        {options.map(([v, name]) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function MultiChoice<T extends string>({ label, values, options, onChange }: {
  label: string; values: T[]; options: [T, string][]; onChange: (v: T[]) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div>
        {options.map(([v, name]) => {
          const on = values.includes(v);
          return <button type="button" key={v} aria-pressed={on} onClick={() => onChange(on ? values.filter((o) => o !== v) : [...values, v])}>{name}</button>;
        })}
      </div>
    </fieldset>
  );
}

/** Asks for a second tap instead of opening a dialog. */
export function ConfirmButton({ children, ask, onConfirm, className = 'link' }: { children: ReactNode; ask: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return <button type="button" className={`${className}${armed ? ' danger' : ''}`} onClick={() => (armed ? onConfirm() : setArmed(true))}>{armed ? ask : children}</button>;
}

export function Band({ tone, title, children, back }: { tone: string; title: string; children?: ReactNode; back?: string }) {
  return (
    <header className={`band ${tone}`}>
      {back && <a className="back" href={back}>Back</a>}
      <h1>{title}</h1>
      {children}
    </header>
  );
}

/** Wording of the 0 to 10 session effort scale (modified CR-10). */
const EFFORTS = ['Rest', 'Very, very easy', 'Easy', 'Moderate', 'Somewhat hard', 'Hard', '', 'Very hard', '', '', 'Maximal'];

export function EffortField({ value, onChange, label = 'How hard was the whole session?' }: { value?: number; onChange: (n: number | undefined) => void; label?: string }) {
  return (
    <label className="field"><span>{label}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}>
        <option value="">Rate it from 0 to 10</option>
        {EFFORTS.map((w, n) => <option key={n} value={n}>{n}{w && `, ${w.toLowerCase()}`}</option>)}
      </select>
    </label>
  );
}

export function PainField({ value, onChange, options, label = 'Any pain?' }: { value?: string; onChange: (v: string | undefined) => void; options: string[]; label?: string }) {
  return (
    <label className="field"><span>{label}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}><option value="">No pain</option>{options.map((o) => <option key={o}>{o}</option>)}</select>
    </label>
  );
}
