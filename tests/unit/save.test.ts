import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SaveService } from '../../src/client/SaveService';
import { createPersona } from '../../src/core/PersonaService';

afterEach(() => vi.unstubAllGlobals());

describe('SaveService', () => {
  it('[T-SAV-01] 저장하고, 고치고, 다시 열어도 남아 있고, 지운다', async () => {
    const first = await SaveService.open('t1');
    expect(first.persistent).toBe(true);
    const persona = createPersona({ name: '가', intro: '' });
    await first.put('personas', persona);
    await first.put('personas', { ...persona, intro: '고침' });
    first.close();

    const again = await SaveService.open('t1');
    expect(await again.all('personas')).toEqual([{ ...persona, intro: '고침' }]);
    await again.remove('personas', persona.id);
    expect(await again.all('personas')).toEqual([]);
    again.close();
  });

  it('[T-SAV-02] 저장이 막혀 있으면 메모리에 두고, 남지 않는다고 알린다', async () => {
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('막힘'); } });
    const save = await SaveService.open('t2');
    expect(save.persistent).toBe(false);
    const persona = createPersona({ name: '가', intro: '' });
    await save.put('personas', persona);
    expect(await save.all('personas')).toEqual([persona]);
    await save.remove('personas', persona.id);
    expect(await save.all('personas')).toEqual([]);
  });
});
