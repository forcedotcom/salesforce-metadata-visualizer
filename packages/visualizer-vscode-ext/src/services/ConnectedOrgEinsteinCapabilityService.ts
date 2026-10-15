/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { extensions } from 'vscode';
import { ILogger } from '@salesforce/metadata-core-sdk';

const CORE_EXTENSION_ID = 'salesforce.salesforcedx-vscode-core';
const JWT_MINT_FEATURE_ID = 'AgentforceVibes';
const RESOLUTION_TIMEOUT_MS = 5_000;
const CAPABILITY_CACHE_TTL_MS = 30_000;
const REQUEST_FAILURE_CACHE_TTL_MS = 5_000;
const REQUIRED_VIBES_CLAIMS = [
  'IdeGPTOrgPerm',
  'IdeAFVOrgPerm',
  'IdeAFVUserPerm',
  'IdeAFVOrgLicense',
  'IdeAFVUserLicense',
] as const;

type Connection = {
  instanceUrl?: unknown;
  getUsername?: () => string | undefined;
  request?: (request: {
    method: string;
    url: string;
    body: string;
    headers: Record<string, string>;
  }) => Promise<unknown>;
};

type ReadyConnection = Connection & {
  instanceUrl: string;
  request: NonNullable<Connection['request']>;
};

type CoreApi = {
  services?: {
    WorkspaceContext?: {
      getInstance: () => {
        getConnection: () => Promise<Connection | undefined>;
      };
    };
  };
};

type JwtPayload = {
  IdeGPTOrgPerm?: unknown;
  IdeAFVOrgPerm?: unknown;
  IdeAFVUserPerm?: unknown;
  IdeAFVOrgLicense?: unknown;
  IdeAFVUserLicense?: unknown;
};

type JwtResponse = {
  jwt?: unknown;
};

/**
 * Resolves the currently connected org through Salesforce Core, then reads the
 * Vibes entitlement claims from the same `/ide/auth` JWT Vibes mints. Every failure
 * is unavailable so a partial Salesforce installation cannot expose an edit action.
 */
export class ConnectedOrgEinsteinCapabilityService {
  private readonly cachedCapabilities = new Map<
    string,
    {
      enabled: boolean;
      expiresAt: number;
    }
  >();
  private readonly resolutionsInFlight = new Map<string, Promise<boolean>>();
  private readonly resolutionGenerations = new Map<string, number>();

  constructor(private readonly logger: ILogger) {}

  async isEnabled(): Promise<boolean> {
    try {
      return await this.resolve();
    } catch (error) {
      this.logger.debug(
        `[ConnectedOrgEinsteinCapabilityService] Vibes capability unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      return false;
    }
  }

  private async resolve(): Promise<boolean> {
    const resolutionStartedAt = Date.now();
    const connection = await this.withTimeout(this.getConnection());
    if (!connection) {
      return false;
    }
    const remainingTimeoutMs = RESOLUTION_TIMEOUT_MS - (Date.now() - resolutionStartedAt);
    if (remainingTimeoutMs <= 0) {
      throw new Error(`capability resolution exceeded ${RESOLUTION_TIMEOUT_MS}ms`);
    }

    const identityKey = this.getConnectionIdentityKey(connection);
    if (!identityKey) {
      return this.withTimeout(this.resolveCapability(connection), remainingTimeoutMs);
    }

    const cached = this.cachedCapabilities.get(identityKey);
    if (cached?.expiresAt && cached.expiresAt > Date.now()) {
      return cached.enabled;
    }
    this.cachedCapabilities.delete(identityKey);

    const resolutionInFlight = this.resolutionsInFlight.get(identityKey);
    if (resolutionInFlight) {
      return this.withTimeout(resolutionInFlight, remainingTimeoutMs);
    }

    const generation = (this.resolutionGenerations.get(identityKey) ?? 0) + 1;
    this.resolutionGenerations.set(identityKey, generation);
    const resolution = this.withTimeout(
      this.resolveCapability(connection, identityKey, generation),
      remainingTimeoutMs
    ).catch((error) => {
      // Let the abandoned request finish harmlessly in the background, but
      // never allow its delayed result to populate the next request's cache.
      if (this.resolutionGenerations.get(identityKey) === generation) {
        this.resolutionGenerations.set(identityKey, generation + 1);
      }
      throw error;
    });
    this.resolutionsInFlight.set(identityKey, resolution);
    void resolution.then(
      () => this.clearResolution(identityKey, resolution),
      () => this.clearResolution(identityKey, resolution)
    );
    return resolution;
  }

  private async getConnection(): Promise<ReadyConnection | undefined> {
    const coreExtension = extensions.getExtension<CoreApi>(CORE_EXTENSION_ID);
    if (!coreExtension) {
      return undefined;
    }

    const api = coreExtension.isActive ? coreExtension.exports : await coreExtension.activate();
    const workspaceContext = api?.services?.WorkspaceContext;
    if (!workspaceContext) {
      return undefined;
    }

    const connection = await workspaceContext.getInstance().getConnection();
    if (
      typeof connection?.instanceUrl !== 'string' ||
      connection.instanceUrl.length === 0 ||
      !connection.request
    ) {
      return undefined;
    }
    return connection as ReadyConnection;
  }

  private clearResolution(identityKey: string, resolution: Promise<boolean>): void {
    if (this.resolutionsInFlight.get(identityKey) === resolution) {
      this.resolutionsInFlight.delete(identityKey);
    }
  }

  private async resolveCapability(
    connection: ReadyConnection,
    identityKey?: string,
    generation?: number
  ): Promise<boolean> {
    let response: JwtResponse;
    try {
      response = (await connection.request({
        method: 'POST',
        url: new URL('/ide/auth', connection.instanceUrl).toString(),
        body: '{}',
        headers: { 'X-Feature-Id': JWT_MINT_FEATURE_ID },
      })) as JwtResponse;
    } catch (error) {
      this.cacheCapability(generation, identityKey, false, REQUEST_FAILURE_CACHE_TTL_MS);
      throw error;
    }
    if (typeof response.jwt !== 'string') {
      this.cacheCapability(generation, identityKey, false);
      return false;
    }

    const payload = this.decodeJwtPayload(response.jwt);
    const enabled = REQUIRED_VIBES_CLAIMS.every((claim) => this.isEnabledClaim(payload?.[claim]));
    this.cacheCapability(generation, identityKey, enabled);
    return enabled;
  }

  private isEnabledClaim(value: unknown): boolean {
    return value === true || value === 'true';
  }

  private getConnectionIdentityKey(connection: Connection): string | undefined {
    if (
      typeof connection.instanceUrl !== 'string' ||
      typeof connection.getUsername !== 'function'
    ) {
      return undefined;
    }
    try {
      const username = connection.getUsername();
      if (typeof username !== 'string' || username.length === 0) {
        return undefined;
      }
      return JSON.stringify([new URL(connection.instanceUrl).origin, username]);
    } catch {
      return undefined;
    }
  }

  private cacheCapability(
    generation: number | undefined,
    identityKey: string | undefined,
    enabled: boolean,
    ttlMs = CAPABILITY_CACHE_TTL_MS
  ): void {
    // A timed-out resolution can complete after a newer request. It must not
    // overwrite a capability result for the current connection.
    if (!identityKey || generation !== this.resolutionGenerations.get(identityKey)) {
      return;
    }
    this.cachedCapabilities.set(identityKey, {
      enabled,
      expiresAt: Date.now() + ttlMs,
    });
  }

  private decodeJwtPayload(jwt: string): JwtPayload | undefined {
    // This is an unverified, UX-only entitlement hint. Server-side Vibes
    // authorization remains the enforcement boundary for every edit request.
    const [, encodedPayload, signature] = jwt.split('.');
    if (!encodedPayload || !signature) {
      return undefined;
    }
    try {
      return JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as JwtPayload;
    } catch {
      return undefined;
    }
  }

  private async withTimeout<T>(
    operation: Promise<T>,
    timeoutMs = RESOLUTION_TIMEOUT_MS
  ): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error(`capability resolution exceeded ${RESOLUTION_TIMEOUT_MS}ms`)),
            timeoutMs
          );
        }),
      ]);
    } finally {
      if (timeout) {
        clearTimeout(timeout);
      }
    }
  }
}
