import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Group } from '../../lib/api';
import { useApi } from '../../lib/useApi';

/**
 * Grupo con el que se trabaja: el propio (grupos) o el elegido (administración, ?g=ID).
 * Con `autoSelect: false` no se elige ninguno por defecto si hay varios (se muestra la lista).
 */
export function useGroupSelection({ autoSelect = true }: { autoSelect?: boolean } = {}) {
  const { data, error, loading } = useApi<{ groups: Group[] }>('/api/my/groups');
  const [params, setParams] = useSearchParams();
  const groups = data?.groups ?? [];
  const fromUrl = Number(params.get('g')) || null;
  const [selected, setSelected] = useState<number | null>(fromUrl);

  // La URL manda (atrás/adelante del navegador).
  useEffect(() => setSelected(fromUrl), [fromUrl]);

  useEffect(() => {
    if (!groups.length) return;
    if (selected && groups.some((g) => g.id === selected)) return;
    if (autoSelect || groups.length === 1) setSelected(groups[0].id);
    else if (selected) setSelected(null);
  }, [groups, selected, autoSelect]);

  const select = (id: number | null) => {
    setSelected(id);
    setParams((p) => {
      if (id) p.set('g', String(id));
      else p.delete('g');
      return p;
    });
  };
  return { groups, groupId: selected, select, error, loading };
}
