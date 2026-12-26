import React, { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { AlertTriangle, Plus, Search, X } from 'lucide-react';
import ChoicePopover from '@/components/ui/choice-popover';
import { HintIcon } from '@/components/ui/field-hint';
import EnemyAppearancePicker from '@/components/enemies/EnemyAppearancePicker';
import SpriteFrameThumb from '@/components/SpriteFrameThumb';
import { useProjectReferences } from '@/hooks/useProjectReferences';
import { findEnemyLook, resolveEnemyLooks, type EnemyLookOption } from '@/flare/enemyAppearance';
import { frameRectAt, parseSpriteSheetSpec } from '@/editor/spriteSheet';
import { normalizeEnemyRarity, type EnemyPowerEntry, type EnemyRarity } from '@/editor/enemyReadiness';
import { enemyPropertyTooltips } from './enemyModel';
import {
  EditorSection,
  LabelWithTooltip,
  enemyInputCls,
  enemyRequiredAreaCls,
  enemyRequiredControlCls,
} from './enemyFormPrimitives';

export type EnemyEssentialsSectionProps = {
  projectPath: string;
  hasInclude?: boolean;
  rarity: EnemyRarity;
  setRarity: (v: EnemyRarity) => void;
  level: string;
  setLevel: (v: string) => void;
  categories: string[];
  toggleCategory: (cat: string) => void;
  addCategory: (name: string) => void;
  placementCategory: string;
  hp: string;
  setHp: (v: string) => void;
  powers: EnemyPowerEntry[];
  setPowers: React.Dispatch<React.SetStateAction<EnemyPowerEntry[]>>;
  powersList: string;
  setPowersList: (v: string) => void;
  combat: boolean;
  onCombatChange: (combat: boolean) => void;
  animations: string;
  setAnimations: (v: string) => void;
  tilesetPath: string;
  setTilesetPath: (v: string) => void;
  gfx: string;
  setGfx: (v: string) => void;
  portraitPath: string;
  setPortraitPath: (v: string) => void;
  spriteSheet: string;
  onImportSpriteSheet: () => void;
  onImportPortrait: () => void;
  onClearSpriteSheet: () => void;
};

const EnemyEssentialsSection = ({
  projectPath,
  hasInclude = false,
  rarity,
  setRarity,
  level,
  setLevel,
  categories,
  toggleCategory,
  addCategory,
  placementCategory,
  hp,
  setHp,
  powers,
  setPowers,
  powersList,
  setPowersList,
  combat,
  onCombatChange,
  animations,
  setAnimations,
  tilesetPath,
  setTilesetPath,
  gfx,
  setGfx,
  portraitPath,
  setPortraitPath,
  spriteSheet,
  onImportSpriteSheet,
  onImportPortrait,
  onClearSpriteSheet,
}: EnemyEssentialsSectionProps) => {
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCatInput, setNewCatInput] = useState('');
  const [looks, setLooks] = useState<EnemyLookOption[]>([]);
  const powerOptions = useProjectReferences(projectPath, 'powers');

  useEffect(() => {
    let cancelled = false;
    resolveEnemyLooks(projectPath)
      .then((next) => { if (!cancelled) setLooks(next); })
      .catch(() => { if (!cancelled) setLooks([]); });
    return () => { cancelled = true; };
  }, [projectPath]);

  const selectedLook = findEnemyLook(looks, animations, tilesetPath);
  const sheetSpec = parseSpriteSheetSpec(spriteSheet);
  const importedPreview = sheetSpec && tilesetPath && (tilesetPath.startsWith('data:') || /\.png$/i.test(tilesetPath))
    ? { imagePath: tilesetPath, frame: frameRectAt(sheetSpec, 0, 0) }
    : null;
  const previewPath = importedPreview?.imagePath || selectedLook?.imagePath || null;
  const previewFrame = importedPreview?.frame || selectedLook?.frame || null;
  const hasAppearance = Boolean(animations.trim() || gfx.trim() || hasInclude);

  const applyLook = (props: Record<string, string | null>) => {
    onClearSpriteSheet();
    if ('animations' in props) setAnimations(props.animations || '');
    if ('tilesetPath' in props) setTilesetPath(props.tilesetPath || '');
    if ('gfx' in props) setGfx(props.gfx || '');
  };
  const applyPortrait = (props: Record<string, string | null>) => {
    if ('portraitPath' in props) setPortraitPath(props.portraitPath || '');
  };
  const submitCategory = () => {
    const trimmed = newCatInput.trim();
    if (trimmed) addCategory(trimmed);
    setNewCatInput('');
    setIsAddingCategory(false);
  };

  return (
    <EditorSection title="Essentials">
      <p className="text-[11px] leading-snug text-muted-foreground">
        Required fields are marked with <span className="text-orange-500 font-medium">*</span>. Your enemy can be placed on a map once all required fields are filled.
      </p>

      <div className="grid grid-cols-[116px_1fr] gap-4">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground font-normal">Appearance</Label>
          <div className={`relative h-28 w-28 overflow-hidden rounded-md border border-border bg-muted/30 flex items-center justify-center ${!hasAppearance ? enemyRequiredAreaCls : ''}`}>
            {previewPath ? (
              <SpriteFrameThumb
                imagePath={previewPath}
                frame={previewFrame}
                alt={selectedLook?.label || animations || 'Enemy appearance'}
                className="h-full w-full"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 px-2 text-center text-[10px] text-muted-foreground">
                {!hasAppearance ? <AlertTriangle className="w-4 h-4 text-orange-500" /> : null}
                <span>{animations.trim() || gfx.trim() ? 'No preview available' : 'No sprite assigned'}</span>
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex items-center gap-2">
            <Switch id="enemy-combat-set" checked={combat} onCheckedChange={onCombatChange} />
            <label htmlFor="enemy-combat-set" className="text-xs">Fighter</label>
            <HintIcon hint="Includes attack, hit, die and spawn animations when importing a sprite sheet. Off imports idle and walking only." />
          </div>

          <div className="space-y-1">
            <LabelWithTooltip field="animations" required>Animations</LabelWithTooltip>
            <Input
              value={animations}
              onChange={(e) => setAnimations(e.target.value)}
              placeholder="animations/enemies/goblin.txt"
              className={`${enemyInputCls} font-mono ${enemyRequiredControlCls}`}
            />
          </div>
        </div>
      </div>

      <EnemyAppearancePicker
        projectPath={projectPath}
        animations={animations}
        tilesetPath={tilesetPath}
        spriteSheet={spriteSheet}
        portraitPath={portraitPath}
        onSelectLook={applyLook}
        onSelectPortrait={applyPortrait}
        onImportSpriteSheet={onImportSpriteSheet}
        onImportPortrait={onImportPortrait}
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <LabelWithTooltip field="rarity" required>Rarity</LabelWithTooltip>
          <Select value={rarity} onValueChange={(v) => setRarity(normalizeEnemyRarity(v) || 'common')}>
            <SelectTrigger className={`h-7 text-xs ${enemyRequiredControlCls}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="common">Common</SelectItem>
              <SelectItem value="uncommon">Uncommon</SelectItem>
              <SelectItem value="rare">Rare</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <LabelWithTooltip field="level" required>Enemy level</LabelWithTooltip>
          <Input type="number" min="1" step="1" value={level} onChange={(e) => setLevel(e.target.value)} className={`h-7 text-xs ${enemyRequiredControlCls}`} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <LabelWithTooltip field="hp" required>Health</LabelWithTooltip>
          <Input type="number" value={hp} onChange={(e) => setHp(e.target.value)} className={`${enemyInputCls} ${enemyRequiredControlCls}`} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground font-normal flex items-center gap-1">
            Placement category
            <HintIcon hint="A map spawn uses only the first category; all categories stay in the enemy file." />
          </Label>
          <Input
            readOnly
            value={placementCategory || 'Not set'}
            className={`${enemyInputCls} font-mono text-muted-foreground`}
          />
        </div>
      </div>

      <div className="space-y-1">
        <LabelWithTooltip field="categories" required>Categories</LabelWithTooltip>
        <div className={`flex flex-wrap gap-1.5 p-1 -m-1 ${enemyRequiredAreaCls}`}>
          {categories.map((cat) => (
            <Badge key={cat} variant="secondary" className="pl-2 pr-1 h-6 gap-1 bg-background border-border/50">
              {cat}
              <Button type="button" variant="ghost" size="icon" onClick={() => toggleCategory(cat)} className="h-auto w-auto p-0 hover:bg-transparent hover:text-red-500 transition-colors" aria-label={`Remove ${cat}`}>
                <X className="w-3 h-3" />
              </Button>
            </Badge>
          ))}
          {isAddingCategory ? (
            <div className="flex gap-1.5">
              <Input
                autoFocus
                value={newCatInput}
                onChange={(e) => setNewCatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitCategory()}
                placeholder="Category name"
                className="h-7 text-xs w-32"
              />
              <Button type="button" size="sm" onClick={submitCategory} className="h-7 px-2">Add</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setIsAddingCategory(false); setNewCatInput(''); }} className="h-7 px-2"><X className="w-3 h-3" /></Button>
            </div>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => setIsAddingCategory(true)} className="h-7 text-[10px] border-dashed">
              <Plus className="w-3 h-3 mr-1" /> Add category
            </Button>
          )}
        </div>
      </div>

      <div className={`space-y-2 ${powers.length === 0 && !powersList ? `${enemyRequiredAreaCls} p-1.5 -m-1.5` : ''}`}>
        <div className="flex items-center justify-between">
          <LabelWithTooltip field="power" required className="text-xs">Attack power</LabelWithTooltip>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setPowersList('');
              setPowers((prev) => [...prev, { state: 'melee', id: '', chance: 100 }]);
            }}
            className="h-7 text-[10px]"
          >
            <Plus className="w-3 h-3 mr-1" /> Add power
          </Button>
        </div>
        {powersList && powers.length === 0 && (
          <Input
            value={powersList}
            onChange={(e) => setPowersList(e.target.value)}
            placeholder="power=melee,fireball,100"
            className={`${enemyInputCls} font-mono ${enemyRequiredControlCls}`}
          />
        )}
        <div className="space-y-1.5">
          {powers.map((pow, index) => (
            <div key={index} className="flex items-center gap-1.5">
              <Select value={pow.state} onValueChange={(v) => {
                const next = [...powers];
                next[index] = { ...next[index], state: v };
                setPowersList('');
                setPowers(next);
              }}>
                <SelectTrigger className="h-7 w-28 text-[11px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="melee">Melee</SelectItem>
                  <SelectItem value="ranged">Ranged</SelectItem>
                  <SelectItem value="beacon">Beacon</SelectItem>
                  <SelectItem value="on_hit">On hit</SelectItem>
                  <SelectItem value="on_death">On death</SelectItem>
                  <SelectItem value="on_half_dead">On half dead</SelectItem>
                  <SelectItem value="on_join_combat">On join combat</SelectItem>
                  <SelectItem value="on_debuff">On debuff</SelectItem>
                </SelectContent>
              </Select>
              <Input
                placeholder="Power ID"
                value={pow.id}
                onChange={(e) => {
                  const next = [...powers];
                  next[index] = { ...next[index], id: e.target.value };
                  setPowersList('');
                  setPowers(next);
                }}
                className={`${enemyInputCls} flex-1`}
              />
              {powerOptions.length > 0 && (
                <ChoicePopover
                  options={powerOptions}
                  value={pow.id}
                  searchLabel="powers"
                  align="right"
                  trigger={(open, toggle) => (
                    <Button type="button" variant="ghost" size="icon" aria-label={`Choose power ${index + 1}`} aria-expanded={open} onClick={toggle} className="h-7 w-7 shrink-0">
                      <Search className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  onSelect={(value) => {
                    const next = [...powers];
                    next[index] = { ...next[index], id: value };
                    setPowersList('');
                    setPowers(next);
                  }}
                />
              )}
              <Input
                type="number"
                aria-label="Power chance"
                value={pow.chance}
                onChange={(e) => {
                  const next = [...powers];
                  next[index] = { ...next[index], chance: Number(e.target.value) };
                  setPowersList('');
                  setPowers(next);
                }}
                className={`${enemyInputCls} w-16 text-center`}
              />
              <span className="text-[10px] text-muted-foreground">%</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove power"
                className="h-auto w-auto p-0 text-muted-foreground hover:text-foreground hover:bg-transparent"
                onClick={() => {
                  setPowersList('');
                  setPowers((prev) => prev.filter((_, i) => i !== index));
                }}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </div>
    </EditorSection>
  );
};

export default EnemyEssentialsSection;
