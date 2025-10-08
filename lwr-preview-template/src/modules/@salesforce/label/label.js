/**
 * Mock @salesforce/label module for local LWC preview
 * Returns mock labels for custom labels
 */

const labelProxy = new Proxy(
  {},
  {
    get(target, labelName) {
      if (typeof labelName === "string") {
        console.log(`🏷️ Custom Label (mock): ${labelName}`);
        return `[Label: ${labelName}]`;
      }
      return target[labelName];
    },
  }
);

export default labelProxy;
