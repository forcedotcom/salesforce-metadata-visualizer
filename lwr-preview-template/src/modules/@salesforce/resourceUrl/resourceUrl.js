/**
 * Mock @salesforce/resourceUrl module for local LWC preview
 * Returns mock paths for static resources
 */

const resourceUrlProxy = new Proxy(
  {},
  {
    get(target, resourceName) {
      if (typeof resourceName === "string") {
        console.log(`📦 Static Resource (mock): ${resourceName}`);
        return `/mock-resources/${resourceName}`;
      }
      return target[resourceName];
    },
  }
);

export default resourceUrlProxy;
