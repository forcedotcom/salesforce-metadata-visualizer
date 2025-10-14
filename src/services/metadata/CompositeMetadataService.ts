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
  MetadataQueryOptions,
  MetadataResult
} from '../../sdk/services/IMetadataService';
import { Logger } from '../../sdk/utils/logger';

/**
 * Composite service that tries cache first, then falls back to org
 * This provides best performance (cache) with completeness (org)
 */
export class CompositeMetadataService implements IMetadataService {
  private logger: Logger;

  constructor(
    private cacheService: IMetadataService,
    private orgService: IMetadataService
  ) {
    this.logger = new Logger('CompositeMetadataService');
  }

  getBackendType(): MetadataBackendType {
    return MetadataBackendType.COMPOSITE;
  }

  async isAvailable(): Promise<boolean> {
    const cacheAvailable = await this.cacheService.isAvailable();
    const orgAvailable = await this.orgService.isAvailable();
    return cacheAvailable || orgAvailable;
  }

  async getFieldTypes(): Promise<FieldTypeInfo[]> {
    // Field types don't change - use either service
    return await this.cacheService.getFieldTypes();
  }

  async getCustomObjects(options?: MetadataQueryOptions): Promise<CustomObjectInfo[]> {
    // Bypass cache if requested
    if (options?.bypassCache) {
      this.logger.debug('Bypassing cache, fetching custom objects from org');
      return await this.orgService.getCustomObjects(options);
    }

    // Try cache first (fast!)
    const cached = await this.cacheService.getCustomObjects(options);
    if (cached.length > 0) {
      this.logger.debug('Using cached custom objects (snapshot)');
      return cached;
    }

    // Fallback to org
    this.logger.debug('No cache, fetching custom objects from org');
    return await this.orgService.getCustomObjects(options);
  }

  async getStandardObjects(options?: MetadataQueryOptions): Promise<StandardObjectInfo[]> {
    // Bypass cache if requested
    if (options?.bypassCache) {
      this.logger.debug('Bypassing cache, fetching standard objects from org');
      return await this.orgService.getStandardObjects(options);
    }

    // Try cache first
    const cached = await this.cacheService.getStandardObjects(options);
    if (cached.length > 0) {
      this.logger.debug('Using cached standard objects (snapshot)');
      return cached;
    }

    // Fallback to org
    this.logger.debug('No cache, fetching standard objects from org');
    return await this.orgService.getStandardObjects(options);
  }

  async getObjectFields(objectName: string, options?: MetadataQueryOptions): Promise<FieldInfo[]> {
    // Bypass cache if requested
    if (options?.bypassCache) {
      this.logger.debug(`Bypassing cache, fetching fields for ${objectName} from org`);
      return await this.orgService.getObjectFields(objectName, options);
    }

    // Try cache first
    const cached = await this.cacheService.getObjectFields(objectName, options);
    if (cached.length > 0) {
      this.logger.debug(`Using cached fields for ${objectName}`);
      return cached;
    }

    // Fallback to org (auto-fetch for specific items)
    this.logger.debug(`${objectName} not in cache, fetching from org`);
    return await this.orgService.getObjectFields(objectName, options);
  }

  async getPicklistValues(objectName: string, fieldName: string, options?: MetadataQueryOptions): Promise<PicklistValue[]> {
    // Bypass cache if requested
    if (options?.bypassCache) {
      this.logger.debug(`Bypassing cache, fetching picklist ${objectName}.${fieldName} from org`);
      return await this.orgService.getPicklistValues(objectName, fieldName, options);
    }

    // Try cache first
    const cached = await this.cacheService.getPicklistValues(objectName, fieldName, options);
    if (cached.length > 0) {
      this.logger.debug(`Using cached picklist ${objectName}.${fieldName}`);
      return cached;
    }

    // Fallback to org (auto-fetch for specific items)
    this.logger.debug(`Fetching picklist ${objectName}.${fieldName} from org`);
    return await this.orgService.getPicklistValues(objectName, fieldName, options);
  }

  /**
   * Get picklist values with source information (cache vs org)
   * This is useful for UI to show where data came from and was used in POC
   * Remove if not needed
   */
  async getPicklistValuesWithSource(
    objectName: string, 
    fieldName: string, 
    options?: MetadataQueryOptions
  ): Promise<MetadataResult<PicklistValue[]>> {
    const fetchedAt = new Date();

    // Bypass cache if requested
    if (options?.bypassCache) {
      this.logger.debug(`[WITH SOURCE] Bypassing cache, fetching picklist ${objectName}.${fieldName} from org`);
      const data = await this.orgService.getPicklistValues(objectName, fieldName, options);
      return { data, source: 'org', fetchedAt };
    }

    // Try cache first
    const cached = await this.cacheService.getPicklistValues(objectName, fieldName, options);
    if (cached.length > 0) {
      this.logger.debug(`[WITH SOURCE] Using cached picklist ${objectName}.${fieldName}`);
      return { data: cached, source: 'cache', fetchedAt };
    }

    // Fallback to org
    this.logger.debug(`[WITH SOURCE] Fetching picklist ${objectName}.${fieldName} from org`);
    const orgData = await this.orgService.getPicklistValues(objectName, fieldName, options);
    return { data: orgData, source: 'org', fetchedAt };
  }

  async query<T = any>(soql: string): Promise<QueryResult<T>> {
    // Queries always go to org (cache doesn't support queries)
    return await this.orgService.query(soql);
  }

  async getOrgInfo(): Promise<OrgInfo> {
    // Org info always from org (cache doesn't have this)
    return await this.orgService.getOrgInfo();
  }
}

