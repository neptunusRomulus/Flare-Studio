import React from 'react';
import PowersPanel from '@/components/powers/PowersPanel';

type Props = {
  projectPath?: string | null;
};

/** Skills layer: Skill, Monster Attack, Item Use and Trap powers. */
const SidebarSkillsArea: React.FC<Props> = ({ projectPath }) => <PowersPanel projectPath={projectPath} mode="skills" />;

export default SidebarSkillsArea;
