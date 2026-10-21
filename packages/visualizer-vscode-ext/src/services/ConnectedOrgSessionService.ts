/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { extensions } from 'vscode';
import { ILogger } from '@salesforce/metadata-core-sdk';

const CORE_EXTENSION_ID = 'salesforce.salesforcedx-vscode-core';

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

/** Verifies the default Salesforce org session without probing Vibes entitlement. */
export class ConnectedOrgSessionService {
  constructor(private readonly logger: ILogger) {}

  async isUsable(): Promise<boolean> {
    try {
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

      await connection.request({
        method: 'GET',
        url: new URL('/services/data', connection.instanceUrl).toString(),
        body: '',
        headers: {},
      });
      return true;
    } catch (error) {
      this.logger.debug(
        `[ConnectedOrgSessionService] Default org session unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      return false;
    }
  }
}
