/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { type Context, Effect } from 'effect';
import * as Layer from 'effect/Layer';
import { extensions } from 'vscode';
import { ILogger } from '@salesforce/metadata-core-sdk';

const SERVICES_EXTENSION_ID = 'salesforce.salesforcedx-vscode-services';
const JWT_MINT_FEATURE_ID = 'AgentforceVibes';
const RESOLUTION_TIMEOUT_MS = 5_000;

type Connection = {
  instanceUrl?: unknown;
  request?: (request: {
    method: string;
    url: string;
    body: string;
    headers: Record<string, string>;
  }) => Promise<unknown>;
};

type ServicesApi = {
  services?: {
    ConnectionService?: {
      getConnection: () => Effect.Effect<unknown, unknown, unknown>;
    };
    prebuiltServicesDependencies?: Context.Context<unknown>;
  };
};

type JwtPayload = {
  IdeGPTOrgPerm?: unknown;
};

type JwtResponse = {
  jwt?: unknown;
};

/**
 * Resolves the currently connected org through Salesforce Services, then reads the
 * Einstein org claim from the same `/ide/auth` JWT Vibes mints. Every failure is
 * unavailable so a partial Salesforce installation cannot expose an edit action.
 */
export class ConnectedOrgEinsteinCapabilityService {
  constructor(private readonly logger: ILogger) {}

  async isEnabled(): Promise<boolean> {
    try {
      return await this.withTimeout(this.resolve());
    } catch (error) {
      this.logger.debug(
        `[ConnectedOrgEinsteinCapabilityService] Einstein capability unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      return false;
    }
  }

  private async resolve(): Promise<boolean> {
    const servicesExtension = extensions.getExtension<ServicesApi>(SERVICES_EXTENSION_ID);
    if (!servicesExtension) {
      return false;
    }

    const api = servicesExtension.isActive
      ? servicesExtension.exports
      : await servicesExtension.activate();
    const services = api?.services;
    if (!services?.ConnectionService || !services.prebuiltServicesDependencies) {
      return false;
    }

    const connection = await Effect.runPromise(
      Effect.gen(function* () {
        return (yield* services.ConnectionService!.getConnection()) as Connection | undefined;
      }).pipe(Effect.provide(Layer.succeedContext(services.prebuiltServicesDependencies)))
    );
    if (
      typeof connection?.instanceUrl !== 'string' ||
      connection.instanceUrl.length === 0 ||
      !connection.request
    ) {
      return false;
    }

    const response = (await connection.request({
      method: 'POST',
      url: new URL('/ide/auth', connection.instanceUrl).toString(),
      body: '{}',
      headers: { 'X-Feature-Id': JWT_MINT_FEATURE_ID },
    })) as JwtResponse;
    if (typeof response.jwt !== 'string') {
      return false;
    }

    const payload = this.decodeJwtPayload(response.jwt);
    return payload?.IdeGPTOrgPerm === true || payload?.IdeGPTOrgPerm === 'true';
  }

  private decodeJwtPayload(jwt: string): JwtPayload | undefined {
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
