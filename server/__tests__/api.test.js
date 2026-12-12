import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { DEMO_STORY, DEFAULT_SETTINGS } from "../../shared/demoStory.js";
import { createApp } from "../createApp.js";

function buildJsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => payload,
  };
}

describe("VideoFactory API", () => {
  it("exports a Python script that passes py_compile", async () => {
    const app = createApp();

    const response = await request(app).post("/api/pipeline/export-script").send({
      story: DEMO_STORY,
      settings: DEFAULT_SETTINGS,
    });

    expect(response.status).toBe(200);
    expect(response.body.filename).toMatch(/_pipeline\.py$/);
    expect(response.body.script).toContain("LEMONFOX_API_KEY");
    expect(response.body.script).toContain("from moviepy import");
    expect(response.body.script).not.toContain("moviepy.editor");
    expect(response.body.script).toContain("youtube_thumbnail.png");
    expect(response.body.script).toContain("youtube_package.json");
    expect(response.body.script).toContain("thumbnail_prompt");
    expect(response.body.script).toContain("REALESRGAN_BIN");

    const tempDir = mkdtempSync(join(tmpdir(), "videofactory-"));
    const scriptPath = join(tempDir, response.body.filename);
    writeFileSync(scriptPath, response.body.script, "utf8");
    execFileSync("python3", ["-m", "py_compile", scriptPath], { stdio: "pipe" });
  });

  it("parses LemonFox enhancement JSON through the enhance route", async () => {
    const fetchImpl = vi.fn(async () =>
      buildJsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scenes: [
                  {
                    id: 1,
                    en: "Enhanced scene text.",
                    image_prompt: "enhanced prompt cinematic photorealistic",
                    es: "Texto mejorado.",
                    duration: 9,
                  },
                ],
              }),
            },
          },
        ],
      }),
    );

    const app = createApp({
      env: { LEMONFOX_API_KEY: "test-key" },
      fetchImpl,
    });

    const response = await request(app).post("/api/pipeline/enhance").send({
      story: DEMO_STORY,
      settings: DEFAULT_SETTINGS,
    });

    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(response.body.enhancedScenes[0].image_prompt).toContain("cinematic photorealistic");
  });

  it("returns static and live prompt checks with mocked LemonFox responses", async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(async () =>
        buildJsonResponse({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    {
                      id: 1,
                      en: "A validated chat response.",
                      image_prompt: "validated prompt cinematic photorealistic",
                      es: "Respuesta validada.",
                      duration: 9,
                    },
                  ],
                }),
              },
            },
          ],
        }),
      )
      .mockImplementationOnce(async () =>
        buildJsonResponse({
          data: [{ url: "https://output.lemonfox.ai/images/example-preview.png" }],
        }),
      )
      .mockImplementationOnce(async () =>
        buildJsonResponse({
          data: [{ url: "https://output.lemonfox.ai/images/example-preview-2.png" }],
        }),
      )
      .mockImplementationOnce(async () =>
        buildJsonResponse({
          data: [{ url: "https://output.lemonfox.ai/images/example-preview-3.png" }],
        }),
      );

    const app = createApp({
      env: { LEMONFOX_API_KEY: "test-key" },
      fetchImpl,
    });

    const response = await request(app).post("/api/prompt-check").send({
      story: DEMO_STORY,
      settings: DEFAULT_SETTINGS,
      mode: "both",
    });

    expect(response.status).toBe(200);
    expect(response.body.chatCheck.parsed).toBe(true);
    expect(response.body.sceneChecks).toHaveLength(3);
    expect(response.body.sceneChecks[0].previewUrl).toContain("example-preview");
  });

  it("surfaces unsupported language issues during static prompt checks", async () => {
    const app = createApp();

    const response = await request(app).post("/api/prompt-check").send({
      story: DEMO_STORY,
      settings: {
        ...DEFAULT_SETTINGS,
        languages: ["en", "tr"],
      },
      mode: "static",
    });

    expect(response.status).toBe(200);
    expect(response.body.chatCheck.status).toBe("error");
    expect(JSON.stringify(response.body.chatCheck.messages)).toContain("Unsupported TTS locales");
  });
});
