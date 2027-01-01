"use strict";

/**
 * Display-only Studio role inference for Flare items.
 *
 * Flare has no item "role" field: an item's real type comes from engine keys
 * such as item_type, book, quest_item or power, often supplied by an INCLUDE
 * chain. This helper reads those fields (without writing anything) so the
 * Items sidebar can group real project items when no explicit Studio
 * `# role=` comment exists.
 */
function createItemRoleInference({ fs, path, isAllowedReadPath }) {
  const isReadAllowed = (target) =>
    typeof isAllowedReadPath === "function" && Boolean(isAllowedReadPath(target));
  const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
  const EQUIPMENT_TYPES = new Set([
    "main", "off", "head", "chest", "hands", "legs", "feet", "artifact", "ring",
  ]);
  const CONSUMABLE_TYPES = new Set(["consumable", "potion", "scroll"]);
  const RESOURCE_TYPES = new Set(["crafting", "crafting_tool", "gem"]);
  const QUEST_TYPES = new Set(["key", "relic"]);
  const EQUIPMENT_FIELDS = [
    "dmg", "abs", "dmg_min", "dmg_max", "abs_min", "abs_max",
    "equip_flags", "requires_stat", "requires_class", "requires_level",
    "disable_slots", "bonus", "bonus_power_level",
  ];
  // Keys the engine appends to vectors, so repeated lines all apply.
  const REPEATABLE_ITEM_KEYS = new Set([
    "bonus", "requires_stat", "bonus_power_level", "loot_animation", "replace_power",
    "dmg", "dmg_min", "dmg_max", "abs", "abs_min", "abs_max", "crafting_items",
  ]);

  const lastValue = (value) => (Array.isArray(value) ? value[value.length - 1] : value);

  const textValue = (fields, key) => {
    const value = lastValue(fields[key]);
    if (value == null) return "";
    return String(value).trim().toLowerCase();
  };

  const hasMeaningfulValue = (fields, key) => {
    const value = textValue(fields, key);
    return value !== "" && value !== "0" && value !== "false" && value !== "none";
  };

  const isTrue = (fields, key) => {
    const value = textValue(fields, key);
    return value === "true" || value === "1" || value === "yes";
  };

  const isInside = (root, candidate) => {
    const relative = path.relative(root, candidate);
    return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
  };

  const modRootFor = (filePath) => {
    const cleanPath = String(filePath || "").split("#")[0];
    let dir = path.dirname(cleanPath);
    while (dir && path.dirname(dir) !== dir) {
      if (path.basename(dir) === "items") return path.dirname(dir);
      dir = path.dirname(dir);
    }
    return null;
  };

  const siblingModRoots = (modRoot) => {
    const roots = [];
    if (path.basename(path.dirname(modRoot)) !== "mods") return roots;
    const modsDir = path.dirname(modRoot);
    try {
      const entries = fs.readdirSync(modsDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const root = path.join(modsDir, entry.name);
        if (path.resolve(root) !== path.resolve(modRoot) && isReadAllowed(root)) roots.push(root);
      }
    } catch {
      // A project outside a mods/ folder simply has no sibling mods.
    }
    roots.sort((left, right) => left.localeCompare(right));
    return roots;
  };

  const resolveIncludePath = (includePath, context) => {
    const cleaned = String(includePath || "").trim().replace(/^["']|["']$/g, "");
    if (!cleaned || path.isAbsolute(cleaned)) return null;
    for (const root of [context.modRoot, ...context.siblingModRoots]) {
      const candidate = path.resolve(root, cleaned);
      if (!isInside(root, candidate)) continue;
      try {
        if (!fs.statSync(candidate).isFile()) continue;
        const realRoot = fs.realpathSync(root);
        const realCandidate = fs.realpathSync(candidate);
        if (!isInside(realRoot, realCandidate)) continue;
        if (isReadAllowed(realCandidate)) return realCandidate;
      } catch {
        // Keep looking in the next mod.
      }
    }
    return null;
  };

  const readIncludeFile = (filePath, context, visiting) => {
    if (context.cache.has(filePath)) return context.cache.get(filePath);
    if (visiting.has(filePath)) return {};
    visiting.add(filePath);

    let text = "";
    try {
      text = fs.readFileSync(filePath, "utf8");
    } catch {
      visiting.delete(filePath);
      return {};
    }

    const localFields = {};
    const includes = [];
    let hasItemSection = false;
    for (const line of text.replace(/\r/g, "").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      if (/^\[item\]$/i.test(trimmed)) {
        hasItemSection = true;
        continue;
      }
      if (/^INCLUDE\b/i.test(trimmed)) {
        const match = trimmed.match(/^INCLUDE\s+(.+)$/i);
        if (match) includes.push(match[1].trim());
        continue;
      }
      if (trimmed.startsWith("[")) continue;
      const eq = trimmed.indexOf("=");
      if (eq > 0) {
        const key = trimmed.slice(0, eq).trim();
        if (!UNSAFE_KEYS.has(key)) localFields[key] = trimmed.slice(eq + 1).trim();
      }
    }

    // An INCLUDEd category file contributes item blocks, not fields for the
    // current item. Do not let top-level category INCLUDEs leak into item data.
    if (hasItemSection) {
      visiting.delete(filePath);
      context.cache.set(filePath, {});
      return {};
    }

    const fields = {};
    for (const includePath of includes) {
      const resolved = resolveIncludePath(includePath, context);
      if (!resolved) continue;
      Object.assign(fields, readIncludeFile(resolved, context, visiting));
    }
    Object.assign(fields, localFields);

    visiting.delete(filePath);
    context.cache.set(filePath, fields);
    return fields;
  };

  const readFragmentEntries = (filePath, context, visiting) => {
    if (context.fragmentCache.has(filePath)) return context.fragmentCache.get(filePath);
    if (visiting.has(filePath)) return [];
    visiting.add(filePath);

    let text = "";
    try {
      text = fs.readFileSync(filePath, "utf8");
    } catch {
      visiting.delete(filePath);
      return [];
    }

    const lines = text.replace(/\r/g, "").split("\n");
    if (lines.some((line) => /^\s*\[item\]\s*$/i.test(line))) {
      visiting.delete(filePath);
      context.fragmentCache.set(filePath, []);
      return [];
    }

    const entries = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      if (/^INCLUDE\b/i.test(trimmed)) {
        const match = trimmed.match(/^INCLUDE\s+(.+)$/i);
        if (!match) continue;
        const resolved = resolveIncludePath(match[1].trim(), context);
        if (resolved) entries.push(...readFragmentEntries(resolved, context, visiting));
        continue;
      }
      if (trimmed.startsWith("[")) continue;
      const eq = trimmed.indexOf("=");
      if (eq > 0) {
        const key = trimmed.slice(0, eq).trim();
        if (!UNSAFE_KEYS.has(key)) entries.push({ key, value: trimmed.slice(eq + 1).trim() });
      }
    }

    visiting.delete(filePath);
    context.fragmentCache.set(filePath, entries);
    return entries;
  };

  const findItemEntries = (filePath, targetId, context, visiting) => {
    if (visiting.has(filePath)) return null;
    if (!fs.existsSync(filePath)) return null;
    visiting.add(filePath);

    let text = "";
    try {
      text = fs.readFileSync(filePath, "utf8");
    } catch {
      visiting.delete(filePath);
      return null;
    }

    const blocks = [];
    const topIncludes = [];
    let current = null;
    let inSection = false;
    for (const line of text.replace(/\r/g, "").split("\n")) {
      const trimmed = line.trim();
      if (/^\[.*\]$/.test(trimmed) && !trimmed.includes("=")) {
        const name = trimmed.slice(1, -1).trim().toLowerCase();
        current = name === "item"
          ? { section: true, entries: [], role: "", subtype: "" }
          : { section: false, entries: [], role: "", subtype: "" };
        if (current.section) blocks.push(current);
        inSection = true;
        continue;
      }
      if (!inSection) {
        if (/^INCLUDE\b/i.test(trimmed)) {
          const match = trimmed.match(/^INCLUDE\s+(.+)$/i);
          if (match) topIncludes.push(match[1].trim());
        }
        continue;
      }
      if (!current || !current.section) continue;
      if (!trimmed) continue;
      if (trimmed.startsWith("#")) {
        const roleMatch = trimmed.match(/^#\s*role\s*=\s*(.+)$/i);
        if (roleMatch) current.role = roleMatch[1].trim().toLowerCase();
        const resMatch = trimmed.match(/^#\s*resource_subtype\s*=\s*(.+)$/i);
        if (resMatch) current.subtype = resMatch[1].trim().toLowerCase();
        continue;
      }
      if (/^INCLUDE\b/i.test(trimmed)) {
        const match = trimmed.match(/^INCLUDE\s+(.+)$/i);
        if (match) current.entries.push({ include: match[1].trim() });
        continue;
      }
      const eq = trimmed.indexOf("=");
      if (eq > 0) {
        const key = trimmed.slice(0, eq).trim();
        if (!UNSAFE_KEYS.has(key)) current.entries.push({ key, value: trimmed.slice(eq + 1).trim() });
      }
    }

    const blockId = (block) => {
      let value = null;
      for (const entry of block.entries) {
        if (!entry.include && entry.key === "id") value = entry.value;
      }
      return value;
    };
    const targetBlock = targetId != null
      ? blocks.find((block) => parseInt(blockId(block), 10) === targetId)
      : blocks[0];

    if (targetBlock) {
      const ordered = [];
      for (const entry of targetBlock.entries) {
        if (entry.include) {
          const resolved = resolveIncludePath(entry.include, context);
          if (!resolved) continue;
          for (const included of readFragmentEntries(resolved, context, new Set(visiting))) {
            ordered.push({ ...included, inherited: true });
          }
        } else {
          ordered.push({ key: entry.key, value: entry.value, inherited: false });
        }
      }
      visiting.delete(filePath);
      return { role: targetBlock.role, subtype: targetBlock.subtype, ordered };
    }

    for (const includePath of topIncludes) {
      const resolved = resolveIncludePath(includePath, context);
      if (!resolved) continue;
      const found = findItemEntries(resolved, targetId, context, visiting);
      if (found) {
        visiting.delete(filePath);
        return found;
      }
    }

    visiting.delete(filePath);
    return null;
  };

  const readItemFields = (filePath, itemId) => {
    const cleanPath = String(filePath || "").split("#")[0];
    const modRoot = modRootFor(cleanPath);
    if (!modRoot) return { data: {}, local: {}, inherited: {} };

    const context = {
      modRoot,
      siblingModRoots: siblingModRoots(modRoot),
      cache: new Map(),
      fragmentCache: new Map(),
    };
    const parsedId = itemId != null ? parseInt(String(itemId), 10) : NaN;
    const found = findItemEntries(
      cleanPath,
      Number.isFinite(parsedId) ? parsedId : null,
      context,
      new Set(),
    );
    if (!found) return { data: {}, local: {}, inherited: {} };

    const fields = {};
    const local = {};
    const inherited = {};
    for (const entry of found.ordered) {
      if (UNSAFE_KEYS.has(entry.key)) continue;
      const target = entry.inherited ? inherited : local;
      if (!target[entry.key]) target[entry.key] = [];
      target[entry.key].push(entry.value);
      if (REPEATABLE_ITEM_KEYS.has(entry.key)) {
        if (!Array.isArray(fields[entry.key])) fields[entry.key] = [];
        fields[entry.key].push(entry.value);
      } else {
        fields[entry.key] = entry.value;
      }
    }

    if (found.role) fields._role = found.role;
    if (found.subtype) fields._resourceSubtype = found.subtype;
    if (fields.id != null) fields.id = parseInt(fields.id, 10) || 0;
    for (const key of ["level", "max_quantity", "loot_drops_max"]) {
      if (fields[key] != null) fields[key] = parseInt(fields[key], 10) || 1;
    }
    return { data: fields, local, inherited };
  };

  const inferFromFields = (fields) => {
    const itemType = textValue(fields, "item_type");
    const quality = textValue(fields, "quality");

    if (hasMeaningfulValue(fields, "book") || itemType === "book") return "book";
    if (isTrue(fields, "quest_item") || QUEST_TYPES.has(itemType)) return "quest";
    if (EQUIPMENT_TYPES.has(itemType) || EQUIPMENT_FIELDS.some((key) => hasMeaningfulValue(fields, key))) {
      return "equipment";
    }
    if (RESOURCE_TYPES.has(itemType)) return "resource";
    if (CONSUMABLE_TYPES.has(itemType)) return "consumable";
    if (hasMeaningfulValue(fields, "power") || hasMeaningfulValue(fields, "power_desc")) {
      return "consumable";
    }
    if (quality === "currency" || quality === "crafting") return "resource";
    return "unspecified";
  };

  const inferItemRole = (item, filePath, projectPath, cache = new Map()) => {
    const source = item || {};
    const explicit = typeof source._role === "string" ? source._role.trim().toLowerCase() : "";
    if (explicit) return explicit;

    const modRoot = modRootFor(filePath) || (projectPath ? path.resolve(projectPath) : null);
    if (!modRoot) return "unspecified";

    const context = {
      modRoot,
      siblingModRoots: siblingModRoots(modRoot),
      cache,
    };
    const fields = {};
    const includes = Array.isArray(source._includes) ? source._includes : [];
    for (const includePath of includes) {
      const resolved = resolveIncludePath(includePath, context);
      if (!resolved) continue;
      Object.assign(fields, readIncludeFile(resolved, context, new Set()));
    }
    for (const [key, value] of Object.entries(source)) {
      if (key.startsWith("_")) continue;
      fields[key] = value;
    }
    return inferFromFields(fields);
  };

  return { inferItemRole, readItemFields };
}

module.exports = { createItemRoleInference };
