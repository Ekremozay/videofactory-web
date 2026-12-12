import { makeClientPreview } from "../../shared/lemonfox.js";

export function ConfigPanel({
  envState,
  settings,
  locales,
  onToggleLanguage,
  onVoiceChange,
  onSettingChange,
}) {
  return (
    <div className="panel-stack">
      <section className="panel-card panel-card-highlight">
        <div className="panel-header">
          <div>
            <h2>Backend status</h2>
            <p>Live prompt checks and LLM enhancement use the Express server environment.</p>
          </div>
          <span className={`env-pill${envState.apiConfigured ? " env-pill-good" : " env-pill-warning"}`}>
            {envState.apiConfigured ? "LemonFox key detected" : "Missing LemonFox key"}
          </span>
        </div>
        <p className="callout-copy">
          {envState.error
            ? envState.error
            : envState.apiConfigured
              ? `Server model: ${envState.model}. Live prompt checks and enhancement previews are enabled.`
              : "Static checks and Python export still work. Add LEMONFOX_API_KEY in .env for live calls."}
        </p>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Output voice locales</h2>
            <p>
              Turkish voiceover is intentionally removed. Turkish story text is still valid as source material or metadata.
            </p>
          </div>
        </div>

        <div className="locale-grid">
          {locales.map((locale) => {
            const isSelected = settings.languages.includes(locale.code);
            return (
              <label
                key={locale.code}
                className={`locale-card${isSelected ? " locale-card-active" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleLanguage(locale.code)}
                />
                <span className="locale-label">{makeClientPreview(locale)}</span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Voices and audio settings</h2>
            <p>Voice inputs stay editable, so you can use a custom LemonFox voice name if needed.</p>
          </div>
        </div>

        <div className="voice-stack">
          {settings.languages.map((code) => {
            const locale = locales.find((item) => item.code === code);
            if (!locale) {
              return null;
            }

            return (
              <label key={code} className="field">
                <span className="field-label">{locale.label} voice</span>
                <input
                  className="field-input"
                  list={`voice-options-${code}`}
                  value={settings.voices[code] || ""}
                  onChange={(event) => onVoiceChange(code, event.target.value)}
                  placeholder={locale.defaultVoice}
                />
                <datalist id={`voice-options-${code}`}>
                  {locale.suggestedVoices.map((voice) => (
                    <option key={voice} value={voice} />
                  ))}
                </datalist>
              </label>
            );
          })}
        </div>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">TTS format</span>
            <select
              className="field-input"
              value={settings.ttsFormat}
              onChange={(event) => onSettingChange("ttsFormat", event.target.value)}
            >
              <option value="mp3">mp3</option>
              <option value="ogg">ogg</option>
              <option value="wav">wav</option>
            </select>
          </label>

          <label className="field">
            <span className="field-label">TTS speed</span>
            <input
              type="number"
              min="0.5"
              max="2"
              step="0.05"
              className="field-input"
              value={settings.ttsSpeed}
              onChange={(event) => onSettingChange("ttsSpeed", event.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">BGM volume</span>
            <input
              type="number"
              min="0"
              max="1"
              step="0.05"
              className="field-input"
              value={settings.bgmVolume}
              onChange={(event) => onSettingChange("bgmVolume", event.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">Optional BGM path</span>
            <input
              className="field-input"
              value={settings.bgmPath}
              onChange={(event) => onSettingChange("bgmPath", event.target.value)}
              placeholder="~/Music/background.mp3"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
