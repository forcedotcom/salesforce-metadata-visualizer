/**
 * Base Scripts for All Visualizers
 * 
 * Common functionality available to all visualizer types.
 */

// Message passing helper
function sendMessage(command, payload) {
    vscode.postMessage({
        command: command,
        payload: payload
    });
}

// Log helper (sends logs to extension)
function log(level, message, data) {
    sendMessage('log', {
        level: level,
        message: message,
        data: data
    });
}

// Handle messages from extension
window.addEventListener('message', event => {
    const message = event.data;
    
    // Dispatch to visualizer-specific handler if it exists
    if (typeof window.onVisualizerMessage === 'function') {
        window.onVisualizerMessage(message);
    }
});

// Save state helper
function saveState(state) {
    vscode.setState(state);
}

// Restore state helper
function restoreState() {
    return vscode.getState();
}

// Notify extension that webview is ready
document.addEventListener('DOMContentLoaded', () => {
    sendMessage('webviewReady', {
        timestamp: new Date().toISOString()
    });
});

// Error handler
window.addEventListener('error', (event) => {
    log('error', 'Webview error', {
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno
    });
});

// Export utilities to global scope
window.visualizerUtils = {
    sendMessage,
    log,
    saveState,
    restoreState
};

