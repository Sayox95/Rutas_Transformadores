import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MIGRACIONES, sentencias } from '../server/plumbing/esquema';

describe('migraciones', () => {
  it('cada entrada de esquema.ts es copia exacta de su archivo', () => {
    for (const m of MIGRACIONES) {
      expect(m.sql).toBe(readFileSync(`migrations/${m.nombre}`, 'utf8'));
    }
  });

  it('no hay punto y coma dentro de comentarios', () => {
    for (const m of MIGRACIONES) {
      const comentarios = m.sql
        .split('\n')
        .filter(l => l.trim().startsWith('--'));
      expect(comentarios.some(l => l.includes(';'))).toBe(false);
      expect(sentencias(m.sql).every(s => s.length > 0)).toBe(true);
    }
  });
});
