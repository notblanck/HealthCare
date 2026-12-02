/**
 * Flags a medicine that matches a recorded allergy, including common
 * cross-reactive groups. A safety prompt for the doctor, not a full
 * drug-allergy database.
 */
const GROUPS: { allergy: RegExp; drugs: RegExp; why: string }[] = [
  { allergy: /penicillin|amoxi|ampi/i, drugs: /amoxicillin|ampicillin|penicillin|cloxacillin|piperacillin|clavulan/i, why: "penicillin group" },
  { allergy: /aspirin|nsaid/i, drugs: /aspirin|ibuprofen|diclofenac|aceclofenac|naproxen|mefenamic|ketorolac|etoricoxib/i, why: "aspirin / NSAID group" },
  { allergy: /sulfa|sulpha|sulphon|sulfon/i, drugs: /sulfamethoxazole|cotrimoxazole|sulfasalazine|sulfadiazine/i, why: "sulfa group" },
  { allergy: /cephal/i, drugs: /cef|ceph/i, why: "cephalosporin group" },
];

export function allergyClash(allergies: string[], medicine: string): string | null {
  for (const a of allergies) {
    if (!a.trim()) continue;
    if (medicine.toLowerCase().includes(a.trim().toLowerCase())) return `Allergy: ${a}`;
    const g = GROUPS.find((g) => g.allergy.test(a) && g.drugs.test(medicine));
    if (g) return `Allergy: ${a} (${g.why})`;
  }
  return null;
}
