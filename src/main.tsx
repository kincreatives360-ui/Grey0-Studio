import { StrictMode, Component, type ReactNode, type ErrorInfo } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './studio.css';

// Silence Three.js deprecation / benign driver warnings
const originalWarn = console.warn;
console.warn = (...args: any[]) => {
  // Silence Three.js r183+ deprecation warning for THREE.Clock (emitted by R3F internal store)
  if (typeof args[0] === 'string' && args[0].includes('Clock: This module has been deprecated')) {
    return;
  }

  // Silence ANGLE/D3D HLSL compiler warnings in THREE.WebGLProgram (e.g. X4122 double precision representation warnings)
  const isProgramInfoLog = args.some(
    (arg) => typeof arg === 'string' && arg.includes('WebGLProgram: Program Info Log'),
  );
  if (isProgramInfoLog) {
    const hasPrecisionWarning = args.some(
      (arg) =>
        typeof arg === 'string' &&
        (arg.includes('X4122') ||
          arg.includes('cannot be represented accurately in double precision') ||
          arg.includes('X4008')),
    );
    if (hasPrecisionWarning) {
      const sanitizedArgs = args.map((arg) => {
        if (typeof arg !== 'string') return arg;
        return arg
          .split('\n')
          .filter(
            (line) =>
              !line.includes('X4122') &&
              !line.includes('cannot be represented accurately in double precision') &&
              !line.includes('X4008') &&
              !line.includes('floating point division by zero'),
          )
          .join('\n')
          .trim();
      });
      const remainingMeaningful = sanitizedArgs.filter(
        (arg) => typeof arg !== 'string' || (arg.length > 0 && !arg.includes('WebGLProgram: Program Info Log')),
      );
      if (remainingMeaningful.length === 0) {
        return;
      }
      return originalWarn.apply(console, sanitizedArgs);
    }
  }

  originalWarn.apply(console, args);
};

// Global unhandled promise rejection guard for non-critical media/resource fetches
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    // Prevent unhandled promise errors from crashing preview if caused by media/image decodes
    if (event.reason && (
      event.reason.name === 'AbortError' ||
      event.reason.name === 'NotAllowedError'
    )) {
      event.preventDefault();
    }
  });
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('App caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="editor-loading" style={{ flexDirection: 'column', gap: '16px', padding: '32px' }}>
          <div style={{ fontSize: '16px', fontWeight: '600' }}>Something went wrong loading the workspace.</div>
          <button
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              background: '#38bdf8',
              color: '#000',
              fontWeight: '600',
              border: 'none',
              cursor: 'pointer',
            }}
            onClick={() => window.location.reload()}
          >
            Reload Interface
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
