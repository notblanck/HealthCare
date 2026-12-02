import "server-only";
import QRCode from "qrcode";

/** The only thing on a member's QR: an opaque random token. No name, phone, Aadhaar or diagnosis (guardrail 13). */
export const memberQrText = (token: string) => `SCRIPD:M:${token}`;

export async function memberQrSvg(token: string) {
  return QRCode.toString(memberQrText(token), { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}
