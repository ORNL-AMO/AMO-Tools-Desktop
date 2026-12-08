import { OPPORTUNITY_REGISTRY } from './opportunity-registry';

describe('OPPORTUNITY_REGISTRY', () => {
  it('gives every entry its own notes field', () => {
    const notesKeys = OPPORTUNITY_REGISTRY.map(entry => entry.notesKey);

    expect(notesKeys.every(Boolean)).toBeTrue();
    expect(new Set(notesKeys).size).toBe(notesKeys.length);
  });
});
