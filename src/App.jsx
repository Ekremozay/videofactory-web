import { useEffect, useState } from "react";
import { ConfigPanel } from "./components/ConfigPanel.jsx";
import { ExportPanel } from "./components/ExportPanel.jsx";
import { PromptChecksPanel } from "./components/PromptChecksPanel.jsx";
import { ScenesPanel } from "./components/ScenesPanel.jsx";
import { StatusPill } from "./components/StatusPill.jsx";
import { TabNav } from "./components/TabNav.jsx";
import { DEFAULT_SETTINGS, DEMO_STORY } from "../shared/demoStory.js";
import {
  createDefaultVoices,
  DURATION_LIMITS,
  LF_MODEL,
  SUPPORTED_TTS_LOCALES,
} from "../shared/lemonfox.js";
import { parseStoryInput } from "../shared/schema.js";

const TAB_ITEMS = [
  { id: "scenes", label: "Scenes" },
  { id: "configure", label: "Configure" },
  { id: "checks", label: "Prompt Checks" },
  { id: "export", label: "Export" },
];

function buildPayload(story, settings) {
  return {
    story,
    settings,
  };
}

async function readJson(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error?.message || response.statusText || "Request failed.");
  }
  return payload;
}

export default function App() {
  const [activeTab, setActiveTab] = useState("scenes");
  const [story, setStory] = useState(DEMO_STORY);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [jsonDraft, setJsonDraft] = useState(JSON.stringify(DEMO_STORY, null, 2));

  const [envState, setEnvState] = useState({
    loading: true,
    apiConfigured: false,
    model: LF_MODEL,
    error: "",
  });

  const [promptMode, setPromptMode] = useState("both");
  const [promptBusy, setPromptBusy] = useState(false);
  const [promptError, setPromptError] = useState("");
  const [promptResults, setPromptResults] = useState(null);

  const [enhanceBusy, setEnhanceBusy] = useState(false);
  const [enhanceError, setEnhanceError] = useState("");
  const [enhancedScenes, setEnhancedScenes] = useState([]);

  const [scriptState, setScriptState] = useState({
    busy: false,
    error: "",
    filename: "",
    script: "",
  });
  const [copyConfirmed, setCopyConfirmed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadMeta() {
      try {
        const response = await fetch("/api/meta");
        const payload = await readJson(response);
        if (!cancelled) {
          setEnvState({
            loading: false,
            apiConfigured: payload.apiConfigured,
            model: payload.model,
            error: "",
          });
        }
      } catch (error) {
        if (!cancelled) {
          setEnvState({
            loading: false,
            apiConfigured: false,
            model: LF_MODEL,
            error: error.message,
          });
        }
      }
    }

    loadMeta();
    return () => {
      cancelled = true;
    };
  }, []);

  const totalDuration = story.scenes.reduce((sum, scene) => sum + Number(scene.duration || 0), 0);

  function updateStoryTitle(nextTitle) {
    setStory((current) => ({ ...current, title: nextTitle }));
  }

  function addScene() {
    setStory((current) => {
      const nextId = current.scenes.length ? Math.max(...current.scenes.map((scene) => scene.id)) + 1 : 1;
      return {
        ...current,
        scenes: [
          ...current.scenes,
          {
            id: nextId,
            text: "",
            prompt: "",
            duration: 8,
            locale: "en",
            speaker: "narrator",
            bgm: "",
            trailer: false,
          },
        ],
      };
    });
  }

  function removeScene(sceneId) {
    setStory((current) => ({
      ...current,
      scenes: current.scenes.filter((scene) => scene.id !== sceneId),
    }));
  }

  function updateScene(sceneId, field, value) {
    setStory((current) => ({
      ...current,
      scenes: current.scenes.map((scene) => {
        if (scene.id !== sceneId) {
          return scene;
        }

        if (field === "duration") {
          return {
            ...scene,
            duration: value === "" ? "" : Number(value),
          };
        }

        return {
          ...scene,
          [field]: value,
        };
      }),
    }));
  }

  function importJson() {
    try {
      const parsed = JSON.parse(jsonDraft);
      const nextStory = parseStoryInput(parsed);
      setStory(nextStory);
      setActiveTab("scenes");
    } catch (error) {
      setPromptError("");
      setEnhanceError(`JSON import failed: ${error.message}`);
      setActiveTab("scenes");
    }
  }

  function toggleLanguage(code) {
    setSettings((current) => {
      const exists = current.languages.includes(code);
      const nextLanguages = exists
        ? current.languages.filter((item) => item !== code)
        : [...current.languages, code];

      return {
        ...current,
        languages: nextLanguages,
        voices: {
          ...createDefaultVoices(nextLanguages),
          ...current.voices,
        },
      };
    });
  }

  function updateVoice(code, value) {
    setSettings((current) => ({
      ...current,
      voices: {
        ...current.voices,
        [code]: value,
      },
    }));
  }

  function updateSetting(field, value) {
    setSettings((current) => {
      if (field === "ttsSpeed" || field === "bgmVolume") {
        return {
          ...current,
          [field]: Number(value),
        };
      }

      return {
        ...current,
        [field]: value,
      };
    });
  }

  async function runPromptChecks() {
    setPromptBusy(true);
    setPromptError("");
    setEnhanceError("");

    try {
      const response = await fetch("/api/prompt-check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...buildPayload(story, settings),
          mode: promptMode,
        }),
      });
      const payload = await readJson(response);
      setPromptResults(payload);
    } catch (error) {
      setPromptError(error.message);
    } finally {
      setPromptBusy(false);
    }
  }

  async function previewEnhancement() {
    setEnhanceBusy(true);
    setEnhanceError("");

    try {
      const response = await fetch("/api/pipeline/enhance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildPayload(story, settings)),
      });
      const payload = await readJson(response);
      setEnhancedScenes(payload.enhancedScenes || []);
    } catch (error) {
      setEnhanceError(error.message);
    } finally {
      setEnhanceBusy(false);
    }
  }

  async function exportScript() {
    setScriptState((current) => ({
      ...current,
      busy: true,
      error: "",
    }));

    try {
      const response = await fetch("/api/pipeline/export-script", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildPayload(story, settings)),
      });
      const payload = await readJson(response);
      setScriptState({
        busy: false,
        error: "",
        filename: payload.filename,
        script: payload.script,
      });
    } catch (error) {
      setScriptState({
        busy: false,
        error: error.message,
        filename: "",
        script: "",
      });
    }
  }

  async function copyScript() {
    if (!scriptState.script) {
      return;
    }

    await navigator.clipboard.writeText(scriptState.script);
    setCopyConfirmed(true);
    window.setTimeout(() => setCopyConfirmed(false), 1600);
  }

  function downloadScript() {
    if (!scriptState.script) {
      return;
    }

    const blob = new Blob([scriptState.script], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = scriptState.filename || "videofactory_pipeline.py";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="app-shell">
      <header className="hero-card">
        <div className="hero-copy">
          <span className="eyebrow">LemonFox video pipeline</span>
          <h1>VideoFactory</h1>
          <p>
            Build multi-language scene packs, test prompts one by one, preview backend enhancement output, and export
            a local Python pipeline without leaking your API key into the browser.
          </p>
        </div>
        <div className="hero-stats">
          <div className="hero-stat">
            <span>Scenes</span>
            <strong>{story.scenes.length}</strong>
          </div>
          <div className="hero-stat">
            <span>Total runtime</span>
            <strong>{(totalDuration / 60).toFixed(1)} min</strong>
          </div>
          <div className="hero-stat">
            <span>Allowed duration</span>
            <strong>
              {DURATION_LIMITS.min}-{DURATION_LIMITS.max}s
            </strong>
          </div>
          <div className="hero-stat">
            <span>Server</span>
            <StatusPill status={envState.apiConfigured ? "ok" : "warning"}>
              {envState.loading ? "loading" : envState.apiConfigured ? "ready" : "static only"}
            </StatusPill>
          </div>
        </div>
      </header>

      <TabNav activeTab={activeTab} items={TAB_ITEMS} onChange={setActiveTab} />

      {activeTab === "scenes" ? (
        <ScenesPanel
          story={story}
          jsonDraft={jsonDraft}
          onJsonDraftChange={setJsonDraft}
          onImportJson={importJson}
          onTitleChange={updateStoryTitle}
          onAddScene={addScene}
          onSceneChange={updateScene}
          onRemoveScene={removeScene}
        />
      ) : null}

      {activeTab === "configure" ? (
        <ConfigPanel
          envState={envState}
          settings={settings}
          locales={SUPPORTED_TTS_LOCALES}
          onToggleLanguage={toggleLanguage}
          onVoiceChange={updateVoice}
          onSettingChange={updateSetting}
        />
      ) : null}

      {activeTab === "checks" ? (
        <PromptChecksPanel
          mode={promptMode}
          onModeChange={setPromptMode}
          onRunChecks={runPromptChecks}
          results={promptResults}
          busy={promptBusy}
          error={promptError}
          apiConfigured={envState.apiConfigured}
        />
      ) : null}

      {activeTab === "export" ? (
        <ExportPanel
          apiConfigured={envState.apiConfigured}
          enhancedScenes={enhancedScenes}
          enhanceBusy={enhanceBusy}
          enhanceError={enhanceError}
          onPreviewEnhancement={previewEnhancement}
          scriptState={scriptState}
          onExportScript={exportScript}
          onCopyScript={copyScript}
          onDownloadScript={downloadScript}
          copyConfirmed={copyConfirmed}
        />
      ) : null}
    </div>
  );
}
