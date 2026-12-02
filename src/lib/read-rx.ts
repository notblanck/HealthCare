import { generateText, Output, type LanguageModel } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { z } from "zod";

/**
 * OCR for photos of paper prescriptions — transcription ONLY (PRD guardrail 6,
 * plan decision Q1a). The vision model returns the lines exactly as written,
 * with unreadable characters replaced by [?]. It does not expand shorthand,
 * name drugs, compute doses or read diagnoses: all meaning comes from the
 * reviewed dictionaries via src/lib/rx/decode.ts.
 *
 * With a Gemini API key it calls Google directly, trying a few Flash models in
 * order (free-tier capacity varies by model and hour); otherwise it goes
 * through Vercel AI Gateway (OIDC on Vercel, or AI_GATEWAY_API_KEY).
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

export const Transcription = z.object({
  readable: z.boolean().describe("False if the image is not a prescription or nothing can be read"),
  lines: z.array(z.string()).describe("Every line of text, top to bottom, exactly as written"),
});
export type Transcription = z.infer<typeof Transcription>;

const SYSTEM = [
  "You are an OCR engine for doctors' prescriptions. Transcribe the text exactly as written, line by line, top to bottom.",
  "Rules:",
  "- Copy characters as they appear, including abbreviations (Tab, Cap, Syp, OD, BD, TDS, HS, SOS, A/F, B/F, AC, PC, x30d, 1-0-1) and numbers.",
  "- Do NOT expand, correct, translate, interpret or complete anything. Do not add drug names, doses or durations that are not written.",
  "- Replace any character or word you cannot read with [?]. A line you cannot read at all becomes [?].",
  "- Keep one medicine per line when the prescription does; keep the Dx / diagnosis line as written.",
  "- If the image is not a prescription, set readable=false and lines=[].",
].join("\n");

const MAX_LINES = 60;
const MAX_LINE = 200;

export async function transcribePrescription(mediaType: string, base64: string): Promise<Transcription & { model: string }> {
  let last: unknown;
  for (const c of candidates()) {
    try {
      const { output } = await generateText({
        model: c.model,
        output: Output.object({ schema: Transcription }),
        temperature: 0,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(25_000),
        system: SYSTEM,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Transcribe this prescription." },
              { type: "file", mediaType, data: base64 },
            ],
          },
        ],
      });
      const lines = output.lines.map((l) => l.replace(/\s+/g, " ").trim().slice(0, MAX_LINE)).filter(Boolean).slice(0, MAX_LINES);
      return { readable: output.readable && lines.length > 0, lines, model: c.id };
    } catch (e) {
      last = e;
      console.warn(`transcribePrescription: ${c.id} failed`, e instanceof Error ? e.message.slice(0, 160) : e);
    }
  }
  throw last;
}
