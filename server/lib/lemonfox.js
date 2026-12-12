import { LF_CHAT_URL, LF_IMAGE_URL, LF_MODEL } from "../../shared/lemonfox.js";
import { HttpError } from "./http.js";

export function readApiKey(env = process.env) {
  const apiKey = env.LEMONFOX_API_KEY?.trim();
  if (!apiKey) {
    throw new HttpError(
      500,
      "LEMONFOX_API_KEY is missing. Add it to .env before running live checks or enhancement.",
    );
  }

  return apiKey;
}

function buildAuthHeaders(apiKey) {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

export async function callChat({
  fetchImpl,
  apiKey,
  messages,
  temperature = 0.65,
  maxTokens = 3000,
  model = LF_MODEL,
}) {
  const response = await fetchImpl(LF_CHAT_URL, {
    method: "POST",
    headers: buildAuthHeaders(apiKey),
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(
      response.status,
      payload?.error?.message || response.statusText || "LemonFox chat request failed.",
      payload,
    );
  }

  return payload;
}

export async function callImagePreview({ fetchImpl, apiKey, prompt }) {
  const response = await fetchImpl(LF_IMAGE_URL, {
    method: "POST",
    headers: buildAuthHeaders(apiKey),
    body: JSON.stringify({
      prompt,
      n: 1,
      response_format: "url",
      size: "1024x1024",
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(
      response.status,
      payload?.error?.message || response.statusText || "LemonFox image request failed.",
      payload,
    );
  }

  const previewUrl = payload?.data?.[0]?.url || payload?.[0]?.url || null;
  if (!previewUrl) {
    throw new HttpError(502, "LemonFox image response did not include a preview URL.", payload);
  }

  return previewUrl;
}

export function extractJsonObject(content) {
  const raw = String(content || "").trim();
  const fencedMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const cleaned = fencedMatch ? fencedMatch[1] : raw;
  const bodyMatch = cleaned.match(/\{[\s\S]*\}/);

  if (!bodyMatch) {
    throw new HttpError(502, "Chat response did not contain a JSON object.");
  }

  try {
    return JSON.parse(bodyMatch[0]);
  } catch (error) {
    throw new HttpError(502, "Chat response JSON could not be parsed.", {
      raw: bodyMatch[0],
      cause: error.message,
    });
  }
}

export function extractAssistantContent(payload) {
  return payload?.choices?.[0]?.message?.content || "";
}
