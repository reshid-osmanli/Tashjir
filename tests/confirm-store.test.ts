import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => vi.stubGlobal('window', {}));
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('confirmAction (A327 disabled)', () => {
  it('executes without creating a pending dialog even when a host is marked mounted', async () => {
    const { confirmAction, useConfirmStore } = await import('@/lib/ui/confirm-store');
    useConfirmStore.getState().setHostMounted(true);
    await expect(confirmAction({ title: 'حذف', impacts: [{ label: 'وجه', count: 3 }] })).resolves.toBe(true);
    expect(useConfirmStore.getState().pending).toBeNull();
  });

  it('keeps the impact formatter available for compatibility', async () => {
    const { formatImpact } = await import('@/lib/ui/confirm-store');
    expect(formatImpact({ label: 'موضع', count: 12 })).toBe('١٢ موضع');
  });
});
