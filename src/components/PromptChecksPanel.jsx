import { StatusPill } from "./StatusPill.jsx";

function MessageList({ messages }) {
  return (
    <ul className="message-list">
      {messages.map((message, index) => (
        <li key={`${message.text}-${index}`} className={`message-item message-item-${message.level}`}>
          {message.text}
        </li>
      ))}
    </ul>
  );
}

export function PromptChecksPanel({
  mode,
  onModeChange,
  onRunChecks,
  results,
  busy,
  error,
  apiConfigured,
}) {
  const liveDisabled = !apiConfigured && mode !== "static";

  return (
    <div className="panel-stack">
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Prompt checks</h2>
            <p>Run static checks, live LemonFox smoke tests, or both. SDXL previews are requested per scene.</p>
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={onRunChecks}
            disabled={busy || liveDisabled}
          >
            {busy ? "Running checks..." : "Run prompt checks"}
          </button>
        </div>

        <div className="mode-switch">
          {["static", "live", "both"].map((item) => (
            <button
              key={item}
              type="button"
              className={`mode-button${item === mode ? " mode-button-active" : ""}`}
              onClick={() => onModeChange(item)}
            >
              {item}
            </button>
          ))}
        </div>

        {!apiConfigured ? (
          <p className="inline-note">
            Live mode needs LEMONFOX_API_KEY on the server. Static mode is still available.
          </p>
        ) : null}

        {error ? <p className="error-note">{error}</p> : null}
      </section>

      {results ? (
        <>
          <section className="panel-card">
            <div className="panel-header">
              <div>
                <h2>Chat smoke result</h2>
                <p>Verifies that the enhancement prompt returns valid JSON instead of free-form text.</p>
              </div>
              <StatusPill status={results.chatCheck.status}>
                {results.chatCheck.parsed === true ? "parsed" : results.chatCheck.status}
              </StatusPill>
            </div>
            <MessageList messages={results.chatCheck.messages || []} />
          </section>

          <section className="panel-card">
            <div className="panel-header">
              <div>
                <h2>Scene-by-scene results</h2>
                <p>Every image prompt gets its own status and optional SDXL preview URL.</p>
              </div>
            </div>
            <div className="scene-check-grid">
              {results.sceneChecks.map((scene) => (
                <article key={scene.sceneId} className="scene-check-card">
                  <div className="scene-check-head">
                    <div>
                      <span className="eyebrow">Scene {scene.sceneId}</span>
                      <p className="scene-check-prompt">{scene.prompt || "No prompt set."}</p>
                    </div>
                    <StatusPill status={scene.status}>{scene.status}</StatusPill>
                  </div>

                  {scene.previewUrl ? (
                    <a
                      className="preview-link"
                      href={scene.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open preview
                    </a>
                  ) : null}

                  <MessageList messages={scene.messages || []} />
                </article>
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="panel-card panel-card-empty">
          <h2>No checks yet</h2>
          <p>Choose a mode and run prompt checks to inspect chat parsing and each SDXL prompt.</p>
        </section>
      )}
    </div>
  );
}
