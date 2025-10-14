# Metadata Service Usage Guide

This guide shows how to consume and implement the Metadata Service abstraction layer.

---

## Overview

The `IMetadataService` interface provides a standardized way to access Salesforce org metadata. The platform manages implementations behind this interface, allowing plugins to request metadata without worrying about the underlying data source (cache, org connection, or defaults).

---

## Using the Metadata Service

### 1. Import the Interface

```typescript
import { VisualizationContext, IMetadataService } from 'salesforce-metadata-visualizer/sdk';
```

### 2. Receive Service via Constructor/Context

The platform injects the metadata service into your plugin context:

```typescript
export class MetadataServiceHelper {
  private metadataService: IMetadataService;

  constructor(context: VisualizationContext) {
    // Platform provides the service
    this.metadataService = context.metadataService;
  }

  async render() {
    // Now you can use it
    const fieldTypes = await this.metadataService.getFieldTypes();
    const customObjects = await this.metadataService.getCustomObjects();
  }
}
```

### 3. Query Metadata

#### Get Field Types
```typescript
const fieldTypes = await this.metadataService.getFieldTypes();
// Returns: FieldTypeInfo[] - hardcoded list of available field types
```

#### Get Picklist Values
```typescript
const picklistValues = await this.metadataService.getPicklistValues(
  'Account',
  'Industry',
  { bypassCache: false }
);
// Returns: PicklistValue[] - list of picklist values
```

#### Get Custom Objects
```typescript
const customObjects = await this.metadataService.getCustomObjects();
// Returns: CustomObjectInfo[] - all custom objects (ending with __c)
```

#### Get Standard Objects
```typescript
const standardObjects = await this.metadataService.getStandardObjects();
// Returns: StandardObjectInfo[] - standard Salesforce objects
```

#### Get Object Fields
```typescript
const fields = await this.metadataService.getObjectFields('Account');
// Returns: FieldInfo[] - all fields for the specified object
```

#### Execute SOQL Query
```typescript
const result = await this.metadataService.query('SELECT Id, Name FROM Account LIMIT 10');
// Returns: QueryResult<T>
```

#### Get Org Information
```typescript
const orgInfo = await this.metadataService.getOrgInfo();
// Returns: OrgInfo - { orgId, username, instanceUrl, apiVersion }
```

### 4. Check Availability

Always check if the service is available before relying on it:

```typescript
const isAvailable = await this.metadataService.isAvailable();
if (isAvailable) {
  // Show enhanced features
  const customObjects = await this.metadataService.getCustomObjects();
} else {
  // Fall back to basic functionality
  console.log('Metadata service not available - using defaults');
}
```

### 5. Query Options

Control caching behavior with `MetadataQueryOptions`:

```typescript
// Use cached data (default)
const cachedData = await this.metadataService.getCustomObjects();

// Force fresh data from org
const freshData = await this.metadataService.getCustomObjects({ 
  bypassCache: true 
});
```

---

## Implementing Custom Metadata Service

### 1. Implement the Interface

Create a class that implements `IMetadataService`:

```typescript
import { 
  IMetadataService, 
  MetadataBackendType,
  FieldTypeInfo,
  PicklistValue,
  CustomObjectInfo,
  StandardObjectInfo,
  FieldInfo,
  QueryResult,
  OrgInfo,
  MetadataQueryOptions
} from './IMetadataService';

export class MyCustomMetadataService implements IMetadataService {
  
  async getFieldTypes(): Promise<FieldTypeInfo[]> {
    // Your implementation
    return [
      { name: 'Text', label: 'Text', category: 'standard' },
      // ... more types
    ];
  }

  async getPicklistValues(
    objectName: string,
    fieldName: string,
    options?: MetadataQueryOptions
  ): Promise<PicklistValue[]> {
    // Your implementation - fetch from your data source
    return [];
  }

  async getCustomObjects(options?: MetadataQueryOptions): Promise<CustomObjectInfo[]> {
    // Your implementation
    return [];
  }

  async getStandardObjects(options?: MetadataQueryOptions): Promise<StandardObjectInfo[]> {
    // Your implementation
    return [];
  }

  async getObjectFields(
    objectName: string,
    options?: MetadataQueryOptions
  ): Promise<FieldInfo[]> {
    // Your implementation
    return [];
  }

  async query<T = any>(soql: string): Promise<QueryResult<T>> {
    // Your implementation
    return { done: true, totalSize: 0, records: [] };
  }

  async getOrgInfo(): Promise<OrgInfo> {
    // Your implementation
    return {
      orgId: '00D...',
      username: 'user@example.com',
      instanceUrl: 'https://...',
      apiVersion: '62.0'
    };
  }

  async isAvailable(): Promise<boolean> {
    // Check if your backend is ready
    return true;
  }

  getBackendType(): MetadataBackendType {
    // Return your backend type
    return MetadataBackendType.CORE_EXTENSION;
  }
}
```

### 2. Register Your Implementation

The platform should provide your custom service to plugin contexts:

```typescript
import { MyCustomMetadataService } from './MyCustomMetadataService';

// During platform initialization
const metadataService = new MyCustomMetadataService();

// Inject into plugin context
const context: IVisualizerContext = {
  metadataService: metadataService,
  // ... other context properties
};

// Pass to plugin
const plugin = new MyVisualizer(context);
```

### 3. Backend Types

When implementing, choose the appropriate backend type:

```typescript
export enum MetadataBackendType {
  CACHE = 'cache',                    // Reading from .sfdx/tools/
  CORE_EXTENSION = 'core-extension',  // Using salesforcedx-vscode-core
  COMPOSITE = 'composite',            // Cache + Core Extension fallback
  NOOP = 'noop'                       // Graceful degradation (no-op)
}
```

---

## 💡 Best Practices

1. **Always check availability** before using metadata service features
2. **Handle graceful degradation** when service is not available
3. **Use caching by default** unless you need real-time data
4. **Implement proper error handling** for all async operations
5. **Return sensible defaults** when data is unavailable

---

## 🔗 Related Documentation

- See `IMetadataService.ts` for full interface documentation
- See `MetadataServiceFactory.ts` for platform implementation reference

---


