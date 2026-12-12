export function ScenesPanel({
  story,
  jsonDraft,
  onJsonDraftChange,
  onImportJson,
  onTitleChange,
  onAddScene,
  onSceneChange,
  onRemoveScene,
}) {
  return (
    <div className="panel-stack">
      <section className="panel-card panel-card-tight">
        <div className="field-grid field-grid-single">
          <label className="field">
            <span className="field-label">Story title</span>
            <input
              className="field-input"
              value={story.title}
              onChange={(event) => onTitleChange(event.target.value)}
              placeholder="Video title"
            />
          </label>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Import JSON</h2>
            <p>Paste a story object with title and scenes. Extra scene fields are preserved.</p>
          </div>
          <button type="button" className="secondary-button" onClick={onImportJson}>
            Import into editor
          </button>
        </div>
        <textarea
          className="json-area"
          value={jsonDraft}
          onChange={(event) => onJsonDraftChange(event.target.value)}
          placeholder='{"title":"Story title","scenes":[{"text":"Narration","prompt":"Scene prompt","duration":8}]}'
        />
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Scene editor</h2>
            <p>Build each scene with narration, prompt, timing, and optional metadata.</p>
          </div>
          <button type="button" className="primary-button" onClick={onAddScene}>
            Add scene
          </button>
        </div>

        <div className="scene-list">
          {story.scenes.map((scene) => (
            <article key={scene.id} className="scene-card">
              <div className="scene-card-head">
                <div>
                  <span className="eyebrow">Scene {scene.id}</span>
                  <h3>{scene.text || "Untitled scene"}</h3>
                </div>
                <button type="button" className="ghost-button" onClick={() => onRemoveScene(scene.id)}>
                  Remove
                </button>
              </div>

              <div className="field-grid">
                <label className="field field-span-two">
                  <span className="field-label">Narration text</span>
                  <textarea
                    className="field-textarea"
                    value={scene.text}
                    onChange={(event) => onSceneChange(scene.id, "text", event.target.value)}
                    placeholder="Narration or dialog"
                  />
                </label>

                <label className="field field-span-two">
                  <span className="field-label">Image prompt</span>
                  <textarea
                    className="field-textarea field-textarea-short"
                    value={scene.prompt}
                    onChange={(event) => onSceneChange(scene.id, "prompt", event.target.value)}
                    placeholder="Describe the shot you want SDXL to generate"
                  />
                </label>

                <label className="field">
                  <span className="field-label">Duration (seconds)</span>
                  <input
                    type="number"
                    min="2"
                    max="60"
                    className="field-input"
                    value={scene.duration}
                    onChange={(event) => onSceneChange(scene.id, "duration", event.target.value)}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Speaker</span>
                  <input
                    className="field-input"
                    value={scene.speaker || ""}
                    onChange={(event) => onSceneChange(scene.id, "speaker", event.target.value)}
                    placeholder="narrator"
                  />
                </label>

                <label className="field">
                  <span className="field-label">Source locale</span>
                  <input
                    className="field-input"
                    value={scene.locale || ""}
                    onChange={(event) => onSceneChange(scene.id, "locale", event.target.value)}
                    placeholder="en or tr"
                  />
                </label>

                <label className="field">
                  <span className="field-label">BGM tag</span>
                  <input
                    className="field-input"
                    value={scene.bgm || ""}
                    onChange={(event) => onSceneChange(scene.id, "bgm", event.target.value)}
                    placeholder="calm_piano"
                  />
                </label>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={Boolean(scene.trailer)}
                  onChange={(event) => onSceneChange(scene.id, "trailer", event.target.checked)}
                />
                <span>Mark this scene for trailer use</span>
              </label>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
