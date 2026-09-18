import { createContext, useContext, type ReactNode } from 'react';

/**
 * Opens an external URL through the embedding host. Inside a VS Code webview — where
 * `target="_blank"` anchors are inert — the handler typically posts a message to the
 * extension host, which performs the actual `vscode.env.openExternal(Uri.parse(href))`
 * (a webview cannot call the VS Code API directly).
 *
 * `href` is the developer-supplied URL from the action (expected to be an absolute
 * http(s) link). The host handler is responsible for validating the scheme and rejecting
 * unexpected ones (`javascript:`, `data:`, …) before opening it.
 */
export type OpenExternalLink = (href: string) => void;

const ExternalLinkContext = createContext<OpenExternalLink | undefined>(undefined);

/**
 * Registers a single host handler for external links. Any component that renders an
 * external `href` (e.g. `InlineAlert` actions) routes the click through it instead of
 * relying on default anchor navigation. Wrap the app (or the embedded panel) once:
 *
 * ```tsx
 * <ExternalLinkProvider
 *   onOpenExternalLink={(href) => vscodeApi.postMessage({ type: 'openExternal', href })}
 * >
 *   <ToolkitPanel … />
 * </ExternalLinkProvider>
 * ```
 *
 * The extension host receives that message and opens the URL, e.g.
 * `vscode.env.openExternal(vscode.Uri.parse(href))`.
 *
 * With no provider — or an `undefined` handler (e.g. a plain browser/Storybook build) —
 * links fall back to native `target="_blank"` navigation.
 */
export function ExternalLinkProvider({
  onOpenExternalLink,
  children,
}: {
  onOpenExternalLink?: OpenExternalLink;
  children: ReactNode;
}) {
  return (
    <ExternalLinkContext.Provider value={onOpenExternalLink}>
      {children}
    </ExternalLinkContext.Provider>
  );
}

/**
 * Returns the host external-link handler, or `undefined` when no provider is present.
 * Components rendering an external `href` should, when this is defined, route the click
 * through it (`event.preventDefault()` + `handler(href)`) rather than relying on default
 * anchor navigation — which is blocked inside VS Code webviews.
 */
export function useOpenExternalLink(): OpenExternalLink | undefined {
  return useContext(ExternalLinkContext);
}
