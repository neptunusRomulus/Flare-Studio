import { useEffect, useState } from 'react';
import type { ChoiceOption } from '@/components/ui/choice-popover';
import { loadProjectList, type ProjectReferenceKind } from '@/editor/projectReferences';
import { ITEM_RANDOMIZER_CHANGED_EVENT } from '@/editor/itemRandomizer';

/** Project-backed values for one field, cached per project and kind. */
export function useProjectReferences(projectPath: string | null | undefined, kind: ProjectReferenceKind): ChoiceOption[] {
  const [options, setOptions] = useState<ChoiceOption[]>([]);
  useEffect(() => {
    let live = true;
    const load = (force = false) => {
      void loadProjectList(projectPath, kind, undefined, force).then((next) => {
        if (live) setOptions(next);
      });
    };
    load();
    const refresh = () => load(true);
    window.addEventListener('focus', refresh);
    window.addEventListener('flare-studio:story-flags', refresh);
    if (kind === 'itemRandomizers') window.addEventListener(ITEM_RANDOMIZER_CHANGED_EVENT, refresh);
    return () => {
      live = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('flare-studio:story-flags', refresh);
      window.removeEventListener(ITEM_RANDOMIZER_CHANGED_EVENT, refresh);
    };
  }, [projectPath, kind]);
  return options;
}
