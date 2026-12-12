import { z } from "zod";
import { createDefaultVoices, DEFAULT_LANGUAGE_CODES, DURATION_LIMITS, getLocaleConfig } from "./lemonfox.js";

const SceneSchema = z
  .object({
    id: z.coerce.number().int().positive().optional(),
    text: z.string().optional().default(""),
    prompt: z.string().optional().default(""),
    duration: z.coerce.number().optional().default(8),
    speaker: z.string().optional(),
    locale: z.string().optional(),
    bgm: z.string().optional(),
    trailer: z.boolean().optional(),
  })
  .passthrough();

const StorySchema = z
  .object({
    title: z.string().trim().min(1, "Title is required."),
    scenes: z.array(SceneSchema).min(1, "Add at least one scene."),
  })
  .passthrough();

const SettingsSchema = z
  .object({
    languages: z.array(z.string().trim()).min(1, "Select at least one output language."),
    voices: z.record(z.string()).optional().default({}),
    ttsFormat: z.enum(["mp3", "ogg", "wav"]).default("mp3"),
    ttsSpeed: z.coerce.number().min(0.5).max(2).default(1),
    bgmVolume: z.coerce.number().min(0).max(1).default(0.2),
    bgmPath: z.string().optional().default(""),
  })
  .passthrough();

const PayloadSchema = z.object({
  story: StorySchema,
  settings: SettingsSchema,
});

const PromptCheckPayloadSchema = PayloadSchema.extend({
  mode: z.enum(["static", "live", "both"]).default("both"),
});

export function parseStoryInput(value) {
  const story = StorySchema.parse(value);

  return {
    ...story,
    title: story.title.trim(),
    scenes: story.scenes.map((scene, index) => ({
      ...scene,
      id: Number.isInteger(scene.id) ? scene.id : index + 1,
      text: String(scene.text || ""),
      prompt: String(scene.prompt || ""),
      duration: Number.isFinite(scene.duration) ? Number(scene.duration) : 8,
    })),
  };
}

export function parsePipelineSettings(value) {
  const settings = SettingsSchema.parse(value);
  const requestedLanguages = [...new Set(settings.languages.map((code) => code.trim()).filter(Boolean))];
  const supportedLanguages = requestedLanguages.filter((code) => getLocaleConfig(code));
  const voiceDefaults = createDefaultVoices(supportedLanguages.length ? supportedLanguages : DEFAULT_LANGUAGE_CODES);

  return {
    ...settings,
    requestedLanguages,
    supportedLanguages,
    unsupportedLanguages: requestedLanguages.filter((code) => !getLocaleConfig(code)),
    voices: { ...voiceDefaults, ...settings.voices },
    bgmPath: settings.bgmPath.trim(),
  };
}

export function parsePipelinePayload(value) {
  const parsed = PayloadSchema.parse(value);

  return {
    story: parseStoryInput(parsed.story),
    settings: parsePipelineSettings(parsed.settings),
  };
}

export function parsePromptCheckPayload(value) {
  const parsed = PromptCheckPayloadSchema.parse(value);

  return {
    ...parsePipelinePayload(parsed),
    mode: parsed.mode,
  };
}

export function summarizeSceneValidation(scene) {
  const issues = [];

  if (!scene.text.trim()) {
    issues.push({ level: "error", text: "Narration text is required." });
  }

  if (!scene.prompt.trim()) {
    issues.push({ level: "error", text: "Image prompt is required." });
  } else if (scene.prompt.trim().split(/\s+/).length < 5) {
    issues.push({ level: "warning", text: "Prompt is very short. Add more visual detail for SDXL." });
  }

  if (scene.duration < DURATION_LIMITS.min || scene.duration > DURATION_LIMITS.max) {
    issues.push({
      level: "error",
      text: `Duration must stay between ${DURATION_LIMITS.min} and ${DURATION_LIMITS.max} seconds.`,
    });
  }

  return issues;
}
