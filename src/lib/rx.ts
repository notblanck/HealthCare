/** Prescription codes: 8 characters, no 0/O/1/I, shown as two groups of four. */
export const RX_CODE_RE = /^[2-9A-HJ-NP-Z]{8}$/;

export function normaliseRxCode(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/[\s-]/g, "");
  return RX_CODE_RE.test(s) ? s : null;
}

export const formatRxCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** The URL printed in the slip's QR. Any phone camera opens it; the app's scanner reads the code from it. */
export const rxUrl = (origin: string, code: string) => `${origin.replace(/\/$/, "")}/rx/${code}`;

/** Accepts a scanned QR (a Scripd URL) or a typed code. */
export function rxCodeFromScan(text: string): string | null {
  const m = /\/rx\/([A-Za-z0-9-]{8,9})(?:[/?#]|$)/.exec(text.trim());
  return normaliseRxCode(m ? m[1] : text);
}
