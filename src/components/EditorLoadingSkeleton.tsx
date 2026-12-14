'use client';

export default function EditorLoadingSkeleton() {
  return (
    <div className="skeleton-editor-shell" aria-label="Loading interface" aria-busy="true">
      {/* Top Header Bar Skeleton */}
      <header className="skeleton-header">
        <div className="skeleton-header-left">
          <div className="skeleton-pill skeleton-logo-mark" />
          <div className="skeleton-line skeleton-title-text" />
        </div>
        <div className="skeleton-header-center">
          <div className="skeleton-pill skeleton-nav-item active" />
          <div className="skeleton-pill skeleton-nav-item" />
          <div className="skeleton-pill skeleton-nav-item" />
          <div className="skeleton-pill skeleton-nav-item" />
        </div>
        <div className="skeleton-header-right">
          <div className="skeleton-pill skeleton-badge" />
          <div className="skeleton-pill skeleton-btn-primary" />
        </div>
      </header>

      {/* Main Workspace Skeleton */}
      <div className="skeleton-workspace">
        {/* Rail Dock */}
        <div className="skeleton-rail">
          <div className="skeleton-icon-btn" />
          <div className="skeleton-icon-btn active" />
          <div className="skeleton-icon-btn" />
          <div className="skeleton-icon-btn" />
          <div className="skeleton-icon-btn" />
        </div>

        {/* Templates / Left Panel */}
        <div className="skeleton-panel skeleton-panel-left">
          <div className="skeleton-panel-header">
            <div className="skeleton-line w-2-3" />
            <div className="skeleton-pill sm" />
          </div>
          <div className="skeleton-input" />
          <div className="skeleton-grid-2">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        </div>

        {/* Central Stage Canvas */}
        <div className="skeleton-stage-container">
          <div className="skeleton-stage-canvas">
            <div className="skeleton-stage-loader">
              <div className="skeleton-spinner" />
              <div className="skeleton-stage-brand">GREY0 STUDIO</div>
              <div className="skeleton-stage-status">Loading interface & motion engine...</div>
            </div>
          </div>
        </div>

        {/* Controls / Right Panel */}
        <div className="skeleton-panel skeleton-panel-right">
          <div className="skeleton-panel-header">
            <div className="skeleton-line w-1-2" />
          </div>
          <div className="skeleton-control-row">
            <div className="skeleton-line w-1-3" />
            <div className="skeleton-slider" />
          </div>
          <div className="skeleton-control-row">
            <div className="skeleton-line w-1-3" />
            <div className="skeleton-slider" />
          </div>
          <div className="skeleton-control-row">
            <div className="skeleton-line w-1-2" />
            <div className="skeleton-pill sm" />
          </div>
          <div className="skeleton-divider" />
          <div className="skeleton-control-row">
            <div className="skeleton-line w-2-3" />
            <div className="skeleton-input" />
          </div>
        </div>
      </div>

      {/* Bottom Timeline Dock */}
      <div className="skeleton-timeline">
        <div className="skeleton-timeline-bar">
          <div className="skeleton-icon-btn sm" />
          <div className="skeleton-line w-1-4" />
          <div className="skeleton-timeline-track" />
          <div className="skeleton-line w-1-6" />
        </div>
      </div>
    </div>
  );
}
