/** Indian languages Rookie can read, speak and listen in, through Sarvam. English and Hinglish need no translation. */
export const TONGUES = [
  { code: "hi-IN", name: "हिन्दी", en: "Hindi" },
  { code: "bn-IN", name: "বাংলা", en: "Bengali" },
  { code: "ta-IN", name: "தமிழ்", en: "Tamil" },
  { code: "te-IN", name: "తెలుగు", en: "Telugu" },
  { code: "mr-IN", name: "मराठी", en: "Marathi" },
  { code: "kn-IN", name: "ಕನ್ನಡ", en: "Kannada" },
  { code: "ml-IN", name: "മലയാളം", en: "Malayalam" },
  { code: "gu-IN", name: "ગુજરાતી", en: "Gujarati" },
  { code: "pa-IN", name: "ਪੰਜਾਬੀ", en: "Punjabi" },
  { code: "od-IN", name: "ଓଡ଼ିଆ", en: "Odia" },
] as const;
export type Tongue = (typeof TONGUES)[number]["code"];
export type VoiceLang = Tongue | "en-IN";
export const tongueName = (t?: Tongue) => TONGUES.find((x) => x.code === t)?.name;
