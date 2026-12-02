/** Text size and read-aloud speed: per phone, in cookies. */
export const TEXT_SIZES = { normal: "112.5%", large: "125%", larger: "140%" } as const;
export type TextSize = keyof typeof TEXT_SIZES;
export type VoiceRate = "normal" | "slow";
export const VOICE_RATE: Record<VoiceRate, number> = { normal: 0.9, slow: 0.7 };
