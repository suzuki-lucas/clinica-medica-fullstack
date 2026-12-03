import { useEffect, useState } from 'react';

// '2026-12-10' -> '10/12/2026'
function isoToBR(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// '10/12/2026' -> '2026-12-10' (ou '' se incompleta/inválida, ex.: 31/02/2026)
function brToIso(br) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  if (!m) return '';
  const [, d, mo, y] = m;
  const date = new Date(Date.UTC(+y, +mo - 1, +d));
  const valid =
    date.getUTCFullYear() === +y && date.getUTCMonth() === +mo - 1 && date.getUTCDate() === +d;
  return valid ? `${y}-${mo}-${d}` : '';
}

function mask(raw) {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length > 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

// value e onChange usam 'YYYY-MM-DD' (onChange recebe a string, não o evento)
export default function DateInput({ value, onChange, ...rest }) {
  const [text, setText] = useState(isoToBR(value));

  // sincroniza quando o valor externo muda (editar registro, limpar formulário)
  useEffect(() => {
    if (brToIso(text) !== (value || '')) setText(isoToBR(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      placeholder="DD/MM/AAAA"
      maxLength={10}
      value={text}
      onChange={(e) => {
        const masked = mask(e.target.value);
        setText(masked);
        onChange(brToIso(masked));
      }}
    />
  );
}