/**
 * Mock @salesforce/schema module for local LWC preview
 * Returns mock field references for schema imports
 */

const schemaProxy = new Proxy(
  {},
  {
    get(target, schemaPath) {
      if (typeof schemaPath === "string") {
        console.log(`📋 Schema Reference (mock): ${schemaPath}`);
        return {
          objectApiName: schemaPath.split(".")[0] || "MockObject",
          fieldApiName: schemaPath,
          _isMock: true,
        };
      }
      return target[schemaPath];
    },
  }
);

export default schemaProxy;
