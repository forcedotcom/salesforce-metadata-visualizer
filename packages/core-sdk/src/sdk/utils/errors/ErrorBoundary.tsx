/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import React from 'react';
import { ErrorCategory } from '../../contracts/types/PluginError.js';
import { ErrorBuilder } from './ErrorBuilder.js';

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

/**
 * Report a React error to the framework (shared logic).
 */
function reportReactError(error: Error, errorInfo: React.ErrorInfo): void {
  ErrorBuilder.create()
    .category(ErrorCategory.Rendering)
    .message(error.message)
    .stackTrace(error.stack)
    .context({
      componentStack: errorInfo.componentStack,
      errorName: error.name,
    })
    .send();
  console.error('[ErrorBoundary] Rendering error:', error, errorInfo);
}

/**
 * Minimal error fallback; error is already reported to the host via ErrorBuilder.
 */
function ErrorFallbackUI({ error }: { error?: Error }): React.ReactElement {
  return (
    <>
      <p>Something went wrong. Check the error panel for details.</p>
      {error && (
        <>
          {error.message && <p>{error.message}</p>}
          {error.stack && <pre>{error.stack}</pre>}
        </>
      )}
    </>
  );
}

/**
 * Standalone React Error Boundary component
 *
 * This component can be used directly in JSX to wrap sections of your UI.
 *
 * @example
 * ```typescript
 * <ErrorBoundary>
 *   <ObjectDiagram data={data} />
 * </ErrorBoundary>
 * ```
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    reportReactError(error, errorInfo);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return <ErrorFallbackUI error={this.state.error} />;
    }
    return this.props.children;
  }
}
