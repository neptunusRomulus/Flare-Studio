import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import Tooltip from '@/components/ui/tooltip';
import { Check, ChevronDown, ChevronUp, HelpCircle, Image, User } from 'lucide-react';
import NpcAssetThumb from '@/components/NpcAssetThumb';
import SpriteFrameThumb from '@/components/SpriteFrameThumb';
import {
  enemyLookSelectionProps,
  findEnemyLook,
  resolveEnemyLooks,
  resolveEnemyPortraits,
  type EnemyLookOption,
} from '@/flare/enemyAppearance';
import { portraitSelectionProps, type NpcPortraitOption } from '@/flare/npcAppearance';
import { frameRectAt, parseSpriteSheetSpec } from '@/editor/spriteSheet';
import { HintIcon } from '@/components/ui/field-hint';
import { requestHelpTopic } from '@/help/helpRequest';

type Props = {
  projectPath: string;
  animations: string;
  tilesetPath: string;
  portraitPath: string;
  spriteSheet?: string;
  onSelectLook: (props: Record<string, string | null>) => void;
  onSelectPortrait: (props: Record<string, string | null>) => void;
  onImportSpriteSheet: () => void;
  onImportPortrait: () => void;
  fullSheet: boolean;
  onFullSheetChange: (full: boolean) => void;
};

/** Enemy sprite + portrait picker: fantasycore first, then the project's own files. */
const EnemyAppearancePicker = ({
  projectPath,
  animations,
  tilesetPath,
  portraitPath,
  spriteSheet,
  onSelectLook,
  onSelectPortrait,
  onImportSpriteSheet,
  onImportPortrait,
  fullSheet,
  onFullSheetChange,
}: Props) => {
  const [looksExpanded, setLooksExpanded] = useState(true);
  const [portraitsExpanded, setPortraitsExpanded] = useState(false);
  const [looks, setLooks] = useState<EnemyLookOption[]>([]);
  const [portraits, setPortraits] = useState<NpcPortraitOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [nextLooks, nextPortraits] = await Promise.all([
        resolveEnemyLooks(projectPath),
        resolveEnemyPortraits(projectPath),
      ]);
      if (cancelled) return;
      setLooks(nextLooks);
      setPortraits(nextPortraits);
    })();
    return () => { cancelled = true; };
  }, [projectPath]);

  const selectedLook = findEnemyLook(looks, animations, tilesetPath);
  const sheetSpec = parseSpriteSheetSpec(spriteSheet);
  const importedLook = sheetSpec && tilesetPath && (tilesetPath.startsWith('data:') || /\.png$/i.test(tilesetPath))
    ? { imagePath: tilesetPath, frame: frameRectAt(sheetSpec, 0, 0) }
    : null;

  return (
    <div className="border border-border rounded-md bg-muted/20">
      <Collapsible open={looksExpanded} onOpenChange={setLooksExpanded}>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="w-full h-auto px-3 py-2 justify-start gap-2 text-sm font-semibold hover:bg-muted/50 rounded-t-md rounded-b-none"
          >
            {looksExpanded ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
            <span>Sprite</span>
            <HintIcon hint={"Pick an enemy sprite from fantasycore (or the project). Sets animations on save."} className="w-3.5 h-3.5 text-muted-foreground" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="px-3 pb-3">
            {importedLook ? (
              <div className="mb-2">
                <SpriteFrameThumb
                  imagePath={importedLook.imagePath.startsWith('data:') || importedLook.imagePath.startsWith('/') || importedLook.imagePath.includes(':') ? importedLook.imagePath : `${projectPath}/${importedLook.imagePath}`}
                  frame={importedLook.frame}
                  alt="Imported sprite sheet"
                  title="Imported sprite sheet"
                  selected
                  className="h-16 w-24"
                />
              </div>
            ) : null}
            {looks.length > 0 ? (
              <div className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1">
                {looks.map((look) => (
                  <SpriteFrameThumb
                    key={`${look.source}:${look.animation}`}
                    imagePath={look.imagePath}
                    frame={look.frame}
                    alt={look.label}
                    title={look.label}
                    selected={selectedLook?.animation === look.animation}
                    onClick={() => onSelectLook(enemyLookSelectionProps(look))}
                    className="h-16 w-full"
                  />
                ))}
              </div>
            ) : (
              <Tooltip content="Import a sprite sheet, or install Flare with fantasycore, to see enemy sprites here.">
                <p className="text-xs text-muted-foreground">No sprites yet</p>
              </Tooltip>
            )}
            <div className="mt-2 flex items-center gap-1">
              <Button type="button" size="sm" className="h-7 px-2 gap-1.5 shadow-[0_0_14px_hsl(var(--primary)/0.35)]" onClick={onImportSpriteSheet}>
                <Image className="w-3.5 h-3.5" />
                <span className="text-xs">Import sprite sheet</span>
              </Button>
              <Tooltip content="New here? Open the sprite sheet guide">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-full border-primary/40 bg-primary/15 text-primary shadow-[0_0_12px_hsl(var(--primary)/0.45)] hover:bg-primary/25 hover:text-primary"
                  aria-label="Sprite sheet help"
                  onClick={() => requestHelpTopic('spritesheets')}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </Button>
              </Tooltip>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Switch
                id="enemy-full-animation-set"
                checked={fullSheet}
                onCheckedChange={onFullSheetChange}
              />
              <label htmlFor="enemy-full-animation-set" className="text-xs">
                Full animation set (44 columns)
              </label>
              <HintIcon hint="Off: stance + run from a 12-column sheet. On: the 44-column sheet with swing, cast, shoot, block, hit, die, critdie and spawn." />
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <Collapsible open={portraitsExpanded} onOpenChange={setPortraitsExpanded}>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="w-full h-auto px-3 py-2 justify-start gap-2 text-sm font-medium hover:bg-muted/50 rounded-none"
          >
            {portraitsExpanded ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
            <span>Portrait</span>
            <HintIcon hint={"Optional portrait for this enemy, shown in Studio lists."} className="w-3.5 h-3.5 text-muted-foreground" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="px-3 pb-3">
            {portraits.length > 0 ? (
              <div className="grid grid-cols-6 gap-2 max-h-40 overflow-y-auto pr-1">
                {portraits.map((portrait) => (
                  <NpcAssetThumb
                    key={`${portrait.source}:${portrait.path}`}
                    imagePath={portrait.imagePath}
                    alt={portrait.label}
                    title={portrait.label}
                    selected={portraitPath === portrait.path || portraitPath === portrait.imagePath}
                    onClick={() => onSelectPortrait(portraitSelectionProps(portrait))}
                    className="h-14 w-full"
                  />
                ))}
              </div>
            ) : (
              <Tooltip content="Add portraits to fantasycore or the project to pick one here.">
                <p className="text-xs text-muted-foreground">No portraits yet</p>
              </Tooltip>
            )}
            <div className="mt-2 flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 gap-1.5" onClick={onImportPortrait}>
                <User className="w-3.5 h-3.5" />
                <span className="text-xs">Import portrait</span>
              </Button>
              <span className="text-[10px] text-muted-foreground">Studio preview only</span>
            </div>
            {portraitPath ? (
              <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                <Check className="w-3 h-3 text-green-500" /> {portraitPath}
              </span>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
};

export default EnemyAppearancePicker;
