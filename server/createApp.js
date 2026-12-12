import cors from "cors";
import express from "express";
import { LF_MODEL, SUPPORTED_TTS_LOCALES } from "../shared/lemonfox.js";
import { parsePipelinePayload, parsePromptCheckPayload } from "../shared/schema.js";
import { runLiveChecks, runStaticChecks } from "./lib/checks.js";
import { HttpError, assert } from "./lib/http.js";
import { callChat, extractAssistantContent, extractJsonObject, readApiKey } from "./lib/lemonfox.js";
import { buildEnhanceMessages } from "./lib/prompts.js";
import { buildPythonScript } from "./lib/pythonTemplate.js";

function ensureSupportedLanguages(settings) {
  assert(
    settings.supportedLanguages.length > 0,
    400,
    "Select at least one supported LemonFox TTS locale.",
  );
  assert(
    settings.unsupportedLanguages.length === 0,
    400,
    `Unsupported TTS locales: ${settings.unsupportedLanguages.join(", ")}.`,
  );
}

function mergePromptResults(staticChecks, liveChecks) {
  return {
    chatCheck: liveChecks.chatCheck,
    sceneChecks: liveChecks.sceneChecks,
    staticChecks,
  };
}

export function createApp({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/meta", (_req, res) => {
    res.json({
      apiConfigured: Boolean(env.LEMONFOX_API_KEY?.trim()),
      model: LF_MODEL,
      supportedLocales: SUPPORTED_TTS_LOCALES.map((locale) => ({
        code: locale.code,
        label: locale.label,
        flag: locale.flag,
        ttsLanguage: locale.ttsLanguage,
        suggestedVoices: locale.suggestedVoices,
        defaultVoice: locale.defaultVoice,
      })),
    });
  });

  app.post("/api/pipeline/enhance", async (req, res, next) => {
    try {
      const { story, settings } = parsePipelinePayload(req.body);
      ensureSupportedLanguages(settings);
      const apiKey = readApiKey(env);
      const payload = await callChat({
        fetchImpl,
        apiKey,
        messages: buildEnhanceMessages({
          story,
          supportedLanguages: settings.supportedLanguages,
        }),
      });
      const parsed = extractJsonObject(extractAssistantContent(payload));
      const enhancedScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];

      res.json({ enhancedScenes });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/prompt-check", async (req, res, next) => {
    try {
      const { story, settings, mode } = parsePromptCheckPayload(req.body);
      const staticChecks = runStaticChecks({ story, settings });

      if (mode === "static") {
        res.json({
          chatCheck: {
            ...staticChecks.chatCheck,
            mode,
            parsed: null,
          },
          sceneChecks: staticChecks.sceneChecks,
        });
        return;
      }

      const apiKey = readApiKey(env);
      const liveChecks = await runLiveChecks({
        fetchImpl,
        apiKey,
        story,
        settings,
        baseChecks: staticChecks,
      });

      res.json({
        ...mergePromptResults(staticChecks, liveChecks),
        mode,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/pipeline/export-script", (req, res, next) => {
    try {
      const { story, settings } = parsePipelinePayload(req.body);
      ensureSupportedLanguages(settings);
      const exportPayload = buildPythonScript({ story, settings });
      res.json(exportPayload);
    } catch (error) {
      next(error);
    }
  });

  app.use((error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.statusCode).json({
        error: {
          message: error.message,
          details: error.details,
        },
      });
      return;
    }

    if (error?.name === "ZodError") {
      res.status(400).json({
        error: {
          message: "Request validation failed.",
          details: error.flatten ? error.flatten() : error.issues,
        },
      });
      return;
    }

    res.status(500).json({
      error: {
        message: error.message || "Unexpected server error.",
      },
    });
  });

  return app;
}
