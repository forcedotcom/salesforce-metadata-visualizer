/**
 * Mock Navigation Mixin for local LWC preview
 * This mimics the Salesforce NavigationMixin API
 */

// Navigation types
export const NavigationMixin = (Base) => {
  return class extends Base {
    [NavigationMixin.Navigate](pageReference, replace) {
      console.log("🔗 Navigation (mock):", pageReference);
      console.log("Replace:", replace);

      // Log what would happen in Salesforce
      if (pageReference.type === "standard__recordPage") {
        console.log(
          `Would navigate to record: ${pageReference.attributes.recordId}`
        );
      } else if (pageReference.type === "standard__objectPage") {
        console.log(
          `Would navigate to object: ${pageReference.attributes.objectApiName}`
        );
      } else if (pageReference.type === "standard__navItemPage") {
        console.log(
          `Would navigate to nav item: ${pageReference.attributes.apiName}`
        );
      } else if (pageReference.type === "standard__webPage") {
        console.log(`Would open URL: ${pageReference.attributes.url}`);
      }

      // Show a toast
      this.showNavigationToast(pageReference);
    }

    showNavigationToast(pageReference) {
      const toast = document.createElement("div");
      toast.className = "lwc-nav-toast";
      toast.innerHTML = `
        <div class="lwc-nav-toast-content">
          <strong>🔗 Navigation (Preview Mode)</strong>
          <p>Type: ${pageReference.type}</p>
          <p>Details: ${JSON.stringify(
            pageReference.attributes || {},
            null,
            2
          )}</p>
          <small>In a real Salesforce org, this would navigate to the target page.</small>
        </div>
      `;

      // Add styles
      if (!document.getElementById("lwc-nav-toast-styles")) {
        const style = document.createElement("style");
        style.id = "lwc-nav-toast-styles";
        style.textContent = `
          .lwc-nav-toast {
            position: fixed;
            bottom: 20px;
            right: 20px;
            min-width: 350px;
            max-width: 500px;
            padding: 16px;
            background: #1976d2;
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            z-index: 10000;
            animation: slideUp 0.3s ease-out;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          }
          .lwc-nav-toast-content strong {
            display: block;
            margin-bottom: 8px;
            font-size: 16px;
          }
          .lwc-nav-toast-content p {
            margin: 4px 0;
            font-size: 14px;
            white-space: pre-wrap;
          }
          .lwc-nav-toast-content small {
            display: block;
            margin-top: 8px;
            opacity: 0.8;
            font-size: 12px;
          }
          @keyframes slideUp {
            from {
              transform: translateY(400px);
              opacity: 0;
            }
            to {
              transform: translateY(0);
              opacity: 1;
            }
          }
        `;
        document.head.appendChild(style);
      }

      document.body.appendChild(toast);

      setTimeout(() => {
        toast.style.animation = "slideUp 0.3s ease-out reverse";
        setTimeout(() => toast.remove(), 300);
      }, 5000);
    }
  };
};

// Add Navigate symbol
NavigationMixin.Navigate = Symbol("Navigate");

// Generate URL from page reference
export function generateUrl(pageReference) {
  console.log("🔗 Generate URL (mock):", pageReference);
  return Promise.resolve(`/mock-url/${pageReference.type}`);
}
