/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { createJWT } from '@salesforce/agentic-common';
import { Context, Effect } from 'effect';
import { extensions } from 'vscode';
import { ConnectedOrgEinsteinCapabilityService } from '../ConnectedOrgEinsteinCapabilityService';

jest.mock('@salesforce/agentic-common', () => ({ createJWT: jest.fn() }));

describe('ConnectedOrgEinsteinCapabilityService', () => {
  const logger = { debug: jest.fn() } as any;
  const getExtension = extensions.getExtension as jest.Mock;
  const createJwt = createJWT as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function setConnection(connection: unknown): void {
    getExtension.mockReturnValue({
      isActive: true,
      exports: {
        services: {
          ConnectionService: { getConnection: () => Effect.succeed(connection) },
          prebuiltServicesDependencies: Context.empty(),
        },
      },
    });
  }

  it('accepts a connected org with an Einstein entitlement', async () => {
    setConnection({ accessToken: 'token', instanceUrl: 'https://example.my.salesforce.com' });
    createJwt.mockResolvedValue({
      getPayload: jest.fn().mockResolvedValue({ IdeGPTOrgPerm: 'true' }),
    });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(true);
    expect(createJwt).toHaveBeenCalledWith({
      accessToken: 'token',
      instanceUrl: 'https://example.my.salesforce.com',
      featureId: 'AgentforceVibes',
    });
  });

  it('fails closed when Services, the connection, JWT mint, or entitlement is unavailable', async () => {
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    getExtension.mockReturnValue(undefined);
    await expect(service.isEnabled()).resolves.toBe(false);

    setConnection({});
    await expect(service.isEnabled()).resolves.toBe(false);

    setConnection({ accessToken: 'token', instanceUrl: 'https://example.my.salesforce.com' });
    createJwt.mockRejectedValue(new Error('mint failed'));
    await expect(service.isEnabled()).resolves.toBe(false);

    createJwt.mockResolvedValue({ getPayload: jest.fn().mockResolvedValue({}) });
    await expect(service.isEnabled()).resolves.toBe(false);

    createJwt.mockResolvedValue({
      getPayload: jest.fn().mockResolvedValue({ IdeGPTOrgPerm: false }),
    });
    await expect(service.isEnabled()).resolves.toBe(false);
  });
});
