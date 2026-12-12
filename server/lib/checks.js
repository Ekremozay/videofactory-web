import { DURATION_LIMITS, getLocaleConfig } from "../../shared/lemonfox.js";
import { summarizeSceneValidation } from "../../shared/schema.js";
import { callChat, callImagePreview, extractAssistantContent, extractJsonObject } from "./lemonfox.js";
import { buildChatSmokeMessages } from "./prompts.js";

const STATUS_ORDER = {
  ok: 1,
  warning: 2,
  error: 3,
};

function levelToStatus(level) {
  if (level === "error") {
    return "error";
  }

  if (level === "warning") {
    return "warning";
  }

  return "ok";
}

export function mergeStatus(...statuses) {
  return statuses.reduce((current, next) => {
    return STATUS_ORDER[next] > STATUS_ORDER[current] ? next : current;
  }, "ok");
}

function summarizeMessages(messages, fallback = "Static validation passed.") {
  if (!messages.length) {
    return [{ level: "ok", text: fallback }];
  }

  return messages;
}

export function runStaticChecks({ story, settings }) {
  const globalMessages = [];

  if (!settings.supportedLanguages.length) {
    globalMessages.push({
      level: "error",
      text: "Select at least one LemonFox-supported TTS locale before exporting or running live checks.",
    });
  }

  if (settings.unsupportedLanguages.length) {
    globalMessages.push({
      level: "error",
      text: `Unsupported TTS locales: ${settings.unsupportedLanguages.join(", ")}.`,
    });
  }

  for (const code of settings.supportedLanguages) {
    const locale = getLocaleConfig(code);
    const selectedVoice = String(settings.voices[code] || "").trim();

    if (!selectedVoice) {
      globalMessages.push({
        level: "error",
        text: `Voice is missing for ${locale?.label || code}.`,
      });
      continue;
    }

    if (locale && !locale.suggestedVoices.includes(selectedVoice)) {
      globalMessages.push({
        level: "warning",
        text: `Voice "${selectedVoice}" for ${locale.label} is custom. Live TTS may still fail if LemonFox does not support it.`,
      });
    }
  }

  if (settings.bgmVolume < 0 || settings.bgmVolume > 1) {
    globalMessages.push({
      level: "error",
      text: "Background music volume must stay between 0.0 and 1.0.",
    });
  }

  if (settings.bgmPath && settings.bgmPath.length < 3) {
    globalMessages.push({
      level: "warning",
      text: "Background music path looks incomplete. It will be ignored unless it points to a real file.",
    });
  }

  const chatMessages = summarizeMessages(globalMessages);
  const chatStatus = chatMessages.reduce((status, item) => mergeStatus(status, levelToStatus(item.level)), "ok");

  const sceneChecks = story.scenes.map((scene) => {
    const messages = summarizeSceneValidation(scene);
    const status = messages.reduce((current, item) => mergeStatus(current, levelToStatus(item.level)), "ok");

    return {
      sceneId: scene.id,
      prompt: scene.prompt,
      previewUrl: null,
      status,
      duration: scene.duration,
      messages: summarizeMessages(messages, `Scene ${scene.id} is ready for live preview.`),
    };
  });

  return {
    chatCheck: {
      status: chatStatus,
      parsed: null,
      messages: chatMessages,
    },
    sceneChecks,
  };
}

export async function runLiveChecks({ fetchImpl, apiKey, story, settings, baseChecks }) {
  const supportedLanguages = settings.supportedLanguages.length ? settings.supportedLanguages : ["en"];
  const liveChatMessages = [];
  let chatStatus = baseChecks.chatCheck.status;
  let parsed = false;

  try {
    const payload = await callChat({
      fetchImpl,
      apiKey,
      messages: buildChatSmokeMessages({ story, supportedLanguages }),
      maxTokens: 1200,
    });
    const rawContent = extractAssistantContent(payload);
    extractJsonObject(rawContent);
    parsed = true;
    liveChatMessages.push({ level: "ok", text: "Live chat smoke test returned valid JSON." });
    chatStatus = mergeStatus(chatStatus, "ok");
  } catch (error) {
    liveChatMessages.push({
      level: "error",
      text: `Live chat smoke test failed: ${error.message}`,
    });
    chatStatus = "error";
  }

  const sceneChecks = [];
  for (const scene of baseChecks.sceneChecks) {
    const nextScene = {
      ...scene,
      messages: [...scene.messages],
    };

    const sourceScene = story.scenes.find((item) => item.id === scene.sceneId);
    if (!sourceScene?.prompt?.trim()) {
      nextScene.status = "error";
      nextScene.messages.push({ level: "error", text: "Live preview skipped because prompt is empty." });
      sceneChecks.push(nextScene);
      continue;
    }

    if (sourceScene.duration < DURATION_LIMITS.min || sourceScene.duration > DURATION_LIMITS.max) {
      nextScene.messages.push({
        level: "warning",
        text: "Live SDXL preview skipped because the scene duration is outside the supported range.",
      });
      sceneChecks.push(nextScene);
      continue;
    }

    try {
      nextScene.previewUrl = await callImagePreview({
        fetchImpl,
        apiKey,
        prompt: sourceScene.prompt,
      });
      nextScene.messages.push({ level: "ok", text: "Live SDXL preview generated successfully." });
      nextScene.status = mergeStatus(nextScene.status, "ok");
    } catch (error) {
      nextScene.messages.push({
        level: "error",
        text: `Live SDXL preview failed: ${error.message}`,
      });
      nextScene.status = "error";
    }

    sceneChecks.push(nextScene);
  }

  return {
    chatCheck: {
      status: chatStatus,
      parsed,
      messages: [...baseChecks.chatCheck.messages, ...liveChatMessages],
    },
    sceneChecks,
  };
}
