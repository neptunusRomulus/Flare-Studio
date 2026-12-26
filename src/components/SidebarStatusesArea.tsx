import React from 'react';
import PowersPanel from '@/components/powers/PowersPanel';

type Props = {
  handleOpenStatusDialog: () => void;
  projectPath?: string | null;
};

/** Statuses layer: Buffs, Debuffs and Story Flags. */
const SidebarStatusesArea: React.FC<Props> = ({ projectPath }) => <PowersPanel projectPath={projectPath} mode="statuses" />;

export default SidebarStatusesArea;
