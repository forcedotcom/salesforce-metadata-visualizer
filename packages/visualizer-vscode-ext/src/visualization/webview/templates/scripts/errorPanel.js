/**
 * Error panel script: copyError and retryVisualization for webview.
 * Inlined at build time; runs in webview context (window.getHostApi()).
 */
(function () {
  const vscode = window.getHostApi();

  window.copyError = function copyError() {
    const item = document.querySelector('.error-item');
    if (!item) {
      vscode.postMessage({ type: 'COPY_STACK_TRACE', payload: '' });
      return;
    }
    const errorBox = item.querySelector('.error-box');
    const stackTrace = item.querySelector('.stack-trace-box pre');
    let textToCopy = '';
    if (errorBox) {
      textToCopy += (errorBox.textContent || '') + '\n';
    }
    if (stackTrace) {
      textToCopy += 'Stack Trace:\n' + (stackTrace.textContent || '');
    }
    vscode.postMessage({
      type: 'COPY_STACK_TRACE',
      payload: textToCopy.trim(),
    });
  };

  window.retryVisualization = function retryVisualization() {
    vscode.postMessage({ type: 'RETRY_VISUALIZATION' });
  };

  window.closeVisualizer = function closeVisualizer() {
    vscode.postMessage({ type: 'CLOSE_VISUALIZER' });
  };
})();
