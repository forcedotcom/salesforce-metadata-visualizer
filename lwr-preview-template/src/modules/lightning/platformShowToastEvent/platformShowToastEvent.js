/**
 * Mock ShowToastEvent for local LWC preview
 * This mimics the Salesforce ShowToastEvent API
 */
export class ShowToastEvent extends CustomEvent {
  constructor(config) {
    super("lightning__showtoast", {
      composed: true,
      cancelable: true,
      bubbles: true,
      detail: config,
    });

    // Store config for debugging
    this.config = config;

    // Log toast in console for debugging
    const variant = config.variant || "info";
    const icon =
      {
        success: "✅",
        error: "❌",
        warning: "⚠️",
        info: "ℹ️",
      }[variant] || "ℹ️";

    console.log(`${icon} Toast (${variant}):`, config.title, config.message);

    // Show browser notification for better visibility
    if (config.title || config.message) {
      this.showBrowserToast(config);
    }
  }

  showBrowserToast(config) {
    // Create a simple toast overlay
    const toast = document.createElement("div");
    toast.className = `lwc-toast lwc-toast-${config.variant || "info"}`;
    toast.innerHTML = `
      <div class="lwc-toast-content">
        <strong>${config.title || ""}</strong>
        ${config.message ? `<p>${config.message}</p>` : ""}
      </div>
    `;

    // Add styles if not already present
    if (!document.getElementById("lwc-toast-styles")) {
      const style = document.createElement("style");
      style.id = "lwc-toast-styles";
      style.textContent = `
        .lwc-toast {
          position: fixed;
          top: 20px;
          right: 20px;
          min-width: 300px;
          max-width: 500px;
          padding: 16px;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.3);
          z-index: 10000;
          animation: slideIn 0.3s ease-out;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        .lwc-toast-success {
          background: #4caf50;
          color: white;
        }
        .lwc-toast-error {
          background: #f44336;
          color: white;
        }
        .lwc-toast-warning {
          background: #ff9800;
          color: white;
        }
        .lwc-toast-info {
          background: #2196f3;
          color: white;
        }
        .lwc-toast-content strong {
          display: block;
          margin-bottom: 4px;
          font-size: 16px;
        }
        .lwc-toast-content p {
          margin: 0;
          font-size: 14px;
          opacity: 0.9;
        }
        @keyframes slideIn {
          from {
            transform: translateX(400px);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
      `;
      document.head.appendChild(style);
    }

    document.body.appendChild(toast);

    // Auto-remove after 3 seconds
    setTimeout(() => {
      toast.style.animation = "slideIn 0.3s ease-out reverse";
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }
}
