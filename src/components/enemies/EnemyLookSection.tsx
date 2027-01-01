import { Input } from '@/components/ui/input';
import { ChipsField } from '@/components/ui/structured-inputs';
import { ReferenceField } from '@/components/ui/reference-field';
import { useProjectReferences } from '@/hooks/useProjectReferences';
import { enemyPropertyTooltips } from './enemyModel';
import { Flag, LabelWithTooltip, MoreToggle, EditorSection, enemyInputCls } from './enemyFormPrimitives';

export type EnemyLookSectionProps = {
  projectPath: string;
  sfxAttack: string; setSfxAttack: (v: string) => void;
  sfxHit: string; setSfxHit: (v: string) => void;
  sfxDie: string; setSfxDie: (v: string) => void;
  sfxCritDie: string; setSfxCritDie: (v: string) => void;
  sfxBlock: string; setSfxBlock: (v: string) => void;
  sfxLevelup: string; setSfxLevelup: (v: string) => void;
  sfxLowhp: string; setSfxLowhp: (v: string) => void;
  gfx: string; setGfx: (v: string) => void;
  tilesetPath: string; setTilesetPath: (v: string) => void;
  portraitPath: string; setPortraitPath: (v: string) => void;
  renderLayers: string; setRenderLayers: (v: string) => void;
  animationSlots: string; setAnimationSlots: (v: string) => void;
  suppressHp: boolean; setSuppressHp: (v: boolean) => void;
  corpseHasCollision: boolean; setCorpseHasCollision: (v: boolean) => void;
  corpseHasTimeout: boolean; setCorpseHasTimeout: (v: boolean) => void;
  corpseRenderBelow: boolean; setCorpseRenderBelow: (v: boolean) => void;
  lookMore: boolean; setLookMore: React.Dispatch<React.SetStateAction<boolean>>;
};

const EnemyLookSection = ({
  projectPath,
  sfxAttack, setSfxAttack,
  sfxHit, setSfxHit,
  sfxDie, setSfxDie,
  sfxCritDie, setSfxCritDie,
  sfxBlock, setSfxBlock,
  sfxLevelup, setSfxLevelup,
  sfxLowhp, setSfxLowhp,
  gfx, setGfx,
  tilesetPath, setTilesetPath,
  portraitPath, setPortraitPath,
  renderLayers, setRenderLayers,
  animationSlots, setAnimationSlots,
  suppressHp, setSuppressHp,
  corpseHasCollision, setCorpseHasCollision,
  corpseHasTimeout, setCorpseHasTimeout,
  corpseRenderBelow, setCorpseRenderBelow,
  lookMore, setLookMore,
}: EnemyLookSectionProps) => {
  const soundOptions = useProjectReferences(projectPath, 'sounds');
  return (
    <EditorSection title="Look & sounds">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <LabelWithTooltip field="sfxAttack">Attack sound</LabelWithTooltip>
          <ReferenceField value={sfxAttack} onChange={setSfxAttack} options={soundOptions} allowCustom searchLabel="sounds" ariaLabel="Attack sound" placeholder="Choose a sound" />
        </div>
        <div className="space-y-1">
          <LabelWithTooltip field="sfxHit">Hit sound</LabelWithTooltip>
          <ReferenceField value={sfxHit} onChange={setSfxHit} options={soundOptions} allowCustom searchLabel="sounds" ariaLabel="Hit sound" placeholder="Choose a sound" />
        </div>
        <div className="space-y-1">
          <LabelWithTooltip field="sfxDie">Death sound</LabelWithTooltip>
          <ReferenceField value={sfxDie} onChange={setSfxDie} options={soundOptions} allowCustom searchLabel="sounds" ariaLabel="Death sound" placeholder="Choose a sound" />
        </div>
      </div>
      <MoreToggle open={lookMore} onToggle={() => setLookMore((v) => !v)}>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <LabelWithTooltip field="gfx">GFX (deprecated)</LabelWithTooltip>
            <Input value={gfx} onChange={(e) => setGfx(e.target.value)} placeholder="Replaced by Animations on save" className={enemyInputCls} />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="tilesetPath">Tileset source</LabelWithTooltip>
            <Input value={tilesetPath} onChange={(e) => setTilesetPath(e.target.value)} className={`${enemyInputCls} font-mono`} />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="portrait">Portrait path</LabelWithTooltip>
            <Input value={portraitPath} onChange={(e) => setPortraitPath(e.target.value)} className={`${enemyInputCls} font-mono`} />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="renderLayers">Render layers</LabelWithTooltip>
            <ChipsField value={renderLayers} onChange={setRenderLayers} ariaLabel="Render layers" placeholder="Add layer" />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="animationSlots">Animation slots</LabelWithTooltip>
            <ChipsField value={animationSlots} onChange={setAnimationSlots} ariaLabel="Animation slots" placeholder="Add slot" />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="sfxCritDie">Crit death sound</LabelWithTooltip>
            <ReferenceField value={sfxCritDie} onChange={setSfxCritDie} options={soundOptions} allowCustom searchLabel="sounds" ariaLabel="Crit death sound" placeholder="Choose a sound" />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="sfxBlock">Block sound</LabelWithTooltip>
            <ReferenceField value={sfxBlock} onChange={setSfxBlock} options={soundOptions} allowCustom searchLabel="sounds" ariaLabel="Block sound" placeholder="Choose a sound" />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="sfxLevelup">Level-up sound</LabelWithTooltip>
            <ReferenceField value={sfxLevelup} onChange={setSfxLevelup} options={soundOptions} allowCustom searchLabel="sounds" ariaLabel="Level-up sound" placeholder="Choose a sound" />
          </div>
          <div className="space-y-1">
            <LabelWithTooltip field="sfxLowhp">Low HP sound</LabelWithTooltip>
            <ReferenceField value={sfxLowhp} onChange={setSfxLowhp} options={soundOptions} allowCustom searchLabel="sounds" ariaLabel="Low HP sound" placeholder="Choose a sound" />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 pt-1">
          <Flag checked={suppressHp} onChange={setSuppressHp} label="Hide HP bar" tip={enemyPropertyTooltips.suppressHp} />
          <Flag checked={corpseHasCollision} onChange={setCorpseHasCollision} label="Corpse blocks movement" tip={enemyPropertyTooltips.corpseHasCollision} />
          <Flag checked={corpseHasTimeout} onChange={setCorpseHasTimeout} label="Corpse disappears" tip={enemyPropertyTooltips.corpseHasTimeout} />
          <Flag checked={corpseRenderBelow} onChange={setCorpseRenderBelow} label="Draw corpse below" tip={enemyPropertyTooltips.corpseRenderBelow} />
        </div>
      </MoreToggle>
    </EditorSection>
  );
};

export default EnemyLookSection;
