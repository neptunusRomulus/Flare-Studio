import { useEffect, useMemo, useRef } from 'react';

/** Minimal shape of an editor tab needed to persist the map-tab session. */
export type ProjectSessionTab = {
  id: string;
  name: string;
  projectPath?: string | null;
  tabType?: 'map' | 'enemy';
};

export type ProjectSessionPayload = {
  tabs: Array<{ id: string; name: string }>;
  activeTabId: string | null;
};

type StoredSession = {
  tabs: ReadonlyArray<{ id: string; name: string }>;
  activeTabId: string | null;
};

/** Map file (without extension) that a stored session had active, when it still exists. */
export function findSessionMapName(
  savedSession: StoredSession | null | undefined,
  mapFiles: readonly string[]
): string | undefined {
  if (!savedSession?.activeTabId) return undefined;
  const activeTab = savedSession.tabs.find((tab) => tab.id === savedSession.activeTabId);
  if (!activeTab) return undefined;
  const exists = mapFiles.some(
    (file) => file.replace(/\.(txt|json)$/i, '').toLowerCase() === activeTab.name.toLowerCase()
  );
  return exists ? activeTab.name : undefined;
}

const REOPEN_KEY = 'flare-studio.reopen-project';

function normalizePath(path: string | null | undefined): string {
  return (path ?? '').replace(/\\/g, '/').toLowerCase();
}

/** Map tabs of the current project; enemy/other-project tabs are not part of the session. */
export function filterSessionTabs<T extends ProjectSessionTab>(
  tabs: readonly T[],
  projectPath: string | null | undefined
): T[] {
  const target = normalizePath(projectPath);
  if (!target) return [];
  return tabs.filter((tab) => tab.tabType !== 'enemy' && normalizePath(tab.projectPath) === target);
}

/** Keep the active map tab, remembering the last one when an editor (enemy) tab is active. */
export function chooseSessionActiveTab(
  tabs: ReadonlyArray<{ id: string }>,
  activeTabId: string | null | undefined,
  lastActiveMapTabId?: string | null
): string | null {
  if (activeTabId && tabs.some((tab) => tab.id === activeTabId)) return activeTabId;
  if (lastActiveMapTabId && tabs.some((tab) => tab.id === lastActiveMapTabId)) return lastActiveMapTabId;
  return tabs[0]?.id ?? null;
}

export function buildProjectSessionPayload(args: {
  tabs: readonly ProjectSessionTab[];
  projectPath: string | null | undefined;
  activeTabId: string | null | undefined;
  lastActiveMapTabId?: string | null;
}): ProjectSessionPayload | null {
  const mapTabs = filterSessionTabs(args.tabs, args.projectPath);
  if (mapTabs.length === 0) return null;
  return {
    tabs: mapTabs.map(({ id, name }) => ({ id, name })),
    activeTabId: chooseSessionActiveTab(mapTabs, args.activeTabId, args.lastActiveMapTabId),
  };
}

/** Remember the project for the next renderer reload (Ctrl+R) of this window. */
export function markProjectForReload(projectPath: string): void {
  try {
    window.sessionStorage.setItem(REOPEN_KEY, projectPath);
  } catch {
    // sessionStorage unavailable (privacy mode / non-browser environment)
  }
}

/** Read and clear the reload marker; returns the project to reopen, if any. */
export function takeProjectToReopen(): string | null {
  try {
    const projectPath = window.sessionStorage.getItem(REOPEN_KEY);
    if (projectPath) window.sessionStorage.removeItem(REOPEN_KEY);
    return projectPath || null;
  } catch {
    return null;
  }
}

/** Forget the reload marker, e.g. when the user quits to the welcome screen. */
export function clearProjectForReload(): void {
  try {
    window.sessionStorage.removeItem(REOPEN_KEY);
  } catch {
    // sessionStorage unavailable
  }
}

/**
 * Persist the open map tabs and the active map to `.flare-session.json` in the project,
 * and remember the project so a renderer reload can reopen it.
 */
export function useProjectSession(args: {
  projectPath: string | null | undefined;
  tabs: readonly ProjectSessionTab[];
  activeTabId: string | null | undefined;
}): void {
  const { projectPath, tabs, activeTabId } = args;
  const lastActiveMapTabId = useRef<string | null>(null);
  const lastWritten = useRef<{ projectPath: string; serialized: string } | null>(null);
  const mapTabs = useMemo(() => filterSessionTabs(tabs, projectPath), [tabs, projectPath]);
  const activeIsMapTab = Boolean(activeTabId && mapTabs.some((tab) => tab.id === activeTabId));

  useEffect(() => {
    if (activeIsMapTab && activeTabId) lastActiveMapTabId.current = activeTabId;
  }, [activeIsMapTab, activeTabId]);

  useEffect(() => {
    if (!projectPath) return;
    markProjectForReload(projectPath);
    const payload = buildProjectSessionPayload({
      tabs,
      projectPath,
      activeTabId,
      lastActiveMapTabId: lastActiveMapTabId.current,
    });
    if (!payload) return;
    const serialized = JSON.stringify(payload);
    if (lastWritten.current?.projectPath === projectPath && lastWritten.current.serialized === serialized) return;
    lastWritten.current = { projectPath, serialized };
    try {
      void window.electronAPI?.writeSession?.(projectPath, payload);
    } catch (error) {
      console.warn('Failed to save project session:', error);
    }
  }, [projectPath, tabs, activeTabId, activeIsMapTab]);
}
