/**
 * Try the paper-prescription reader on an image file, outside the app.
 *   vercel env pull            # provides VERCEL_OIDC_TOKEN (or set AI_GATEWAY_API_KEY)
 *   npx tsx --env-file=.env.local scripts/read-rx.mts photo.jpg
 */
import { readFileSync } from "node:fs";
import { transcribePrescription as readPrescription } from "../src/lib/read-rx.ts";

const file = process.argv[2];
if (!file) throw new Error("usage: read-rx.mts <image>");
const type = file.endsWith(".png") ? "image/png" : "image/jpeg";
const t = Date.now();
const rx = await readPrescription(type, readFileSync(file).toString("base64"));
console.log(JSON.stringify({ ms: Date.now() - t, ...rx }, null, 2));
