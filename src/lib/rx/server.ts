import "server-only";
import { conditionMap, drugs, dxAbbreviations, shorthand } from "@/data";
import { createDecoder, type Decoded } from "./decode";

export const DICT = { drugs, shorthand, dx: dxAbbreviations, conditionMap };

/** The decoder with the reviewed dictionaries from data/. */
export const decodePrescription: (text: string) => Decoded = createDecoder(DICT);

/** Bumped when the decoding rules change, and stored with each saved prescription. */
export const DECODER_VERSION = "1";
