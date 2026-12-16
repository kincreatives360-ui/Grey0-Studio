'use client';

import React from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { useStudioStore } from '@/store/useStudioStore';
import { useUIStore } from '@/store/useUIStore';

interface State {
  error: Error | null;
}

/**
 * Top-level safety net around the editor shell so an unexpected runtime or
 * WebGL error surfaces a recoverable reset action instead of a blank screen.
 */
export default class EditorErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('EditorErrorBoundary caught error:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--bg, #0d0d10)',
          color: 'var(--fg, #f4f4f5)',
        }}
      >
        <div
          style={{
            maxWidth: 420,
            padding: 20,
            borderRadius: 12,
            border: '1px solid var(--line, rgba(255,255,255,0.12))',
            background: 'var(--card, #18181b)',
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
            Something went wrong in the editor
          </div>
          <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 14, wordBreak: 'break-word' }}>
            {this.state.error.message || 'An unexpected rendering error occurred.'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn solid"
              onClick={() => this.setState({ error: null })}
            >
              Try again
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                useSceneStore.getState().blankScene();
                if (useUIStore.getState().nav === 'studio') {
                  useStudioStore.getState().resetStudio();
                }
                this.setState({ error: null });
              }}
            >
              Reset to blank scene
            </button>
          </div>
        </div>
      </div>
    );
  }
}
