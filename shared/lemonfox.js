export const LF_MODEL = "llama-70b-chat";
export const LF_CHAT_URL = "https://api.lemonfox.ai/v1/chat/completions";
export const LF_IMAGE_URL = "https://api.lemonfox.ai/v1/images/generations";
export const LF_TTS_URL = "https://api.lemonfox.ai/v1/audio/speech";
export const LF_STT_URL = "https://api.lemonfox.ai/v1/audio/transcriptions";

export const DURATION_LIMITS = {
  min: 2,
  max: 60,
};

export const SUPPORTED_TTS_LOCALES = [
  {
    code: "en",
    ttsLanguage: "en-us",
    sttLanguage: "english",
    label: "English (US)",
    flag: "US",
    defaultVoice: "sarah",
    suggestedVoices: ["sarah", "bella", "michael", "alloy", "aoede", "kore", "nova", "echo"],
  },
  {
    code: "gb",
    ttsLanguage: "en-gb",
    sttLanguage: "english",
    label: "English (UK)",
    flag: "UK",
    defaultVoice: "emma",
    suggestedVoices: ["emma", "fable", "george", "lewis"],
  },
  {
    code: "es",
    ttsLanguage: "es",
    sttLanguage: "spanish",
    label: "Spanish",
    flag: "ES",
    defaultVoice: "sofia",
    suggestedVoices: ["sofia", "pedro"],
  },
  {
    code: "fr",
    ttsLanguage: "fr",
    sttLanguage: "french",
    label: "French",
    flag: "FR",
    defaultVoice: "claire",
    suggestedVoices: ["claire", "remy"],
  },
  {
    code: "ja",
    ttsLanguage: "ja",
    sttLanguage: "japanese",
    label: "Japanese",
    flag: "JP",
    defaultVoice: "hana",
    suggestedVoices: ["hana", "naoki"],
  },
  {
    code: "zh",
    ttsLanguage: "zh",
    sttLanguage: "chinese",
    label: "Chinese",
    flag: "CN",
    defaultVoice: "xiaomei",
    suggestedVoices: ["xiaomei", "yunze"],
  },
  {
    code: "pt",
    ttsLanguage: "pt-br",
    sttLanguage: "portuguese",
    label: "Portuguese (BR)",
    flag: "BR",
    defaultVoice: "ana",
    suggestedVoices: ["ana", "rodrigo"],
  },
  {
    code: "hi",
    ttsLanguage: "hi",
    sttLanguage: "hindi",
    label: "Hindi",
    flag: "IN",
    defaultVoice: "priya",
    suggestedVoices: ["priya", "arjun"],
  },
  {
    code: "it",
    ttsLanguage: "it",
    sttLanguage: "italian",
    label: "Italian",
    flag: "IT",
    defaultVoice: "giulia",
    suggestedVoices: ["giulia", "marco"],
  },
];

export const DEFAULT_LANGUAGE_CODES = ["en", "es"];

export function getLocaleConfig(code) {
  return SUPPORTED_TTS_LOCALES.find((locale) => locale.code === code) || null;
}

export function isSupportedLanguageCode(code) {
  return Boolean(getLocaleConfig(code));
}

export function createDefaultVoices(languageCodes = DEFAULT_LANGUAGE_CODES) {
  const defaults = {};
  for (const code of languageCodes) {
    const locale = getLocaleConfig(code);
    if (locale) {
      defaults[code] = locale.defaultVoice;
    }
  }

  return defaults;
}

export function slugifyTitle(title) {
  return String(title || "video_factory")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_")
    .slice(0, 40) || "video_factory";
}

export function makeClientPreview(locale) {
  return `${locale.flag} ${locale.label}`;
}
