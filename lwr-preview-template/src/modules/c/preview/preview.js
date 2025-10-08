import { LightningElement } from "lwc";

export default class Preview extends LightningElement {
  componentConstructor = null;
  componentName = "";
  namespace = "";
  errorMessage = "";

  async connectedCallback() {
    try {
      // Inject SLDS CSS if not already present
      this.injectSLDS();

      // Parse URL to get component name
      const url = new URL(window.location.href);
      const pathParts = url.pathname.split("/").filter((p) => p);

      // Extract namespace and componentName from path
      // Path format: /preview/c/todoApp
      if (pathParts.length >= 3 && pathParts[0] === "preview") {
        this.namespace = pathParts[1];
        this.componentName = pathParts[2];
      }

      console.log("Preview component loaded");
      console.log("Full path:", url.pathname);
      console.log("Path parts:", pathParts);
      console.log("Namespace:", this.namespace);
      console.log("Component:", this.componentName);

      // Dynamically import the component
      if (this.componentName && this.namespace) {
        const modulePath = `${this.namespace}/${this.componentName}`;
        console.log("🔍 Attempting to import module:", modulePath);
        console.log("🔍 Full URL:", window.location.href);

        try {
          console.log(`🔄 Starting import of ${modulePath}...`);
          const module = await import(modulePath);
          console.log("📦 Module loaded:", module);

          if (module && module.default) {
            this.componentConstructor = module.default;
            console.log("✅ Component imported successfully!");
            console.log("✅ Constructor:", this.componentConstructor.name);
          } else {
            throw new Error("Module loaded but has no default export");
          }
        } catch (importError) {
          console.error("❌ Failed to import component:", importError);
          console.error("❌ Error details:", {
            name: importError.name,
            message: importError.message,
            stack: importError.stack,
          });

          // Provide detailed error message
          this.errorMessage = `Failed to import ${modulePath}: ${importError.message}\n\nPossible causes:\n- Component not synced to LWR modules\n- LWR server needs restart\n- Component has syntax errors`;
        }
      } else {
        this.errorMessage =
          "Invalid URL format. Expected: /preview/c/componentName";
      }
    } catch (error) {
      console.error("❌ Error in preview component:", error);
      this.errorMessage = error.message;
    }
  }

  get fullComponentName() {
    return `${this.namespace}/${this.componentName}`;
  }

  get hasError() {
    return !!this.errorMessage;
  }

  get hasComponent() {
    return !!this.componentConstructor;
  }

  /**
   * Inject SLDS CSS into the page
   */
  injectSLDS() {
    // Check if already injected
    if (document.getElementById("slds-styles")) {
      return;
    }

    // Use SLDS from local assets
    const link = document.createElement("link");
    link.id = "slds-styles";
    link.rel = "stylesheet";
    link.href = "/assets/slds.css";
    document.head.appendChild(link);

    // Add slds-scope class to body
    if (!document.body.classList.contains("slds-scope")) {
      document.body.classList.add("slds-scope");
    }

    // Remove all default body margins/padding for pure preview
    document.body.style.margin = "0";
    document.body.style.padding = "0";
    document.body.style.border = "none";
    document.body.style.overflow = "auto";

    // Also reset html element
    document.documentElement.style.margin = "0";
    document.documentElement.style.padding = "0";
    document.documentElement.style.border = "none";

    console.log("✅ SLDS CSS injected with clean styling");
  }
}
