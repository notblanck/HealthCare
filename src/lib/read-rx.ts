import { generateText, Output, type LanguageModel } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { Reading, normaliseReading, type ExtractedRx } from "./extract";
import { istToday } from "./schedule";

/**
 * Which vision model reads photos. With a Gemini API key it calls Google
 * directly, trying a few Flash models in order (free-tier capacity varies by
 * model and hour); otherwise it goes through Vercel AI Gateway (OIDC on
 * Vercel, or AI_GATEWAY_API_KEY).
 */
const GEMINI_KEY = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
const GEMINI_MODELS = [process.env.SCRIPD_GEMINI_MODEL, "gemini-3-flash-preview", "gemini-3.5-flash", "gemini-3.1-flash-lite"].filter(
  (m, i, a): m is string => Boolean(m) && a.indexOf(m) === i,
);
const GATEWAY_MODEL = process.env.SCRIPD_VISION_MODEL ?? "anthropic/claude-sonnet-5.5";

export const visionConfigured = () => Boolean(GEMINI_KEY || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL);

function candidates(): { id: string; model: LanguageModel }[] {
  if (!GEMINI_KEY) return [{ id: GATEWAY_MODEL, model: GATEWAY_MODEL }];
  const google = createGoogleGenerativeAI({ apiKey: GEMINI_KEY });
  return GEMINI_MODELS.map((m) => ({ id: `google/${m}`, model: google(m) }));
}

const SYSTEM = (today: string) =>
  [
    "You read Indian doctors' prescriptions (printed or handwritten) and transcribe them exactly.",
    "Rules:",
    "- Transcribe only what is written. Never invent a medicine, dose or duration. If unsure, set uncertain=true and give your best reading.",
    "- Dose patterns like 1-0-1, 1-1-1, 0-0-1, ½-0-½ are morning-afternoon-night. 'OD' = once daily morning, 'BD' = 1-0-1, 'TDS' = 1-1-1, 'HS' = at night, 'SOS'/'PRN' = only when needed.",
    "- 'AC' or 'before food' = before; 'PC' or 'after food' = after.",
    "- Durations: 'x 5 days' = 5, '1 wk' = 7, '1 month' = 30. Continue / long-term = null.",
    "- Dates written DD/MM/YYYY are Indian day-first dates.",
    "- Brand names: keep the generic name if printed; otherwise write the brand as written.",
    `- Today is ${today} (India). Use it only to resolve 'review after N days' when the prescription date is missing.`,
    "- If the image is not a prescription, set readable=false and items=[].",
  ].join("\n");

/**
 * Reads a photo of a paper prescription with the vision model above and
 * returns the structured reading; callers decide what to do with it.
 * Nothing is stored here.
 */
export async function readPrescription(mediaType: string, base64: string): Promise<ExtractedRx & { model: string }> {
  let last: unknown;
  for (const c of candidates()) {
    try {
      const { output } = await generateText({
        model: c.model,
        output: Output.object({ schema: Reading }),
        temperature: 0,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(25_000),
        system: SYSTEM(istToday()),
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Read this prescription." },
              { type: "file", mediaType, data: base64 },
            ],
          },
        ],
      });
      return { ...normaliseReading(output), model: c.id };
    } catch (e) {
      last = e;
      console.warn(`readPrescription: ${c.id} failed`, e instanceof Error ? e.message.slice(0, 160) : e);
    }
  }
  throw last;
}
