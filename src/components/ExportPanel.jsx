import { StatusPill } from "./StatusPill.jsx";

export function ExportPanel({
  apiConfigured,
  enhancedScenes,
  enhanceBusy,
  enhanceError,
  onPreviewEnhancement,
  scriptState,
  onExportScript,
  onCopyScript,
  onDownloadScript,
  copyConfirmed,
}) {
  return (
    <div className="panel-stack">
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Enhancement preview</h2>
            <p>Inspect parsed scene output from the backend before exporting the Python pipeline.</p>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={onPreviewEnhancement}
            disabled={enhanceBusy || !apiConfigured}
          >
            {enhanceBusy ? "Previewing..." : "Preview LLM enhancement"}
          </button>
        </div>
        {!apiConfigured ? (
          <p className="inline-note">Enhancement preview needs LEMONFOX_API_KEY in the backend environment.</p>
        ) : null}
        {enhanceError ? <p className="error-note">{enhanceError}</p> : null}

        {enhancedScenes.length ? (
          <div className="enhancement-list">
            {enhancedScenes.map((scene) => (
              <article key={scene.id} className="enhancement-card">
                <div className="scene-check-head">
                  <div>
                    <span className="eyebrow">Scene {scene.id}</span>
                    <p className="enhancement-copy">{scene.en || "No English narration returned."}</p>
                  </div>
                  <StatusPill status="ok">parsed</StatusPill>
                </div>
                <p className="enhancement-subtle">{scene.image_prompt || "No image_prompt returned."}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="inline-note">No enhancement preview loaded yet.</p>
        )}
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Python export</h2>
            <p>
              Generates a local pipeline that builds the final MP4, YouTube thumbnail, SEO title, description, and hashtags
              without embedding secrets into the browser.
            </p>
          </div>
          <button type="button" className="primary-button" onClick={onExportScript} disabled={scriptState.busy}>
            {scriptState.busy ? "Building export..." : "Generate Python export"}
          </button>
        </div>

        {scriptState.error ? <p className="error-note">{scriptState.error}</p> : null}

        {scriptState.script ? (
          <>
            <div className="script-actions">
              <span className="eyebrow">{scriptState.filename}</span>
              <div className="script-actions-row">
                <button type="button" className="ghost-button" onClick={onCopyScript}>
                  {copyConfirmed ? "Copied" : "Copy"}
                </button>
                <button type="button" className="ghost-button" onClick={onDownloadScript}>
                  Download
                </button>
              </div>
            </div>
            <pre className="script-preview">
              <code>{scriptState.script.slice(0, 5000)}{scriptState.script.length > 5000 ? "\n\n...truncated in preview..." : ""}</code>
            </pre>

            <div className="runbook">
              <h3>Local run steps</h3>
              <ol>
                <li>Create and activate a Python 3.11 virtual environment.</li>
                <li>Install Python packages: moviepy, pillow, requests, numpy.</li>
                <li>Export LEMONFOX_API_KEY in your shell.</li>
                <li>Optionally export REALESRGAN_BIN for AI upscaling before render.</li>
                <li>Make sure ffmpeg is installed and on PATH.</li>
                <li>Run the downloaded Python file to generate MP4, SRT, thumbnail, and SEO package files.</li>
              </ol>
            </div>
          </>
        ) : (
          <p className="inline-note">Generate a Python export to preview, copy, or download it.</p>
        )}
      </section>
    </div>
  );
}
