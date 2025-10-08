/**
 * Mock Apex module for local LWC preview
 * This creates a mock for any Apex method import
 */

// Mock refreshApex function
export function refreshApex(wiredProperty) {
  console.log("🔄 refreshApex (mock):", wiredProperty);
  return Promise.resolve();
}

// This is a proxy that will be used for all Apex imports
const apexProxy = new Proxy(
  {},
  {
    get(target, methodName) {
      if (typeof methodName === "string") {
        // Return a mock function for any Apex method
        return function (...args) {
          console.log(`📡 Apex Call (mock): ${methodName}`, args);

          // Return a promise with mock data
          return Promise.resolve({
            success: true,
            message: `Mock response from ${methodName}`,
            data: [],
            _isMock: true,
          });
        };
      }
      return target[methodName];
    },
  }
);

export default apexProxy;
