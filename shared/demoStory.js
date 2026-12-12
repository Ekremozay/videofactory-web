import { createDefaultVoices } from "./lemonfox.js";

export const DEMO_STORY = {
  title: "Vanishing Flight",
  scenes: [
    {
      id: 1,
      text: "A quiet passenger steps into a rain-soaked airport terminal and disappears into aviation history.",
      prompt: "1970s airport terminal at night, rain on glass, lone traveler in dark suit, cinematic photorealistic",
      duration: 9,
      locale: "en",
      trailer: false,
    },
    {
      id: 2,
      text: "He pays cash for a one-way ticket, avoiding attention while every detail sharpens the mystery.",
      prompt: "close-up ticket counter exchange, cash in hand, amber light, tense thriller framing, cinematic photorealistic",
      duration: 8,
      locale: "en",
      trailer: true,
    },
    {
      id: 3,
      text: "Mid-flight, a note changes the mood in the cabin and turns an ordinary route into a legend.",
      prompt: "rear airplane cabin, flight attendant reading a note, suspenseful side lighting, cinematic photorealistic",
      duration: 10,
      locale: "en",
      trailer: false,
    },
  ],
};

export const DEFAULT_SETTINGS = {
  languages: ["en", "es"],
  voices: createDefaultVoices(["en", "es"]),
  ttsFormat: "mp3",
  ttsSpeed: 0.95,
  bgmVolume: 0.2,
  bgmPath: "",
};
