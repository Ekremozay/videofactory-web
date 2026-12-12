export function TabNav({ activeTab, items, onChange }) {
  return (
    <div className="tab-nav" role="tablist" aria-label="VideoFactory sections">
      {items.map((item) => {
        const isActive = item.id === activeTab;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`tab-button${isActive ? " tab-button-active" : ""}`}
            onClick={() => onChange(item.id)}
          >
            <span className="tab-button-title">{item.label}</span>
            {item.meta ? <span className="tab-button-meta">{item.meta}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
