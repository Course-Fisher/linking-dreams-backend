import { Logger } from '@nestjs/common';

const mockSendEachForMulticast = jest.fn();

jest.mock('firebase-admin/app', () => ({
  cert: jest.fn(() => ({})),
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({ name: 'test-app' })),
}));

jest.mock('firebase-admin/messaging', () => ({
  getMessaging: jest.fn(() => ({
    sendEachForMulticast: mockSendEachForMulticast,
  })),
}));

import { PushService } from './push.service';

const NOTIFICATION = { title: 'Linking Dreams', body: 'Class starts soon' };

function batchResponse(codes: (string | null)[]) {
  return {
    successCount: codes.filter((c) => c === null).length,
    failureCount: codes.filter((c) => c !== null).length,
    responses: codes.map((code) =>
      code === null ? { success: true } : { success: false, error: { code } },
    ),
  };
}

describe('PushService.sendToTokens', () => {
  let logWarn: jest.SpyInstance;
  let logError: jest.SpyInstance;
  let service: PushService;

  beforeEach(() => {
    mockSendEachForMulticast.mockReset();
    logWarn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    service = new PushService();
  });

  afterEach(() => {
    logWarn.mockRestore();
    logError.mockRestore();
  });

  it('reports success and prunes nothing when every token is live', async () => {
    mockSendEachForMulticast.mockResolvedValue(batchResponse([null, null]));

    const result = await service.sendToTokens(
      ['live-1', 'live-2'],
      NOTIFICATION,
    );

    expect(result).toEqual({
      successCount: 2,
      failureCount: 0,
      invalidTokens: [],
    });
    expect(logWarn).not.toHaveBeenCalled();
  });

  it('surfaces per-token failures instead of resolving silently', async () => {
    mockSendEachForMulticast.mockResolvedValue(
      batchResponse([null, 'messaging/registration-token-not-registered']),
    );

    const result = await service.sendToTokens(['live', 'dead'], NOTIFICATION);

    expect(result.successCount).toBe(1);
    expect(result.failureCount).toBe(1);
    expect(logWarn).toHaveBeenCalledWith(
      expect.stringContaining('Push delivered to 1/2 tokens'),
    );
    expect(logWarn).toHaveBeenCalledWith(
      expect.stringContaining('messaging/registration-token-not-registered'),
    );
  });

  it('returns exactly the permanently-dead tokens for pruning', async () => {
    mockSendEachForMulticast.mockResolvedValue(
      batchResponse([
        'messaging/registration-token-not-registered',
        null,
        'messaging/invalid-registration-token',
      ]),
    );

    const result = await service.sendToTokens(
      ['uninstalled', 'live', 'rotated'],
      NOTIFICATION,
    );

    expect(result.invalidTokens).toEqual(['uninstalled', 'rotated']);
  });

  it('keeps tokens that failed for a transient reason', async () => {
    mockSendEachForMulticast.mockResolvedValue(
      batchResponse(['messaging/internal-error', 'messaging/quota-exceeded']),
    );

    const result = await service.sendToTokens(['a', 'b'], NOTIFICATION);

    expect(result.invalidTokens).toEqual([]);
    expect(result.failureCount).toBe(2);
  });

  it('never prunes on invalid-argument, which can mean a bad message', async () => {
    mockSendEachForMulticast.mockResolvedValue(
      batchResponse([
        'messaging/invalid-argument',
        'messaging/invalid-argument',
      ]),
    );

    const result = await service.sendToTokens(['a', 'b'], NOTIFICATION);

    expect(result.invalidTokens).toEqual([]);
    expect(logWarn).toHaveBeenCalledWith(
      expect.stringContaining('messaging/invalid-argument x2'),
    );
  });

  it('counts a whole-request failure against every token without pruning any', async () => {
    mockSendEachForMulticast.mockRejectedValue(new Error('network down'));

    const result = await service.sendToTokens(['a', 'b', 'c'], NOTIFICATION);

    expect(result).toEqual({
      successCount: 0,
      failureCount: 3,
      invalidTokens: [],
    });
    expect(logError).toHaveBeenCalledWith(
      'Failed to send push notification',
      expect.any(Error),
    );
  });

  it('does not call FCM when the user has no tokens', async () => {
    const result = await service.sendToTokens([], NOTIFICATION);

    expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    expect(result).toEqual({
      successCount: 0,
      failureCount: 0,
      invalidTokens: [],
    });
  });
});
