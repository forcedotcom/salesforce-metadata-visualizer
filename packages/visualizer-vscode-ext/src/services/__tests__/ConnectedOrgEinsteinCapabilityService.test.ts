/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { extensions } from 'vscode';
import { ConnectedOrgEinsteinCapabilityService } from '../ConnectedOrgEinsteinCapabilityService';

describe('ConnectedOrgEinsteinCapabilityService', () => {
  const logger = { debug: jest.fn() } as any;
  const getExtension = extensions.getExtension as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function setConnection(connection: unknown): void {
    getExtension.mockReturnValue({
      isActive: true,
      exports: {
        services: {
          WorkspaceContext: {
            getInstance: () => ({ getConnection: async () => connection }),
          },
        },
      },
    });
  }

  function jwt(payload: object): string {
    return [
      Buffer.from(JSON.stringify({ tnk: 'tenant' })).toString('base64url'),
      Buffer.from(JSON.stringify({ exp: 1_800_000_000, ...payload })).toString('base64url'),
      'signature',
    ].join('.');
  }

  it('accepts a connected org with an Einstein entitlement', async () => {
    const request = jest.fn().mockResolvedValue({ jwt: jwt({ IdeGPTOrgPerm: 'true' }) });
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith({
      method: 'POST',
      url: 'https://example.my.salesforce.com/ide/auth',
      body: '{}',
      headers: { 'X-Feature-Id': 'AgentforceVibes' },
    });
    expect(getExtension).toHaveBeenCalledWith('salesforce.salesforcedx-vscode-core');
  });

  it('activates Core before accessing its Promise-based connection API', async () => {
    const request = jest.fn().mockResolvedValue({ jwt: jwt({ IdeGPTOrgPerm: true }) });
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });
    const api = getExtension().exports;
    const activate = jest.fn().mockResolvedValue(api);
    getExtension.mockReturnValue({ isActive: false, activate });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(true);
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('fails closed when Core, the connection, token mint, or entitlement is unavailable', async () => {
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    getExtension.mockReturnValue(undefined);
    await expect(service.isEnabled()).resolves.toBe(false);

    setConnection({});
    await expect(service.isEnabled()).resolves.toBe(false);

    const request = jest.fn().mockRejectedValue(new Error('mint failed'));
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });
    await expect(service.isEnabled()).resolves.toBe(false);

    request.mockResolvedValue({ jwt: jwt({}) });
    await expect(service.isEnabled()).resolves.toBe(false);

    request.mockResolvedValue({ jwt: jwt({ IdeGPTOrgPerm: false }) });
    await expect(service.isEnabled()).resolves.toBe(false);

    request.mockResolvedValue({ jwt: 'not-a-jwt' });
    await expect(service.isEnabled()).resolves.toBe(false);
  });
});
