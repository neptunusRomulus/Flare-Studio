import { Input } from '@/components/ui/input';
import { WaypointsField } from '@/components/ui/structured-inputs';
import { Label } from '@/components/ui/label';
import { HintLabel } from '@/components/ui/field-hint';
import type { MapObject } from '@/types';
import { propertyRecord } from '@/editor/propertyText';
import DirectionPicker from '@/components/actor/DirectionPicker';
import PresetReference from '@/components/actor/PresetReference';
import EnemySpawnConditionsSection from '@/components/enemies/EnemySpawnConditionsSection';

export default function NpcInstanceFields({
  editingObject,
  setEditingObject,
  getEditingObjectProperty,
  updateEditingObjectProperty,
  projectPath,
  onEditPreset,
  onMakeUnique,
}: {
  editingObject: MapObject;
  setEditingObject: (obj: MapObject) => void;
  getEditingObjectProperty: (key: string, fallback?: string) => string;
  updateEditingObjectProperty: (key: string, value: string | null) => void;
  projectPath?: string | null;
  onEditPreset: () => void;
  onMakeUnique: () => void;
}) {
  const values = propertyRecord(editingObject.properties as Record<string, string | string[]> | undefined);
  return (
    <div className="space-y-4">
      <PresetReference
        kind="NPC"
        name={editingObject.name || ''}
        onEditPreset={onEditPreset}
        onMakeUnique={onMakeUnique}
      />

      <div className="flex gap-3 items-end">
        <div className="w-28">
          <Label className="text-xs text-muted-foreground font-normal">Position</Label>
          <div className="flex items-center gap-1 mt-1">
            <Input aria-label="NPC instance X" type="number" value={editingObject.x}
              onChange={(e) => setEditingObject({ ...editingObject, x: Number(e.target.value) })}
              className="h-8 w-11 px-1 text-center" />
            <span className="text-muted-foreground text-xs">,</span>
            <Input aria-label="NPC instance Y" type="number" value={editingObject.y}
              onChange={(e) => setEditingObject({ ...editingObject, y: Number(e.target.value) })}
              className="h-8 w-11 px-1 text-center" />
          </div>
        </div>
        <div className="flex-1">
          <HintLabel className="text-xs text-muted-foreground font-normal" hint="Radius in tiles this NPC can move from its spawn location.">Wander radius</HintLabel>
          <Input aria-label="NPC wander radius" type="number" min={0} value={editingObject.wander_radius ?? 0}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              setEditingObject({ ...editingObject, wander_radius: Number.isFinite(parsed) ? parsed : undefined });
            }}
            className="h-8 mt-1" />
        </div>
      </div>

      <div>
        <HintLabel className="text-xs text-muted-foreground font-normal" hint="Optional patrol path, one x,y pair per line.">Waypoints</HintLabel>
        <WaypointsField ariaLabel="Waypoint" className="mt-1" value={getEditingObjectProperty('waypoints', '')}
          onChange={(value) => updateEditingObjectProperty('waypoints', value)} />
      </div>

      <DirectionPicker
        value={
          getEditingObjectProperty('direction', '')
          || getEditingObjectProperty('map_direction', '')
          || getEditingObjectProperty('spawn_direction', '')
        }
        onChange={(value) => {
          const properties = { ...(editingObject.properties || {}) };
          if (value === null) delete properties.direction;
          else properties.direction = value;
          delete properties.map_direction;
          delete properties.spawn_direction;
          setEditingObject({ ...editingObject, properties });
        }}
      />

      <EnemySpawnConditionsSection
        values={values}
        onChange={(key, value) => updateEditingObjectProperty(key, value)}
        projectPath={projectPath || ''}
        showEnemyOnly={false}
      />
    </div>
  );
}
