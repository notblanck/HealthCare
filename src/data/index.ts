/**
 * Typed access to data/. Each file is parsed against its schema once, when
 * first imported, so a malformed file fails loudly instead of rendering
 * half-right content. (scripts/check-data.mts already blocks bad data at
 * build time; this is the runtime backstop.)
 */
import schemesJson from "../../data/thiruvallur/schemes.json";
import facilitiesJson from "../../data/thiruvallur/facilities.json";
import schedulesJson from "../../data/thiruvallur/schedules.json";
import vitalRulesJson from "../../data/thiruvallur/vital-rules.json";
import dangerJson from "../../data/thiruvallur/danger-signs.json";
import drugsJson from "../../data/thiruvallur/drugs.json";
import shorthandJson from "../../data/rx-shorthand.json";
import dxJson from "../../data/dx-abbreviations.json";
import conditionMapJson from "../../data/condition-map.json";
import featuresJson from "../../data/features.json";
import {
  ConditionMapFile,
  DangerSignsFile,
  DrugsFile,
  DxFile,
  FacilitiesFile,
  FeaturesFile,
  SchedulesFile,
  SchemesFile,
  ShorthandFile,
  VitalRulesFile,
} from "./schemas";

export const schemes = SchemesFile.parse(schemesJson);
export const facilities = FacilitiesFile.parse(facilitiesJson);
export const schedules = SchedulesFile.parse(schedulesJson);
export const vitalRules = VitalRulesFile.parse(vitalRulesJson);
export const dangerSigns = DangerSignsFile.parse(dangerJson);
export const drugs = DrugsFile.parse(drugsJson);
export const shorthand = ShorthandFile.parse(shorthandJson);
export const dxAbbreviations = DxFile.parse(dxJson);
export const conditionMap = ConditionMapFile.parse(conditionMapJson);
export const features = FeaturesFile.parse(featuresJson);

export type Status = "verified" | "needs_verification";

/** A demo build shows "Being checked" on unverified content; a production build refuses to build with any. */
export const DEMO_BUILD = (process.env.NEXT_PUBLIC_SCRIPD_BUILD ?? "demo") !== "production";

export const facilityById = (id: string) => facilities.facilities.find((f) => f.id === id) ?? null;
