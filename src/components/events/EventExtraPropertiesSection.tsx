import EditorPropertyList from '@/components/EditorPropertyList';
import type { ChoiceOption } from '@/components/ui/choice-popover';
import { useProjectReferences } from '@/hooks/useProjectReferences';
import { isStoryFlagType } from '@/editor/powers/storyFlags';
import { newEventExtraRowId, type EventExtraRow } from '@/editor/eventExtraProperties';
import {
  defaultValueForExtraKey,
  extraRowsPalette,
  extraRowsToProperties,
} from '@/components/events/eventExtraPropertiesView';

type Props = {
  rows: EventExtraRow[];
  onRowsChange: (updater: (rows: EventExtraRow[]) => EventExtraRow[]) => void;
  projectPath?: string | null;
};

/** The "More" block: every non-core instance key, editable as rows. */
export default function EventExtraPropertiesSection({ rows, onRowsChange, projectPath }: Props) {
  const statuses = useProjectReferences(projectPath, 'statuses');
  const classes = useProjectReferences(projectPath, 'classes');
  const cutscenes = useProjectReferences(projectPath, 'cutscenes');
  const mapLists = useProjectReferences(projectPath, 'mapLists');

  const appendStatus = (id: string, value: string) => {
    onRowsChange((current) =>
      current.map((row) => {
        if (row.id !== id) return row;
        const existing = row.value.split(',').map((item) => item.trim()).filter(Boolean);
        if (existing.includes(value)) return row;
        return { ...row, value: [...existing, value].join(', ') };
      }),
    );
  };

  const optionsFor = (key: string): ChoiceOption[] => {
    if (isStoryFlagType(key)) return statuses;
    if (key === 'requires_class' || key === 'requires_not_class') return classes;
    if (key === 'cutscene') return cutscenes;
    if (key === 'intermap_random') return mapLists;
    return [];
  };

  const properties = extraRowsToProperties(rows).map((property) => {
    const row = rows.find((item) => item.id === property.key);
    const options = row ? optionsFor(row.key) : [];
    if (options.length === 0 || !row) return property;
    return {
      ...property,
      options,
      onPick: isStoryFlagType(row.key) ? (value: string) => appendStatus(row.id, value) : undefined,
    };
  });

  return (
    <div className="px-1">
      <EditorPropertyList
        title="More"
        properties={properties}
        catalog={extraRowsPalette(rows)}
        onChange={(id, value) => onRowsChange((current) => current.map((row) => (row.id === id ? { ...row, value } : row)))}
        onAdd={(key) => onRowsChange((current) => [...current, { id: newEventExtraRowId(), key, value: defaultValueForExtraKey(key) }])}
        onRemove={(id) => onRowsChange((current) => current.filter((row) => row.id !== id))}
      />
    </div>
  );
}
