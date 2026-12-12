import { getLocaleConfig } from "../../shared/lemonfox.js";

function buildTranslationShape(languageCodes) {
  return languageCodes
    .filter((code) => code !== "en")
    .map((code) => {
      const locale = getLocaleConfig(code);
      return `"${code}":"<${locale?.label || code} translation>"`;
    })
    .join(",");
}

export function buildEnhanceMessages({ story, supportedLanguages }) {
  const translationShape = buildTranslationShape(supportedLanguages);
  const scenes = story.scenes.map((scene) => ({
    id: scene.id,
    text: scene.text,
    prompt: scene.prompt,
    duration: scene.duration,
    speaker: scene.speaker || null,
    locale: scene.locale || null,
    bgm: scene.bgm || null,
    trailer: Boolean(scene.trailer),
  }));

  const system = [
    "You are an expert documentary scriptwriter and SDXL prompt engineer.",
    "Rewrite each source scene into cinematic English using 2-3 sentences.",
    'Create an "image_prompt" that is concrete, visual, and ends with "cinematic photorealistic".',
    "Translate naturally into every requested output language.",
    "Return only valid JSON and no markdown.",
    `JSON shape: {"scenes":[{"id":<n>,"en":"<rewritten>","image_prompt":"<sdxl>"${
      translationShape ? `,${translationShape}` : ""
    },"duration":<seconds>}]}`
  ].join(" ");

  const user = [
    `Title: "${story.title}"`,
    `Requested output languages: ${supportedLanguages.join(", ") || "en"}`,
    "Scenes:",
    JSON.stringify(scenes, null, 2),
  ].join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export function buildChatSmokeMessages({ story, supportedLanguages }) {
  const sampleStory = {
    title: story.title,
    scenes: story.scenes.slice(0, 1).map((scene) => ({
      id: scene.id,
      text: scene.text,
      prompt: scene.prompt,
      duration: scene.duration,
    })),
  };

  return buildEnhanceMessages({
    story: sampleStory,
    supportedLanguages,
  });
}
