import { signal } from '@angular/core';
import { isEqual } from 'lodash';
import { keyedComputed } from './keyed-computed.util';

describe('keyedComputed', () => {
  it('computes each key once until a signal it read changes', () => {
    const values = signal<Record<string, number>>({ a: 1, b: 2 });
    const computedKeys: string[] = [];
    const read = keyedComputed((key: string) => {
      computedKeys.push(key);
      return values()[key];
    });

    expect(read('a')).toBe(1);
    expect(read('a')).toBe(1);
    expect(read('b')).toBe(2);
    expect(computedKeys).toEqual(['a', 'b']);

    values.set({ a: 10, b: 2 });

    expect(read('a')).toBe(10);
    expect(computedKeys).toEqual(['a', 'b', 'a']);
  });

  it('keeps each combination of key parts apart', () => {
    const read = keyedComputed((scenario: string, field: string) => `${scenario}/${field}`);

    expect(read('baseline', 'losses')).toBe('baseline/losses');
    expect(read('mod-1', 'losses')).toBe('mod-1/losses');
    expect(read('baseline', 'notes')).toBe('baseline/notes');
  });

  it('keeps the previous value while the equal option finds no change', () => {
    const source = signal({ list: [1, 2] });
    const read = keyedComputed((key: string) => ({ key, list: source().list }), { equal: isEqual });
    const first = read('a');

    source.set({ list: [1, 2] });
    expect(read('a')).toBe(first);

    source.set({ list: [3] });
    expect(read('a')).not.toBe(first);
  });
});
