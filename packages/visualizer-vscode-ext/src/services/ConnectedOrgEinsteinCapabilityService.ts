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

type Connection = {
  instanceUrl?: unknown;
  request?: (request: {
    method: string;
    url: string;
    body: string;
    headers: Record<string, string>;
  }) => Promise<unknown>;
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
};

type JwtResponse = {
  jwt?: unknown;
};

/**
 * Resolves the currently connected org through Salesforce Core, then reads the
 * Einstein org claim from the same `/ide/auth` JWT Vibes mints. Every failure is
 * unavailable so a partial Salesforce installation cannot expose an edit action.
 */
export class ConnectedOrgEinsteinCapabilityService {
  private cachedCapability?: {
    connection: Connection;
    instanceUrl: string;
    enabled: boolean;
    expiresAt: number;
  };
  private resolutionInFlight?: Promise<boolean>;
  private resolutionGeneration = 0;

  constructor(private readonly logger: ILogger) {}

  async isEnabled(): Promise<boolean> {
    try {
      return await this.resolve();
    } catch (error) {
      this.logger.debug(
        `[ConnectedOrgEinsteinCapabilityService] Einstein capability unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      return false;
    }
  }

  private resolve(): Promise<boolean> {
    if (!this.resolutionInFlight) {
      const generation = ++this.resolutionGeneration;
      const resolution = this.withTimeout(this.resolveCapability(generation)).catch((error) => {
        // Let the abandoned request finish harmlessly in the background, but
        // never allow its delayed result to populate the next request's cache.
        if (this.resolutionGeneration === generation) {
          this.resolutionGeneration++;
        }
        throw error;
      });
      this.resolutionInFlight = resolution;
      void resolution.then(
        () => this.clearResolution(resolution),
        () => this.clearResolution(resolution)
      );
    }
    return this.resolutionInFlight;
  }

  private clearResolution(resolution: Promise<boolean>): void {
    if (this.resolutionInFlight === resolution) {
      this.resolutionInFlight = undefined;
    }
  }

  private async resolveCapability(generation: number): Promise<boolean> {
    const coreExtension = extensions.getExtension<CoreApi>(CORE_EXTENSION_ID);
    if (!coreExtension) {
      return false;
    }

    const api = coreExtension.isActive ? coreExtension.exports : await coreExtension.activate();
    const workspaceContext = api?.services?.WorkspaceContext;
    if (!workspaceContext) {
      return false;
    }

    const connection = await workspaceContext.getInstance().getConnection();
    if (
      typeof connection?.instanceUrl !== 'string' ||
      connection.instanceUrl.length === 0 ||
      !connection.request
    ) {
      return false;
    }

    const cached = this.cachedCapability;
    if (
      cached?.connection === connection &&
      cached.instanceUrl === connection.instanceUrl &&
      cached.expiresAt > Date.now()
    ) {
      return cached.enabled;
    }

    const response = (await connection.request({
      method: 'POST',
      url: new URL('/ide/auth', connection.instanceUrl).toString(),
      body: '{}',
      headers: { 'X-Feature-Id': JWT_MINT_FEATURE_ID },
    })) as JwtResponse;
    if (typeof response.jwt !== 'string') {
      this.cacheCapability(generation, connection, false);
      return false;
    }

    const payload = this.decodeJwtPayload(response.jwt);
    const enabled = payload?.IdeGPTOrgPerm === true || payload?.IdeGPTOrgPerm === 'true';
    this.cacheCapability(generation, connection, enabled);
    return enabled;
  }

  private cacheCapability(generation: number, connection: Connection, enabled: boolean): void {
    // A timed-out resolution can complete after a newer request. It must not
    // overwrite a capability result for the current connection.
    if (generation !== this.resolutionGeneration || typeof connection.instanceUrl !== 'string') {
      return;
    }
    this.cachedCapability = {
      connection,
      instanceUrl: connection.instanceUrl,
      enabled,
      expiresAt: Date.now() + CAPABILITY_CACHE_TTL_MS,
    };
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

  private async withTimeout<T>(operation: Promise<T>): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error(`capability resolution exceeded ${RESOLUTION_TIMEOUT_MS}ms`)),
            RESOLUTION_TIMEOUT_MS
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
