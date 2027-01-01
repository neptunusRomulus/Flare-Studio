import { useContext, useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Coins, Flag, Gift, Package, Plus, Search, Sparkles, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';
import { joinStatusList, splitStatusList } from '@/editor/questSteps';
import AppContext from '@/context/AppContext';
import { loadProjectTextMap } from '@/editor/projectFiles';
import { findTurnInTarget, listMapEvents } from '@/editor/questRewards';
import { FieldHint } from '@/components/ui/field-hint';
import ChoicePopover from '@/components/ui/choice-popover';
import { useProjectReferences } from '@/hooks/useProjectReferences';

export type WhenDoneRewards = {
  set_status?: string;
  reward_xp?: string;
  reward_currency?: string;
  reward_item?: string;
  reward_loot?: string;
  event_path?: string;
  event_key?: string;
};

type Props = {
  completeStatus: string;
  onCompleteStatusChange: (value: string) => void;
  rewards: WhenDoneRewards;
  onRewardsChange: (rewards: WhenDoneRewards) => void;
  items?: Array<{ id: string | number; name?: string }>;
  questId?: string;
};

type OpenKey = 'flags' | 'items' | 'xp' | 'currency' | 'loot' | null;

const WhenDoneRow = ({ completeStatus, onCompleteStatusChange, rewards = {}, onRewardsChange, items = [], questId = '' }: Props) => {
  const [open, setOpen] = useState<OpenKey>(null);
  const ctx = useContext(AppContext);
  const projectPath = typeof ctx?.currentProjectPath === 'string' ? ctx.currentProjectPath : null;
  const [turnIn, setTurnIn] = useState<string | null>(null);
  const [events, setEvents] = useState<Array<{ path: string; eventKey: string; label: string }>>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!projectPath || !questId) {
        if (!cancelled) { setTurnIn(null); setEvents([]); }
        return;
      }
      const files = await loadProjectTextMap(projectPath);
      if (cancelled) return;
      const target = findTurnInTarget(files, questId, completeStatus);
      setTurnIn(target && target.kind === 'npc' ? `${target.dialogueId} (${target.path})` : null);
      setEvents(listMapEvents(files));
    })();
    return () => { cancelled = true; };
  }, [projectPath, questId, completeStatus]);
  const lootTables = useProjectReferences(projectPath, 'lootTables');
  const itemChoices = items.map((item) => ({ value: String(item.id), label: item.name || String(item.id), hint: String(item.id) }));
  const flags = splitStatusList(completeStatus);
  const setFlags = splitStatusList(rewards.set_status);
  const itemTokens = splitStatusList(rewards.reward_item);
  const toggle = (key: OpenKey) => setOpen((current) => (current === key ? null : key));

  return (
    <div className="relative space-y-1 pt-1 border-t border-border/60">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">When done</div>
      <div className="flex flex-wrap items-center gap-1">
        <IconButton
          label="Story Flags"
          tip="complete_status — the quest is shown as complete when these flags are set. set_status is an event key."
          icon={Flag}
          active={flags.length + setFlags.length > 0}
          onClick={() => toggle('flags')}
        />
        <IconButton label="Items" tip="reward_item" icon={Package} active={itemTokens.length > 0} onClick={() => toggle('items')} />
        <IconButton label="XP" tip="reward_xp" icon={Sparkles} active={!!rewards.reward_xp} onClick={() => toggle('xp')} />
        <IconButton label="Currency" tip="reward_currency" icon={Coins} active={!!rewards.reward_currency} onClick={() => toggle('currency')} />
        <IconButton label="Loot" tip="reward_loot" icon={Gift} active={!!rewards.reward_loot} onClick={() => toggle('loot')} />
      </div>
      {turnIn ? (
        <FieldHint hint={`Rewards go to the turn-in dialog ${turnIn}.`}>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Turn-in {turnIn}</div>
        </FieldHint>
      ) : (
        <div className="space-y-1">
          <p className="text-[11px] text-muted-foreground">No turn-in NPC dialog found. Pick an event to write reward_xp, reward_item, and set_status.</p>
          <Select
            value={rewards.event_path && rewards.event_key ? `${rewards.event_path}::${rewards.event_key}` : '__empty__'}
            onValueChange={(value) => {
              if (!value || value === '__empty__') {
                onRewardsChange({ ...rewards, event_path: '', event_key: '' });
                return;
              }
              const at = value.indexOf('::');
              const path = at >= 0 ? value.slice(0, at) : value;
              const key = at >= 0 ? value.slice(at + 2) : '';
              onRewardsChange({ ...rewards, event_path: path, event_key: key });
            }}
          >
            <SelectTrigger className="h-6 text-[11px]">
              <SelectValue placeholder="Event" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__empty__">Event</SelectItem>
              {events.map((event) => (
                <SelectItem key={`${event.path}::${event.eventKey}`} value={`${event.path}::${event.eventKey}`}>{event.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {open === 'flags' && (
        <Panel onClose={() => setOpen(null)}>
          <p className="text-[11px] text-muted-foreground">complete_status</p>
          {flags.map((flag, index) => (
            <FlagInput
              key={`c-${index}`}
              value={flag}
              onChange={(value) => onCompleteStatusChange(joinStatusList(flags.map((entry, i) => (i === index ? value : entry))))}
              onRemove={() => onCompleteStatusChange(joinStatusList(flags.filter((_, i) => i !== index)))}
            />
          ))}
          <Button type="button" variant="ghost" className="h-auto text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 px-1 py-0" onClick={() => onCompleteStatusChange(joinStatusList([...flags, '']))}>
            <Plus className="w-3 h-3" /> Flag
          </Button>
          <p className="text-[11px] text-muted-foreground pt-1">set_status</p>
          {setFlags.map((flag, index) => (
            <FlagInput
              key={`s-${index}`}
              value={flag}
              onChange={(value) => onRewardsChange({ ...rewards, set_status: joinStatusList(setFlags.map((entry, i) => (i === index ? value : entry))) })}
              onRemove={() => onRewardsChange({ ...rewards, set_status: joinStatusList(setFlags.filter((_, i) => i !== index)) })}
            />
          ))}
          <Button type="button" variant="ghost" className="h-auto text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 px-1 py-0" onClick={() => onRewardsChange({ ...rewards, set_status: joinStatusList([...setFlags, '']) })}>
            <Plus className="w-3 h-3" /> Flag
          </Button>
        </Panel>
      )}
      {open === 'items' && (
        <Panel onClose={() => setOpen(null)}>
          {itemTokens.map((token, index) => (
            <div key={`i-${index}`} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <ChoicePopover
                  options={itemChoices}
                  value={token.split(':')[0] || ''}
                  searchLabel="items"
                  trigger={(open, toggle) => (
                    <Button type="button" variant="outline" aria-label="Choose reward item" aria-expanded={open} onClick={toggle} className="h-6 w-full justify-between px-2 text-[11px] font-normal">
                      <span className="truncate">{items.find((item) => String(item.id) === token.split(':')[0])?.name || token.split(':')[0] || 'Item'}</span>
                      <ChevronDown className="ml-1 h-3 w-3 shrink-0 opacity-60" />
                    </Button>
                  )}
                  onSelect={(value) => {
                    const qty = token.includes(':') ? token.slice(token.indexOf(':')) : '';
                    const next = value || '';
                    onRewardsChange({ ...rewards, reward_item: joinStatusList(itemTokens.map((entry, i) => (i === index ? `${next}${qty}` : entry))) });
                  }}
                />
              </div>
              <Input
                className="h-6 w-12 text-[11px]"
                type="number"
                min={1}
                value={token.split(':')[1] || 1}
                onChange={(e) => {
                  const id = token.split(':')[0];
                  const qty = Math.max(1, Number(e.target.value) || 1);
                  onRewardsChange({ ...rewards, reward_item: joinStatusList(itemTokens.map((entry, i) => (i === index ? `${id}:${qty}` : entry))) });
                }}
              />
              <Button type="button" variant="ghost" size="icon" className="h-auto w-auto p-0" aria-label="Remove" onClick={() => onRewardsChange({ ...rewards, reward_item: joinStatusList(itemTokens.filter((_, i) => i !== index)) })}>
                <X className="w-3 h-3 text-muted-foreground" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="ghost" className="h-auto text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 px-1 py-0" onClick={() => onRewardsChange({ ...rewards, reward_item: joinStatusList([...itemTokens, '']) })}>
            <Plus className="w-3 h-3" /> Item
          </Button>
        </Panel>
      )}
      {open === 'xp' && (
        <Panel onClose={() => setOpen(null)}>
          <Input className="h-7 text-xs" type="number" min={0} value={rewards.reward_xp || ''} placeholder="XP" onChange={(e) => onRewardsChange({ ...rewards, reward_xp: e.target.value })} />
        </Panel>
      )}
      {open === 'currency' && (
        <Panel onClose={() => setOpen(null)}>
          <Input className="h-7 text-xs" type="number" min={0} value={rewards.reward_currency || ''} placeholder="Currency" onChange={(e) => onRewardsChange({ ...rewards, reward_currency: e.target.value })} />
        </Panel>
      )}
      {open === 'loot' && (
        <Panel onClose={() => setOpen(null)}>
          <div className="flex items-center gap-1">
            <Input className="h-7 font-mono text-xs" value={rewards.reward_loot || ''} placeholder="Choose a loot table" onChange={(e) => onRewardsChange({ ...rewards, reward_loot: e.target.value })} />
            {lootTables.length > 0 && (
              <ChoicePopover
                options={lootTables}
                value={rewards.reward_loot || ''}
                searchLabel="loot tables"
                align="right"
                trigger={(open, toggle) => (
                  <Button type="button" variant="ghost" size="icon" aria-label="Choose loot table" aria-expanded={open} onClick={toggle} className="h-7 w-7 shrink-0">
                    <Search className="h-3.5 w-3.5" />
                  </Button>
                )}
                onSelect={(value) => onRewardsChange({ ...rewards, reward_loot: value })}
              />
            )}
          </div>
        </Panel>
      )}
    </div>
  );
};

const FlagInput = ({ value, onChange, onRemove }: { value: string; onChange: (value: string) => void; onRemove: () => void }) => (
  <div className="flex items-center gap-1">
    <Input className="h-6 text-[11px]" list={STORY_FLAG_LIST_ID} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Story Flag" />
    <Button type="button" variant="ghost" size="icon" className="h-auto w-auto p-0" aria-label="Remove" onClick={onRemove}><X className="w-3 h-3 text-muted-foreground" /></Button>
  </div>
);

const Panel = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => (
  <div className="rounded-md border border-border bg-background p-2 space-y-1 shadow-sm">
    {children}
    <Button type="button" variant="ghost" className="sr-only" onClick={onClose}>Close</Button>
  </div>
);

const IconButton = ({
  label, tip, icon: Icon, active, onClick,
}: {
  label: string;
  tip: string;
  icon: typeof Flag;
  active: boolean;
  onClick: () => void;
}) => (
  <FieldHint hint={tip}>
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={`h-6 w-6 inline-flex items-center justify-center rounded border p-0 ${active ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}
    >
      <Icon className="w-3.5 h-3.5" />
    </Button>
  </FieldHint>
);

export default WhenDoneRow;
