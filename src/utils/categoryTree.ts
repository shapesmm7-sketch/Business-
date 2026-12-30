export interface HierarchicalCategoryNode {
  id: string;
  name: string;
  parentCategoryId?: string;
  color?: string;
  sortOrder?: number;
}

export interface FlattenedCategoryOption<T extends HierarchicalCategoryNode = HierarchicalCategoryNode> {
  category: T;
  depth: number;
  pathNames: string[];
  pathLabel: string;
  indentedLabel: string;
}

export function normalizeParentId(parentCategoryId?: string | null): string | undefined {
  const clean = typeof parentCategoryId === 'string' ? parentCategoryId.trim() : '';
  return clean ? clean : undefined;
}

export function getCategoryAncestorChain<T extends HierarchicalCategoryNode>(
  categoryId: string | undefined,
  categories: T[]
): T[] {
  if (!categoryId) return [];
  const byId = new Map<string, T>();
  for (const c of categories) {
    if (c && c.id) byId.set(c.id, c);
  }
  const chain: T[] = [];
  const visited = new Set<string>();
  let currId: string | undefined = categoryId;
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const found = byId.get(currId);
    if (!found) break;
    chain.unshift(found);
    currId = normalizeParentId(found.parentCategoryId);
  }
  return chain;
}

export function getCategoryPathNames<T extends HierarchicalCategoryNode>(
  categoryId: string | undefined,
  categories: T[]
): string[] {
  return getCategoryAncestorChain(categoryId, categories).map((c) => c.name.trim()).filter(Boolean);
}

export function getCategoryPathLabel<T extends HierarchicalCategoryNode>(
  categoryId: string | undefined,
  categories: T[],
  separator = ' › '
): string {
  return getCategoryPathNames(categoryId, categories).join(separator);
}

export function getDescendantCategoryIds<T extends HierarchicalCategoryNode>(
  rootId: string,
  categories: T[]
): Set<string> {
  const ids = new Set<string>();
  if (!rootId) return ids;
  const childrenByParent = new Map<string, string[]>();
  for (const c of categories) {
    if (!c?.id) continue;
    const pid = normalizeParentId(c.parentCategoryId);
    if (!pid) continue;
    const arr = childrenByParent.get(pid) || [];
    arr.push(c.id);
    childrenByParent.set(pid, arr);
  }
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (ids.has(id)) continue;
    ids.add(id);
    const kids = childrenByParent.get(id);
    if (kids) {
      for (const k of kids) {
        if (!ids.has(k)) stack.push(k);
      }
    }
  }
  return ids;
}

export function getChildCategories<T extends HierarchicalCategoryNode>(
  parentId: string | undefined,
  categories: T[]
): T[] {
  const validIds = new Set(categories.map((c) => c?.id).filter(Boolean));
  const targetParent = normalizeParentId(parentId);
  return categories.filter((c) => {
    if (!c?.id) return false;
    const p = normalizeParentId(c.parentCategoryId);
    if (!targetParent) {
      // Root level: no parent or orphaned parent reference
      return !p || !validIds.has(p);
    }
    return p === targetParent;
  });
}

export function flattenCategoriesIndented<T extends HierarchicalCategoryNode>(
  categories: T[],
  excludeSubtreeOfId?: string
): FlattenedCategoryOption<T>[] {
  const excluded = excludeSubtreeOfId ? getDescendantCategoryIds(excludeSubtreeOfId, categories) : new Set<string>();
  const validIds = new Set(categories.filter((c) => c?.id && !excluded.has(c.id)).map((c) => c.id));
  const byParent = new Map<string, T[]>();

  for (const c of categories) {
    if (!c?.id || excluded.has(c.id)) continue;
    const rawParent = normalizeParentId(c.parentCategoryId);
    const key = rawParent && validIds.has(rawParent) ? rawParent : '__root__';
    const arr = byParent.get(key) || [];
    arr.push(c);
    byParent.set(key, arr);
  }

  for (const arr of byParent.values()) {
    arr.sort((a, b) => {
      const sa = typeof a.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const sb = typeof b.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name);
    });
  }

  const out: FlattenedCategoryOption<T>[] = [];
  const visited = new Set<string>();

  const walk = (parentKey: string, depth: number, trail: string[]) => {
    const kids = byParent.get(parentKey) || [];
    for (const c of kids) {
      if (visited.has(c.id)) continue;
      visited.add(c.id);
      const nextTrail = [...trail, c.name.trim()];
      const prefix = depth === 0 ? '' : `${'\u00A0\u00A0\u00A0'.repeat(depth)}↳ `;
      out.push({
        category: c,
        depth,
        pathNames: nextTrail,
        pathLabel: nextTrail.join(' › '),
        indentedLabel: `${prefix}${c.name}`,
      });
      walk(c.id, depth + 1, nextTrail);
    }
  };

  walk('__root__', 0, []);
  return out;
}

export interface CategoryDrilldownRow<T extends HierarchicalCategoryNode = HierarchicalCategoryNode> {
  depth: number;
  parent: T | null;
  categories: T[];
  selectedIdInRow: string | null;
}

export function buildCategoryDrilldownRows<T extends HierarchicalCategoryNode>(
  selectedId: string,
  categories: T[]
): CategoryDrilldownRow<T>[] {
  const roots = getChildCategories(undefined, categories);
  if (roots.length === 0) return [];

  if (!selectedId || selectedId === 'all') {
    return [{ depth: 0, parent: null, categories: roots, selectedIdInRow: null }];
  }

  const chain = getCategoryAncestorChain(selectedId, categories);
  if (chain.length === 0) {
    return [{ depth: 0, parent: null, categories: roots, selectedIdInRow: null }];
  }

  const rows: CategoryDrilldownRow<T>[] = [];
  rows.push({
    depth: 0,
    parent: null,
    categories: roots,
    selectedIdInRow: chain[0]?.id || null,
  });

  for (let i = 0; i < chain.length; i++) {
    const parentCat = chain[i];
    const kids = getChildCategories(parentCat.id, categories);
    if (kids.length > 0) {
      rows.push({
        depth: i + 1,
        parent: parentCat,
        categories: kids,
        selectedIdInRow: chain[i + 1]?.id || null,
      });
    }
  }

  return rows;
}

export interface PathTreeNode {
  name: string;
  path: string[];
  key: string;
  itemCount: number;
  totalQty: number;
  children: Map<string, PathTreeNode>;
}

export function pathKey(segments: string[]): string {
  return segments.map((s) => s.trim().toLowerCase()).join('::>');
}

export function buildPathTreeFromItems(
  items: Array<{ categoryPath?: string[]; category?: string; categoryName?: string; quantity?: number }>
): { roots: PathTreeNode[]; byKey: Map<string, PathTreeNode> } {
  const rootMap = new Map<string, PathTreeNode>();
  const byKey = new Map<string, PathTreeNode>();

  for (const item of items) {
    let rawPath: string[] = [];
    if (Array.isArray(item.categoryPath) && item.categoryPath.length > 0) {
      rawPath = item.categoryPath.map((s) => String(s || '').trim()).filter(Boolean);
    } else {
      const label = String(item.category || item.categoryName || 'General').trim();
      if (label.includes(' › ')) {
        rawPath = label.split(' › ').map((s) => s.trim()).filter(Boolean);
      } else if (label) {
        rawPath = [label];
      }
    }
    if (rawPath.length === 0 || (rawPath.length === 1 && rawPath[0].toLowerCase() === 'all')) {
      continue;
    }

    const qty = Math.max(0, Number(item.quantity ?? 1) || 0);
    let currentMap = rootMap;
    const prefix: string[] = [];

    for (const seg of rawPath) {
      prefix.push(seg);
      const norm = seg.toLowerCase();
      const k = pathKey(prefix);
      let node = currentMap.get(norm);
      if (!node) {
        node = {
          name: seg,
          path: [...prefix],
          key: k,
          itemCount: 0,
          totalQty: 0,
          children: new Map(),
        };
        currentMap.set(norm, node);
        byKey.set(k, node);
      }
      node.itemCount += 1;
      node.totalQty += qty;
      currentMap = node.children;
    }
  }

  return { roots: Array.from(rootMap.values()), byKey };
}

export function itemMatchesCategoryPath(
  selectedPath: string[],
  item: { categoryPath?: string[]; category?: string; categoryName?: string }
): boolean {
  if (!selectedPath || selectedPath.length === 0) return true;
  let itemPath: string[] = [];
  if (Array.isArray(item.categoryPath) && item.categoryPath.length > 0) {
    itemPath = item.categoryPath.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean);
  } else {
    const label = String(item.category || item.categoryName || 'General').trim();
    if (label.includes(' › ')) {
      itemPath = label.split(' › ').map((s) => s.trim().toLowerCase()).filter(Boolean);
    } else if (label) {
      itemPath = [label.toLowerCase()];
    }
  }
  if (itemPath.length < selectedPath.length) return false;
  for (let i = 0; i < selectedPath.length; i++) {
    if (itemPath[i] !== selectedPath[i].trim().toLowerCase()) return false;
  }
  return true;
}

export function buildPathDrilldownRows(
  selectedPath: string[],
  tree: { roots: PathTreeNode[]; byKey: Map<string, PathTreeNode> }
): Array<{ depth: number; parentName: string | null; parentPath: string[]; nodes: PathTreeNode[]; activeKey: string | null }> {
  if (tree.roots.length === 0) return [];
  const rows: Array<{
    depth: number;
    parentName: string | null;
    parentPath: string[];
    nodes: PathTreeNode[];
    activeKey: string | null;
  }> = [];

  rows.push({
    depth: 0,
    parentName: null,
    parentPath: [],
    nodes: tree.roots,
    activeKey: selectedPath.length > 0 ? pathKey([selectedPath[0]]) : null,
  });

  for (let i = 0; i < selectedPath.length; i++) {
    const prefix = selectedPath.slice(0, i + 1);
    const node = tree.byKey.get(pathKey(prefix));
    if (!node || node.children.size === 0) break;
    rows.push({
      depth: i + 1,
      parentName: node.name,
      parentPath: prefix,
      nodes: Array.from(node.children.values()),
      activeKey: selectedPath.length > i + 1 ? pathKey(selectedPath.slice(0, i + 2)) : null,
    });
  }

  return rows;
}
