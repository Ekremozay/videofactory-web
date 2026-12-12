import {
  createDefaultVoices,
  LF_CHAT_URL,
  LF_IMAGE_URL,
  LF_MODEL,
  LF_STT_URL,
  LF_TTS_URL,
  slugifyTitle,
  SUPPORTED_TTS_LOCALES,
} from "../../shared/lemonfox.js";

function encodeJson(value) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64");
}

export function buildPythonScript({ story, settings }) {
  const supportedLanguages = settings.supportedLanguages.length ? settings.supportedLanguages : ["en"];
  const languageMeta = SUPPORTED_TTS_LOCALES.filter((locale) => supportedLanguages.includes(locale.code)).map((locale) => ({
    code: locale.code,
    label: locale.label,
    tts_language: locale.ttsLanguage,
    stt_language: locale.sttLanguage,
    voice: settings.voices[locale.code] || locale.defaultVoice,
  }));

  const storyBlob = encodeJson(story);
  const settingsBlob = encodeJson({
    ...settings,
    languages: supportedLanguages,
    voices: {
      ...createDefaultVoices(supportedLanguages),
      ...settings.voices,
    },
  });
  const languageBlob = encodeJson(languageMeta);
  const filename = `${slugifyTitle(story.title)}_pipeline.py`;

  const script = String.raw`#!/usr/bin/env python3
"""VideoFactory pipeline export.

Requirements:
  python3.11 -m venv .venv
  source .venv/bin/activate
  pip install moviepy pillow requests numpy
  export LEMONFOX_API_KEY=your_key_here
  ffmpeg must be available on PATH

Optional:
  export REALESRGAN_BIN=/path/to/realesrgan-ncnn-vulkan
  export REALESRGAN_MODEL=realesrgan-x4plus
  export REALESRGAN_SCALE=2
"""

from __future__ import annotations

import base64
import json
import mimetypes
import os
import re
import shutil
import subprocess
import time
import wave
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

MODEL = "${LF_MODEL}"
CHAT_URL = "${LF_CHAT_URL}"
IMAGE_URL = "${LF_IMAGE_URL}"
TTS_URL = "${LF_TTS_URL}"
STT_URL = "${LF_STT_URL}"

FPS = 24
FRAME_WIDTH = 1920
FRAME_HEIGHT = 1080
IMAGE_WORK_WIDTH = 2560
IMAGE_WORK_HEIGHT = 1440
THUMBNAIL_WIDTH = 1280
THUMBNAIL_HEIGHT = 720
SCENE_TRANSITION_SECONDS = 0.70
DEFAULT_BGM_VOLUME = float(${JSON.stringify(settings.bgmVolume ?? 0.2)})

STORY = json.loads(base64.b64decode("${storyBlob}").decode("utf-8"))
SETTINGS = json.loads(base64.b64decode("${settingsBlob}").decode("utf-8"))
LANGUAGE_META = json.loads(base64.b64decode("${languageBlob}").decode("utf-8"))

PROJECT_SLUG = re.sub(r"[^a-z0-9]+", "_", STORY["title"].lower()).strip("_")[:40] or "video_factory"
ROOT_DIR = Path(f"{PROJECT_SLUG}_project")
IMAGE_DIR = ROOT_DIR / "images"
AUDIO_DIR = ROOT_DIR / "audio"
SUBTITLE_DIR = ROOT_DIR / "subtitles"
OUTPUT_DIR = ROOT_DIR / "output"
THUMBNAIL_DIR = ROOT_DIR / "thumbnail"
META_DIR = ROOT_DIR / "metadata"
TEMP_DIR = ROOT_DIR / "temp"

FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/System/Library/Fonts/Supplemental/Impact.ttf",
    "/System/Library/Fonts/Supplemental/Helvetica.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
]

MOOD_PALETTES = {
    "urgent": {"accent": (255, 87, 51), "badge": "WATCH NOW"},
    "mysterious": {"accent": (63, 208, 255), "badge": "WHAT HAPPENS"},
    "hopeful": {"accent": (255, 192, 61), "badge": "DON'T MISS"},
    "dramatic": {"accent": (255, 58, 95), "badge": "UNREAL"},
    "calm": {"accent": (75, 214, 168), "badge": "SO BEAUTIFUL"},
    "curious": {"accent": (255, 214, 10), "badge": "WHY THIS"},
    "inspiring": {"accent": (255, 158, 27), "badge": "MUST SEE"},
}

MUSIC_PROFILES = {
    "urgent": {
        "chords": [(220.00, 261.63, 329.63), (233.08, 277.18, 349.23), (196.00, 246.94, 293.66)],
        "pulse": 1.9,
    },
    "mysterious": {
        "chords": [(174.61, 220.00, 261.63), (196.00, 246.94, 293.66), (164.81, 207.65, 246.94)],
        "pulse": 1.2,
    },
    "hopeful": {
        "chords": [(261.63, 329.63, 392.00), (293.66, 369.99, 440.00), (329.63, 392.00, 493.88)],
        "pulse": 1.0,
    },
    "dramatic": {
        "chords": [(196.00, 246.94, 311.13), (220.00, 277.18, 349.23), (174.61, 220.00, 293.66)],
        "pulse": 1.6,
    },
    "calm": {
        "chords": [(196.00, 246.94, 293.66), (220.00, 261.63, 329.63), (174.61, 220.00, 261.63)],
        "pulse": 0.8,
    },
    "curious": {
        "chords": [(246.94, 311.13, 369.99), (261.63, 329.63, 392.00), (220.00, 277.18, 329.63)],
        "pulse": 1.05,
    },
    "inspiring": {
        "chords": [(261.63, 329.63, 392.00), (329.63, 392.00, 493.88), (293.66, 369.99, 440.00)],
        "pulse": 1.1,
    },
}


def require_api_key() -> str:
    api_key = os.environ.get("LEMONFOX_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("LEMONFOX_API_KEY is missing. Export it before running the pipeline.")
    return api_key


def ensure_directories() -> None:
    for path in [ROOT_DIR, IMAGE_DIR, AUDIO_DIR, SUBTITLE_DIR, OUTPUT_DIR, THUMBNAIL_DIR, META_DIR, TEMP_DIR]:
        path.mkdir(parents=True, exist_ok=True)


def json_headers(api_key: str) -> dict:
    return {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }


def extract_json_object(raw: str) -> dict:
    start = raw.find("{")
    end = raw.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise RuntimeError("Chat response did not include valid JSON.")
    return json.loads(raw[start : end + 1])


def call_chat(api_key: str, messages: list, max_tokens: int = 3200) -> str:
    response = requests.post(
        CHAT_URL,
        headers=json_headers(api_key),
        timeout=90,
        json={
            "model": MODEL,
            "messages": messages,
            "temperature": 0.65,
            "max_tokens": max_tokens,
        },
    )
    response.raise_for_status()
    payload = response.json()
    return payload["choices"][0]["message"]["content"]


def request_image_preview(api_key: str, prompt: str, size: str = "1024x1024") -> str:
    response = requests.post(
        IMAGE_URL,
        headers=json_headers(api_key),
        timeout=90,
        json={
            "prompt": prompt,
            "response_format": "url",
            "size": size,
            "n": 1,
        },
    )
    response.raise_for_status()
    payload = response.json()
    preview_url = payload.get("data", [{}])[0].get("url")
    if not preview_url:
        raise RuntimeError("Image response did not include a preview URL.")
    return preview_url


def download_binary(url: str, destination: Path) -> Path:
    asset = requests.get(url, timeout=90)
    asset.raise_for_status()
    destination.write_bytes(asset.content)
    return destination


def infer_story_mood(text: str) -> str:
    lowered = text.lower()
    mood_keywords = {
        "urgent": ["warning", "urgent", "danger", "critical", "collapse", "explosive", "crash"],
        "mysterious": ["mystery", "unknown", "secret", "hidden", "ancient", "shadow", "unseen"],
        "hopeful": ["hope", "future", "rebuild", "healing", "bright", "renewal"],
        "dramatic": ["dramatic", "battle", "epic", "intense", "legend", "power"],
        "calm": ["calm", "quiet", "gentle", "peaceful", "soft", "slow"],
        "curious": ["why", "how", "strange", "surprising", "unexpected", "curious"],
        "inspiring": ["inspire", "dream", "success", "journey", "vision", "amazing"],
    }
    for mood, keywords in mood_keywords.items():
        if any(keyword in lowered for keyword in keywords):
            return mood
    return "curious"


def normalize_hashtags(value) -> list[str]:
    seeds = []
    if isinstance(value, list):
        seeds.extend([str(item) for item in value])
    elif isinstance(value, str):
        seeds.extend(re.split(r"[\s,]+", value))

    seeds.extend(re.findall(r"[A-Za-z0-9_]+", STORY["title"]))
    seeds.extend(["AIVideo", "YouTubeVideo", "CinematicStory", "VideoFactory", "LemonFox"])

    hashtags = []
    seen = set()
    for item in seeds:
        cleaned = re.sub(r"[^A-Za-z0-9_]+", "", str(item)).strip("_")
        if not cleaned:
            continue
        tag = f"#{cleaned[:40]}"
        tag_key = tag.lower()
        if tag_key in seen:
            continue
        seen.add(tag_key)
        hashtags.append(tag)

    while len(hashtags) < 10:
        filler = f"#VideoFactory{len(hashtags) + 1}"
        if filler.lower() not in seen:
            seen.add(filler.lower())
            hashtags.append(filler)

    return hashtags[:15]


def build_fallback_description(scenes: list) -> str:
    highlights = " ".join(
        [
            (scene.get("en") or scene.get("text") or "").strip()
            for scene in scenes[:3]
            if (scene.get("en") or scene.get("text") or "").strip()
        ]
    )
    highlights = re.sub(r"\s+", " ", highlights).strip()
    if not highlights:
        highlights = "This video blends cinematic AI visuals, multilingual narration, subtitles, and polished pacing."

    return (
        f"{STORY['title']} is transformed into a cinematic AI-produced YouTube video with scene-by-scene visuals, "
        f"natural voice narration, subtitles, and a complete publishing package.\n\n"
        f"{highlights}\n\n"
        "If you enjoy cinematic AI storytelling, subscribe for more high-quality documentary-style and narrative videos."
    )


def build_thumbnail_text(seed: str) -> str:
    compact = re.sub(r"\s+", " ", str(seed or "")).strip()
    if not compact:
        return "MUST WATCH"
    words = compact.split()
    return " ".join(words[:4]).upper()


def build_enhance_messages() -> list:
    translation_shape = ",".join(
        [f'"{item["code"]}":"<{item["label"]} translation>"' for item in LANGUAGE_META if item["code"] != "en"]
    )
    system = " ".join(
        [
            "You are an expert documentary scriptwriter and SDXL prompt engineer.",
            "Rewrite each source scene into cinematic English using 2-3 sentences.",
            "Maintain a consistent visual language across all scenes.",
            'Create an "image_prompt" that is detailed, visual, and ends with "cinematic photorealistic".',
            "Translate naturally into every requested output language.",
            "Return only valid JSON and no markdown.",
            f'JSON shape: {{"scenes":[{{"id":<n>,"en":"<rewritten>","image_prompt":"<sdxl>"{("," + translation_shape) if translation_shape else ""},"duration":<seconds>}}]}}',
        ]
    )
    user = "\n".join(
        [
            f'Title: "{STORY["title"]}"',
            f'Requested output languages: {[item["code"] for item in LANGUAGE_META]}',
            "Scenes:",
            json.dumps(STORY["scenes"], indent=2, ensure_ascii=False),
        ]
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]


def build_youtube_package_messages(scenes: list) -> list:
    scene_summary = [
        {
            "id": scene["id"],
            "narration": (scene.get("en") or scene.get("text") or "")[:320],
            "image_prompt": (scene.get("image_prompt") or scene.get("prompt") or "")[:320],
        }
        for scene in scenes[:6]
    ]
    system = " ".join(
        [
            "You are a senior YouTube strategist, thumbnail ideator, and SEO copywriter.",
            "Create a high-CTR, search-friendly publishing package for the video topic.",
            "Return only valid JSON.",
            "Required keys: title, description, hashtags, thumbnail_prompt, thumbnail_text, music_mood.",
            "The title must feel clickable without sounding spammy.",
            "The description must be keyword rich but natural.",
            "hashtags must contain at least 10 items.",
            "thumbnail_prompt must describe a high-contrast emotional thumbnail with a clear focal subject and no text in the image.",
            "thumbnail_text must be 2-5 bold words for overlay.",
            'music_mood must be one of: urgent, mysterious, hopeful, dramatic, calm, curious, inspiring.',
        ]
    )
    user = "\n".join(
        [
            f'Topic: "{STORY["title"]}"',
            "Scene summary:",
            json.dumps(scene_summary, indent=2, ensure_ascii=False),
        ]
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]


def enhance_scenes(api_key: str, scenes: list) -> list:
    try:
        raw = call_chat(api_key, build_enhance_messages())
        payload = extract_json_object(raw)
        enhanced = payload.get("scenes", [])
        by_id = {item["id"]: item for item in enhanced if isinstance(item, dict) and "id" in item}
        merged = []
        for scene in scenes:
            next_scene = dict(scene)
            if scene["id"] in by_id:
                next_scene.update(by_id[scene["id"]])
            merged.append(next_scene)
        return merged
    except Exception as exc:
        print(f"[warn] Enhancement failed, continuing with source scenes: {exc}")
        return [dict(scene) for scene in scenes]


def generate_youtube_package(api_key: str, scenes: list) -> dict:
    fallback = {
        "title": STORY["title"][:70] or "AI Cinematic Story",
        "description": build_fallback_description(scenes),
        "hashtags": normalize_hashtags([]),
        "thumbnail_prompt": (
            f"{STORY['title']}, dramatic subject, emotional facial expression, cinematic lighting, "
            "high contrast, clear focal point, photorealistic, no text, no watermark"
        ),
        "thumbnail_text": build_thumbnail_text(STORY["title"]),
        "music_mood": infer_story_mood(" ".join([(scene.get("en") or scene.get("text") or "") for scene in scenes])),
    }

    try:
        raw = call_chat(api_key, build_youtube_package_messages(scenes), max_tokens=2200)
        payload = extract_json_object(raw)
        package = dict(fallback)
        package["title"] = re.sub(r"\s+", " ", str(payload.get("title") or fallback["title"])).strip()[:100]
        package["description"] = str(payload.get("description") or fallback["description"]).strip()
        package["hashtags"] = normalize_hashtags(payload.get("hashtags"))
        package["thumbnail_prompt"] = str(payload.get("thumbnail_prompt") or fallback["thumbnail_prompt"]).strip()
        package["thumbnail_text"] = build_thumbnail_text(payload.get("thumbnail_text") or package["title"])
        mood = str(payload.get("music_mood") or fallback["music_mood"]).strip().lower()
        package["music_mood"] = mood if mood in MUSIC_PROFILES else fallback["music_mood"]
        return package
    except Exception as exc:
        print(f"[warn] SEO package generation failed, using fallback metadata: {exc}")
        return fallback


def write_youtube_package(package: dict) -> dict:
    package_path = META_DIR / "youtube_package.json"
    title_path = META_DIR / "youtube_title.txt"
    description_path = META_DIR / "youtube_description.txt"
    hashtags_path = META_DIR / "youtube_hashtags.txt"
    summary_path = META_DIR / "publish_package.txt"

    package_path.write_text(json.dumps(package, indent=2, ensure_ascii=False), encoding="utf-8")
    title_path.write_text(package["title"].strip() + "\n", encoding="utf-8")
    description_path.write_text(package["description"].strip() + "\n", encoding="utf-8")
    hashtags_path.write_text(" ".join(package["hashtags"]) + "\n", encoding="utf-8")
    summary_path.write_text(
        "\n".join(
            [
                package["title"].strip(),
                "",
                package["description"].strip(),
                "",
                " ".join(package["hashtags"]),
            ]
        ),
        encoding="utf-8",
    )

    return {
        "json": str(package_path),
        "title": str(title_path),
        "description": str(description_path),
        "hashtags": str(hashtags_path),
        "summary": str(summary_path),
    }


def style_scene_prompt(prompt: str) -> str:
    base = (prompt or "cinematic story frame").strip()
    if "cinematic photorealistic" not in base.lower():
        base = f"{base}, cinematic photorealistic"
    return (
        f"{base}, cohesive color grading, dramatic lighting, rich detail, premium YouTube documentary still, "
        "clear focal subject, no text, no watermark"
    )


def style_thumbnail_prompt(prompt: str) -> str:
    base = (prompt or STORY["title"]).strip()
    return (
        f"{base}, YouTube thumbnail composition, high contrast colors, emotional trigger, curiosity and urgency, "
        "clean focal point, photorealistic, bold lighting, negative space for headline, no text, no watermark"
    )


def run_realesrgan(source_path: Path, destination_path: Path) -> bool:
    binary = os.environ.get("REALESRGAN_BIN", "").strip()
    if not binary:
        return False

    model_name = os.environ.get("REALESRGAN_MODEL", "realesrgan-x4plus").strip() or "realesrgan-x4plus"
    scale = os.environ.get("REALESRGAN_SCALE", "2").strip() or "2"

    try:
        subprocess.run(
            [binary, "-i", str(source_path), "-o", str(destination_path), "-n", model_name, "-s", scale],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        return destination_path.exists()
    except Exception as exc:
        print(f"[warn] RealESRGAN upscale failed, using Pillow fallback: {exc}")
        return False


def add_vignette(image: Image.Image, strength: float = 0.18) -> Image.Image:
    array = np.asarray(image).astype(np.float32)
    height, width = array.shape[:2]
    y_axis = np.linspace(-1.0, 1.0, height)[:, None]
    x_axis = np.linspace(-1.0, 1.0, width)[None, :]
    distance = np.sqrt(x_axis * x_axis + y_axis * y_axis)
    mask = np.clip((distance - 0.18) / 1.10, 0.0, 1.0) * strength
    array *= (1.0 - mask[..., None])
    return Image.fromarray(np.clip(array, 0, 255).astype(np.uint8))


def enhance_image_asset(source_path: Path, destination_path: Path, target_size: tuple[int, int]) -> Path:
    if destination_path.exists():
        return destination_path

    ai_source = TEMP_DIR / f"{destination_path.stem}_realesrgan{destination_path.suffix}"
    working_source = ai_source if run_realesrgan(source_path, ai_source) else source_path

    with Image.open(working_source) as image:
        image = ImageOps.exif_transpose(image).convert("RGB")
        image = ImageOps.fit(image, target_size, method=Image.Resampling.LANCZOS)
        image = ImageEnhance.Color(image).enhance(1.08)
        image = ImageEnhance.Contrast(image).enhance(1.12)
        image = ImageEnhance.Brightness(image).enhance(1.03)
        image = image.filter(ImageFilter.GaussianBlur(radius=0.25))
        image = image.filter(ImageFilter.UnsharpMask(radius=1.8, percent=165, threshold=2))
        image = add_vignette(image, strength=0.17)
        image.save(destination_path, format="PNG", optimize=True)

    return destination_path


def render_text_with_stroke(draw: ImageDraw.ImageDraw, position: tuple[int, int], text: str, font, fill, stroke_fill) -> None:
    draw.text(
        position,
        text,
        font=font,
        fill=fill,
        stroke_width=max(2, int(getattr(font, "size", 48) * 0.08)),
        stroke_fill=stroke_fill,
    )


def pick_font(size: int):
    for candidate in FONT_CANDIDATES:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def wrap_text_to_width(draw: ImageDraw.ImageDraw, text: str, font, max_width: int) -> list[str]:
    words = text.split()
    if not words:
        return [""]

    lines = []
    current = words[0]
    for word in words[1:]:
        tentative = f"{current} {word}".strip()
        left, top, right, bottom = draw.textbbox((0, 0), tentative, font=font, stroke_width=6)
        if (right - left) <= max_width:
            current = tentative
        else:
            lines.append(current)
            current = word
    lines.append(current)
    return lines[:3]


def create_thumbnail(api_key: str, package: dict, fallback_image: Path | None = None) -> Path:
    raw_base = TEMP_DIR / "thumbnail_raw.png"
    prepared_base = THUMBNAIL_DIR / "thumbnail_base.png"
    final_thumbnail = THUMBNAIL_DIR / "youtube_thumbnail.png"

    if final_thumbnail.exists():
        return final_thumbnail

    try:
        prompt = style_thumbnail_prompt(package.get("thumbnail_prompt") or package.get("title") or STORY["title"])
        preview_url = request_image_preview(api_key, prompt, size="1024x1024")
        download_binary(preview_url, raw_base)
        enhance_image_asset(raw_base, prepared_base, (THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT))
    except Exception as exc:
        print(f"[warn] Thumbnail generation failed, using fallback visual: {exc}")
        if fallback_image and Path(fallback_image).exists():
            enhance_image_asset(Path(fallback_image), prepared_base, (THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT))
        else:
            Image.new("RGB", (THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT), (12, 16, 22)).save(prepared_base, format="PNG")

    mood = package.get("music_mood") if package.get("music_mood") in MOOD_PALETTES else "curious"
    palette = MOOD_PALETTES[mood]
    headline = build_thumbnail_text(package.get("thumbnail_text") or package.get("title") or STORY["title"])

    with Image.open(prepared_base) as image:
        image = ImageOps.exif_transpose(image).convert("RGBA")
        overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
        overlay_draw = ImageDraw.Draw(overlay)

        for x in range(image.width):
            alpha = int(210 * max(0.0, 1.0 - (x / image.width) ** 1.6))
            overlay_draw.line([(x, 0), (x, image.height)], fill=(5, 8, 12, alpha))

        glow_box = (
            int(image.width * 0.64),
            int(image.height * 0.06),
            int(image.width * 0.96),
            int(image.height * 0.52),
        )
        overlay_draw.ellipse(glow_box, fill=(*palette["accent"], 60))
        overlay_draw.rectangle((0, int(image.height * 0.74), image.width, image.height), fill=(0, 0, 0, 72))

        badge_font = pick_font(34)
        title_font = pick_font(84)
        small_font = pick_font(28)
        draw = ImageDraw.Draw(image)
        wrapped = wrap_text_to_width(draw, headline, title_font, int(image.width * 0.5))

        image = Image.alpha_composite(image, overlay)
        draw = ImageDraw.Draw(image)

        badge_text = palette["badge"]
        badge_left = 72
        badge_top = 64
        badge_right = badge_left + 360
        badge_bottom = badge_top + 68
        draw.rounded_rectangle(
            (badge_left, badge_top, badge_right, badge_bottom),
            radius=22,
            fill=(*palette["accent"], 255),
        )
        render_text_with_stroke(
            draw,
            (badge_left + 28, badge_top + 16),
            badge_text,
            badge_font,
            fill=(255, 255, 255),
            stroke_fill=(0, 0, 0),
        )

        line_height = int(getattr(title_font, "size", 84) * 1.05)
        start_y = image.height - 110 - line_height * len(wrapped)
        for index, line in enumerate(wrapped):
            render_text_with_stroke(
                draw,
                (76, start_y + index * line_height),
                line,
                title_font,
                fill=(255, 255, 255),
                stroke_fill=(0, 0, 0),
            )

        footer = package.get("title") or STORY["title"]
        footer = re.sub(r"\s+", " ", footer).strip()
        if footer:
            render_text_with_stroke(
                draw,
                (76, image.height - 82),
                footer[:64],
                small_font,
                fill=palette["accent"],
                stroke_fill=(0, 0, 0),
            )

        image.convert("RGB").save(final_thumbnail, format="PNG", optimize=True)

    return final_thumbnail


def download_scene_image(api_key: str, scene: dict) -> Path:
    destination = IMAGE_DIR / f"scene_{scene['id']:02d}.png"
    raw_path = TEMP_DIR / f"scene_{scene['id']:02d}_raw.png"
    if destination.exists():
        return destination

    prompt = style_scene_prompt(scene.get("image_prompt") or scene.get("prompt") or "cinematic scene")
    preview_url = request_image_preview(api_key, prompt, size="1024x1024")
    download_binary(preview_url, raw_path)
    return enhance_image_asset(raw_path, destination, (IMAGE_WORK_WIDTH, IMAGE_WORK_HEIGHT))


def synthesize_voice(api_key: str, text: str, language_item: dict, scene_id: int) -> Path:
    extension = SETTINGS["ttsFormat"]
    destination = AUDIO_DIR / f"scene_{scene_id:02d}_{language_item['code']}.{extension}"
    if destination.exists():
        return destination

    response = requests.post(
        TTS_URL,
        headers=json_headers(api_key),
        timeout=90,
        json={
            "input": text,
            "voice": language_item["voice"],
            "language": language_item["tts_language"],
            "response_format": SETTINGS["ttsFormat"],
            "speed": SETTINGS["ttsSpeed"],
        },
    )
    response.raise_for_status()
    destination.write_bytes(response.content)
    return destination


def _format_srt_timestamp(seconds: float) -> str:
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    whole_seconds = int(seconds % 60)
    milliseconds = int(round((seconds - int(seconds)) * 1000))
    return f"{hours:02d}:{minutes:02d}:{whole_seconds:02d},{milliseconds:03d}"


def fallback_srt(scenes: list, language_code: str) -> Path:
    destination = SUBTITLE_DIR / f"{language_code}.srt"
    rows = []
    offset = 0.0
    for scene in scenes:
        text = scene.get(language_code) or scene.get("en") or scene.get("text") or ""
        duration = float(scene.get("duration", 8))
        rows.append(
            "\n".join(
                [
                    str(scene["id"]),
                    f"{_format_srt_timestamp(offset)} --> {_format_srt_timestamp(offset + duration)}",
                    text.strip(),
                    "",
                ]
            )
        )
        offset += duration
    destination.write_text("\n".join(rows), encoding="utf-8")
    return destination


def transcribe_to_srt(api_key: str, audio_paths: list[Path], language_item: dict, scenes: list) -> Path:
    destination = SUBTITLE_DIR / f"{language_item['code']}.srt"
    blocks = []
    offset = 0.0
    mime_type = mimetypes.guess_type(str(audio_paths[0]))[0] if audio_paths else "audio/mpeg"

    for index, audio_path in enumerate(audio_paths):
        with audio_path.open("rb") as handle:
            response = requests.post(
                STT_URL,
                headers={"Authorization": f"Bearer {api_key}"},
                timeout=90,
                data={
                    "language": language_item["stt_language"],
                    "response_format": "verbose_json",
                },
                files={"file": (audio_path.name, handle, mime_type or "audio/mpeg")},
            )
        response.raise_for_status()
        payload = response.json()
        segments = payload.get("segments", [])
        for segment in segments:
            cue_index = len(blocks) + 1
            blocks.append(
                "\n".join(
                    [
                        str(cue_index),
                        f"{_format_srt_timestamp(segment['start'] + offset)} --> {_format_srt_timestamp(segment['end'] + offset)}",
                        segment["text"].strip(),
                        "",
                    ]
                )
            )
        offset += float(payload.get("duration", scenes[index].get("duration", 8)))
        time.sleep(0.15)

    destination.write_text("\n".join(blocks), encoding="utf-8")
    return destination


def generate_background_music(duration: float, mood: str) -> Path:
    safe_mood = mood if mood in MUSIC_PROFILES else "curious"
    destination = AUDIO_DIR / f"generated_bgm_{safe_mood}.wav"
    if destination.exists():
        return destination

    profile = MUSIC_PROFILES[safe_mood]
    sample_rate = 44100
    total_duration = max(duration + 2.0, 6.0)
    total_samples = int(total_duration * sample_rate)
    stereo = np.zeros((total_samples, 2), dtype=np.float32)
    time_axis = np.linspace(0, total_duration, total_samples, endpoint=False)

    chord_duration = 4.0
    for chord_index, start in enumerate(np.arange(0.0, total_duration, chord_duration)):
        chord = profile["chords"][chord_index % len(profile["chords"])]
        start_sample = int(start * sample_rate)
        end_sample = min(total_samples, int((start + chord_duration + 0.8) * sample_rate))
        segment_t = np.linspace(0.0, (end_sample - start_sample) / sample_rate, end_sample - start_sample, endpoint=False)
        envelope = np.sin(np.linspace(0.0, np.pi, end_sample - start_sample)) ** 1.25
        pad = np.zeros(end_sample - start_sample, dtype=np.float32)

        for tone_index, frequency in enumerate(chord):
            pad += 0.38 * np.sin(2 * np.pi * frequency * segment_t + tone_index * 0.65)
            pad += 0.14 * np.sin(2 * np.pi * (frequency / 2.0) * segment_t + tone_index * 0.31)

        pad *= envelope / max(len(chord), 1)
        stereo[start_sample:end_sample, 0] += pad
        stereo[start_sample:end_sample, 1] += np.roll(pad, 800)

    pulse = 0.02 * np.sin(2 * np.pi * profile["pulse"] * time_axis)
    shimmer = 0.01 * np.sin(2 * np.pi * 0.11 * time_axis + 0.4)
    stereo[:, 0] += pulse + shimmer
    stereo[:, 1] += pulse + np.roll(shimmer, 1200)

    peak = float(np.max(np.abs(stereo))) or 1.0
    stereo = stereo / peak * 0.82
    pcm = (stereo * 32767).astype(np.int16)

    with wave.open(str(destination), "wb") as wav_file:
        wav_file.setnchannels(2)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(pcm.tobytes())

    return destination


def build_bgm_track(duration: float, mood: str):
    bgm_path = (SETTINGS.get("bgmPath") or "").strip()
    if bgm_path:
        bgm_file = Path(bgm_path).expanduser()
        if not bgm_file.exists():
            print(f"[warn] Background music file not found: {bgm_file}. Falling back to generated ambient track.")
            bgm_file = generate_background_music(duration, mood)
    else:
        bgm_file = generate_background_music(duration, mood)

    from moviepy import AudioFileClip, concatenate_audioclips

    base_clip = AudioFileClip(str(bgm_file)).with_volume_scaled(float(SETTINGS.get("bgmVolume", DEFAULT_BGM_VOLUME)))
    clips = []
    remaining = duration + 0.25
    while remaining > 0:
        clip_duration = min(base_clip.duration, remaining)
        clips.append(base_clip.subclipped(0, clip_duration))
        remaining -= clip_duration
    return concatenate_audioclips(clips) if clips else None


def get_motion_profile(scene_index: int):
    profiles = [
        (0.08, 0.10, 0.22, 0.18, 1.02, 1.11),
        (0.62, 0.12, 0.48, 0.24, 1.00, 1.13),
        (0.18, 0.40, 0.34, 0.20, 1.01, 1.12),
        (0.70, 0.34, 0.48, 0.16, 1.03, 1.14),
        (0.28, 0.16, 0.14, 0.28, 1.00, 1.10),
    ]
    return profiles[scene_index % len(profiles)]


def build_scene_clip(scene: dict, language_code: str, scene_index: int):
    from moviepy import AudioFileClip, ColorClip, CompositeVideoClip, ImageClip
    from moviepy.audio.fx.AudioNormalize import AudioNormalize

    image_path = Path(scene["image_path"])
    audio_path = Path(scene[f"audio_{language_code}"])
    requested_duration = float(scene.get("duration", 8))
    narration = None
    render_duration = requested_duration

    if audio_path.exists():
        narration = AudioFileClip(str(audio_path)).with_effects([AudioNormalize()])
        render_duration = max(requested_duration, float(narration.duration) + 0.15)

    with Image.open(image_path) as source_image:
        source_width, source_height = source_image.size

    start_x, start_y, end_x, end_y, start_scale, end_scale = get_motion_profile(scene_index)

    def size_at(t):
        progress = 0.0 if render_duration <= 0 else min(max(t / render_duration, 0.0), 1.0)
        return start_scale + (end_scale - start_scale) * progress

    def position_at(t):
        progress = 0.0 if render_duration <= 0 else min(max(t / render_duration, 0.0), 1.0)
        scale = size_at(t)
        width = source_width * scale
        height = source_height * scale
        x_ratio = start_x + (end_x - start_x) * progress
        y_ratio = start_y + (end_y - start_y) * progress
        max_x = max(width - FRAME_WIDTH, 0)
        max_y = max(height - FRAME_HEIGHT, 0)
        return (-max_x * x_ratio, -max_y * y_ratio)

    background = ColorClip(size=(FRAME_WIDTH, FRAME_HEIGHT), color=(8, 12, 16)).with_duration(render_duration)
    moving_image = (
        ImageClip(str(image_path))
        .with_duration(render_duration)
        .resized(size_at)
        .with_position(position_at)
    )
    clip = CompositeVideoClip([background, moving_image], size=(FRAME_WIDTH, FRAME_HEIGHT)).with_duration(render_duration)

    if narration is not None:
        clip = clip.with_audio(narration.with_duration(render_duration))

    return clip, render_duration


def assemble_video(scenes: list, language_item: dict, subtitle_path: Path, package: dict) -> Path:
    from moviepy import CompositeAudioClip, concatenate_videoclips
    from moviepy.audio.fx.AudioNormalize import AudioNormalize
    from moviepy.video.fx.CrossFadeIn import CrossFadeIn

    clips = []
    for index, scene in enumerate(scenes):
        clip, render_duration = build_scene_clip(scene, language_item["code"], index)
        scene[f"render_duration_{language_item['code']}"] = render_duration
        if index > 0:
            clip = clip.with_effects([CrossFadeIn(SCENE_TRANSITION_SECONDS)])
        clips.append(clip)

    final_clip = concatenate_videoclips(
        clips,
        method="compose",
        padding=-SCENE_TRANSITION_SECONDS if len(clips) > 1 else 0,
    )

    bgm_track = build_bgm_track(final_clip.duration, package.get("music_mood", "curious"))
    mixed_audio = final_clip.audio
    if bgm_track is not None:
        if mixed_audio is not None:
            mixed_audio = CompositeAudioClip([mixed_audio, bgm_track])
        else:
            mixed_audio = bgm_track

    if mixed_audio is not None:
        final_clip = final_clip.with_audio(mixed_audio.with_effects([AudioNormalize()]))

    raw_output = OUTPUT_DIR / f"{PROJECT_SLUG}_{language_item['code']}_raw.mp4"
    final_output = OUTPUT_DIR / f"{PROJECT_SLUG}_{language_item['code']}_final.mp4"

    final_clip.write_videofile(
        str(raw_output),
        fps=FPS,
        codec="libx264",
        audio_codec="aac",
        bitrate="10000k",
        audio_bitrate="192k",
        preset="medium",
        threads=4,
    )

    subtitle_filter_path = (
        str(subtitle_path)
        .replace("\\", "/")
        .replace(":", "\\:")
        .replace("'", "\\'")
    )
    style = "FontName=Arial,FontSize=30,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Shadow=1,MarginV=48"
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(raw_output),
                "-vf",
                f"subtitles={subtitle_filter_path}:force_style='{style}'",
                "-c:v",
                "libx264",
                "-preset",
                "slow",
                "-crf",
                "18",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-af",
                "loudnorm=I=-16:TP=-1.5:LRA=11",
                str(final_output),
            ],
            check=True,
        )
    except Exception as exc:
        print(f"[warn] Subtitle burn-in failed, copying raw output instead: {exc}")
        shutil.copy2(raw_output, final_output)

    final_clip.close()
    for clip in clips:
        clip.close()
    if bgm_track is not None:
        bgm_track.close()

    return final_output


def write_enhanced_story(scenes: list) -> Path:
    destination = META_DIR / "enhanced_scenes.json"
    destination.write_text(json.dumps(scenes, indent=2, ensure_ascii=False), encoding="utf-8")
    return destination


def main() -> None:
    api_key = require_api_key()
    ensure_directories()

    scenes = enhance_scenes(api_key, STORY["scenes"])
    enhanced_story_path = write_enhanced_story(scenes)
    youtube_package = generate_youtube_package(api_key, scenes)
    youtube_files = write_youtube_package(youtube_package)

    first_scene_image = None
    for scene in scenes:
        scene["image_path"] = str(download_scene_image(api_key, scene))
        if first_scene_image is None:
            first_scene_image = Path(scene["image_path"])
        time.sleep(0.20)

    thumbnail_path = create_thumbnail(api_key, youtube_package, fallback_image=first_scene_image)

    subtitles = {}
    outputs = {}

    for language_item in LANGUAGE_META:
        audio_paths = []
        for scene in scenes:
            voice_text = scene.get(language_item["code"]) or scene.get("en") or scene.get("text") or ""
            audio_path = synthesize_voice(api_key, voice_text, language_item, scene["id"])
            scene[f"audio_{language_item['code']}"] = str(audio_path)
            audio_paths.append(audio_path)
            time.sleep(0.10)

        try:
            subtitle_path = transcribe_to_srt(api_key, audio_paths, language_item, scenes)
        except Exception as exc:
            print(f"[warn] STT failed for {language_item['code']}: {exc}")
            subtitle_path = fallback_srt(scenes, language_item["code"])

        subtitles[language_item["code"]] = str(subtitle_path)
        outputs[language_item["code"]] = str(assemble_video(scenes, language_item, subtitle_path, youtube_package))

    manifest = {
        "storyTitle": STORY["title"],
        "youtubeTitle": youtube_package["title"],
        "model": MODEL,
        "languages": [item["code"] for item in LANGUAGE_META],
        "thumbnail": str(thumbnail_path),
        "seoFiles": youtube_files,
        "enhancedStory": str(enhanced_story_path),
        "outputs": outputs,
        "subtitles": subtitles,
        "bgmPath": SETTINGS.get("bgmPath") or "",
        "bgmVolume": float(SETTINGS.get("bgmVolume", DEFAULT_BGM_VOLUME)),
        "musicMood": youtube_package.get("music_mood"),
    }
    (ROOT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    print("")
    print("VideoFactory export completed.")
    print(f"Thumbnail: {thumbnail_path}")
    print(f"Title file: {youtube_files['title']}")
    print(f"Description file: {youtube_files['description']}")
    print(f"Hashtags file: {youtube_files['hashtags']}")
    for code, output in outputs.items():
        print(f"Video {code}: {output}")


if __name__ == "__main__":
    main()
`;

  return {
    filename,
    script,
  };
}
