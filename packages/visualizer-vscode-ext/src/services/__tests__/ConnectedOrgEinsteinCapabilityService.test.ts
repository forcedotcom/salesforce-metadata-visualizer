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
  const fullVibesEntitlement = {
    IdeGPTOrgPerm: true,
    IdeAFVOrgPerm: true,
    IdeAFVUserPerm: true,
    IdeAFVOrgLicense: true,
    IdeAFVUserLicense: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function setConnection(connection: unknown | (() => Promise<unknown>)): void {
    getExtension.mockReturnValue({
      isActive: true,
      exports: {
        services: {
          WorkspaceContext: {
            getInstance: () => ({
              getConnection: typeof connection === 'function' ? connection : async () => connection,
            }),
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

  async function flushAsyncWork(): Promise<void> {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }

  it('accepts a connected org with the complete Vibes entitlement', async () => {
    const request = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    setConnection({
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'user@example.com',
      request,
    });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith({
      method: 'POST',
      url: 'https://example.my.salesforce.com/ide/auth',
      body: '{}',
      headers: { 'X-Feature-Id': 'AgentforceVibes' },
    });
    expect(getExtension).toHaveBeenCalledWith('salesforce.salesforcedx-vscode-core');
  });

  it('accepts boolean and string true values for every required Vibes claim', async () => {
    const claims = Object.keys(fullVibesEntitlement) as (keyof typeof fullVibesEntitlement)[];

    for (const claim of claims) {
      const request = jest.fn().mockResolvedValue({
        jwt: jwt({ ...fullVibesEntitlement, [claim]: 'true' }),
      });
      setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });

      await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(
        true
      );
    }
  });

  it('shares concurrent checks and reuses the current connection capability briefly', async () => {
    let resolveRequest!: (value: { jwt: string }) => void;
    const request = jest.fn(
      () => new Promise<{ jwt: string }>((resolve) => (resolveRequest = resolve))
    );
    setConnection({
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'user@example.com',
      request,
    });
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    const first = service.isEnabled();
    const second = service.isEnabled();
    await flushAsyncWork();
    expect(request).toHaveBeenCalledTimes(1);

    resolveRequest({ jwt: jwt(fullVibesEntitlement) });
    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    await expect(service.isEnabled()).resolves.toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('reuses a capability result across reconstructed connections for the same user and origin', async () => {
    const firstRequest = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    const secondRequest = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    let connection = {
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'user@example.com',
      request: firstRequest,
    };
    setConnection(async () => connection);
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    await expect(service.isEnabled()).resolves.toBe(true);
    connection = {
      instanceUrl: 'HTTPS://EXAMPLE.MY.SALESFORCE.COM/',
      getUsername: () => 'user@example.com',
      request: secondRequest,
    };

    await expect(service.isEnabled()).resolves.toBe(true);
    expect(firstRequest).toHaveBeenCalledTimes(1);
    expect(secondRequest).not.toHaveBeenCalled();
  });

  it('does not reuse a capability result for a different authenticated user', async () => {
    const firstRequest = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    const secondRequest = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    let connection = {
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'first@example.com',
      request: firstRequest,
    };
    setConnection(async () => connection);
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    await expect(service.isEnabled()).resolves.toBe(true);
    connection = {
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'second@example.com',
      request: secondRequest,
    };

    await expect(service.isEnabled()).resolves.toBe(true);
    expect(firstRequest).toHaveBeenCalledTimes(1);
    expect(secondRequest).toHaveBeenCalledTimes(1);
  });

  it('does not share an in-flight capability check with a different authenticated user', async () => {
    let resolveFirstRequest!: (response: { jwt: string }) => void;
    const firstRequest = jest.fn(
      () => new Promise<{ jwt: string }>((resolve) => (resolveFirstRequest = resolve))
    );
    const secondRequest = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    let connection = {
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'first@example.com',
      request: firstRequest,
    };
    setConnection(async () => connection);
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    const first = service.isEnabled();
    await flushAsyncWork();
    expect(firstRequest).toHaveBeenCalledTimes(1);

    connection = {
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'second@example.com',
      request: secondRequest,
    };
    await expect(service.isEnabled()).resolves.toBe(true);
    expect(secondRequest).toHaveBeenCalledTimes(1);

    resolveFirstRequest({ jwt: jwt(fullVibesEntitlement) });
    await expect(first).resolves.toBe(true);
  });

  it('caches token-mint failures for five seconds', async () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    const rejectedRequest = jest.fn().mockRejectedValue(new Error('mint failed'));
    const recoveredRequest = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    let connection = {
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'user@example.com',
      request: rejectedRequest,
    };
    setConnection(async () => connection);
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    await expect(service.isEnabled()).resolves.toBe(false);
    connection = {
      instanceUrl: 'https://example.my.salesforce.com',
      getUsername: () => 'user@example.com',
      request: recoveredRequest,
    };
    now.mockReturnValue(5_999);
    await expect(service.isEnabled()).resolves.toBe(false);
    now.mockReturnValue(6_000);
    await expect(service.isEnabled()).resolves.toBe(true);

    expect(rejectedRequest).toHaveBeenCalledTimes(1);
    expect(recoveredRequest).toHaveBeenCalledTimes(1);
    now.mockRestore();
  });

  it('activates Core before accessing its Promise-based connection API', async () => {
    const request = jest.fn().mockResolvedValue({ jwt: jwt(fullVibesEntitlement) });
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });
    const api = getExtension().exports;
    const activate = jest.fn().mockResolvedValue(api);
    getExtension.mockReturnValue({ isActive: false, activate });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(true);
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('fails closed when Core, the connection, or token mint is unavailable', async () => {
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    getExtension.mockReturnValue(undefined);
    await expect(service.isEnabled()).resolves.toBe(false);

    setConnection({});
    await expect(service.isEnabled()).resolves.toBe(false);

    const request = jest.fn().mockRejectedValue(new Error('mint failed'));
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });
    await expect(service.isEnabled()).resolves.toBe(false);
  });

  it('fails closed when connection discovery exceeds the capability deadline', async () => {
    jest.useFakeTimers();
    setConnection(() => new Promise(() => undefined));
    const service = new ConnectedOrgEinsteinCapabilityService(logger);

    const enabled = service.isEnabled();
    await jest.advanceTimersByTimeAsync(5_000);
    await expect(enabled).resolves.toBe(false);
    jest.useRealTimers();
  });

  it('applies the remaining deadline to an anonymous connection token mint', async () => {
    jest.useFakeTimers();
    setConnection(async () => {
      await new Promise((resolve) => setTimeout(resolve, 4_000));
      return {
        instanceUrl: 'https://example.my.salesforce.com',
        request: () => new Promise((resolve) => setTimeout(resolve, 2_000)),
      };
    });

    const enabled = new ConnectedOrgEinsteinCapabilityService(logger).isEnabled();
    await jest.advanceTimersByTimeAsync(5_000);
    await expect(enabled).resolves.toBe(false);
    await jest.advanceTimersByTimeAsync(1_000);
    jest.useRealTimers();
  });

  for (const claim of Object.keys(fullVibesEntitlement) as (keyof typeof fullVibesEntitlement)[]) {
    it(`fails closed when required claim ${claim} is absent or false`, async () => {
      for (const value of [undefined, false, 'false'] as const) {
        const payload = { ...fullVibesEntitlement, [claim]: value };
        const request = jest.fn().mockResolvedValue({ jwt: jwt(payload) });
        setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });

        await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(
          false
        );
        expect(request).toHaveBeenCalledTimes(1);
      }
    });
  }

  it('fails closed for a non-decodable JWT', async () => {
    const request = jest.fn().mockResolvedValue({ jwt: 'not-a-jwt' });
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(
      false
    );
  });

  it('fails closed when token mint does not return a JWT string', async () => {
    const request = jest.fn().mockResolvedValue({ jwt: undefined });
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(
      false
    );
  });

  it('fails closed for malformed claim values', async () => {
    const request = jest.fn().mockResolvedValue({
      jwt: jwt({ ...fullVibesEntitlement, IdeAFVUserPerm: 'TRUE' }),
    });
    setConnection({ instanceUrl: 'https://example.my.salesforce.com', request });

    await expect(new ConnectedOrgEinsteinCapabilityService(logger).isEnabled()).resolves.toBe(
      false
    );
  });
});
