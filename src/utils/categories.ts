import type { CategoryFamilyId, CategoryFilter, VocabEntry } from '../types';
import { isKanaOrKanjiWord } from './japanese';

export interface CategoryFamilyMeta {
  id: CategoryFamilyId;
  label: string;
  allLabel: string;
  order: number;
}

const FAMILY_META: Record<CategoryFamilyId, CategoryFamilyMeta> = {
  nom: { id: 'nom', label: 'Noms', allLabel: 'Tous les noms', order: 1 },
  verbe: { id: 'verbe', label: 'Verbes', allLabel: 'Tous les verbes', order: 2 },
  adjectif: { id: 'adjectif', label: 'Adjectifs', allLabel: 'Tous les adjectifs', order: 3 },
  adverbe: { id: 'adverbe', label: 'Adverbes', allLabel: 'Tous les adverbes', order: 4 },
  pronom: { id: 'pronom', label: 'Pronoms', allLabel: 'Tous les pronoms', order: 5 },
  particule: { id: 'particule', label: 'Particules & conjonctions', allLabel: 'Toutes les particules', order: 6 },
  expression: { id: 'expression', label: 'Expressions', allLabel: 'Toutes les expressions', order: 7 },
  numeral: { id: 'numeral', label: 'Nombres', allLabel: 'Tous les nombres', order: 8 },
  affixe: { id: 'affixe', label: 'Préfixes / Suffixes / Compteurs', allLabel: 'Tous les affixes / compteurs', order: 9 },
  interjection: { id: 'interjection', label: 'Interjections', allLabel: 'Toutes les interjections', order: 10 },
  autre: { id: 'autre', label: 'Autres', allLabel: 'Toutes (autres)', order: 11 },
  uncategorized: { id: 'uncategorized', label: 'Sans catégorie', allLabel: 'Sans catégorie', order: 12 },
};

function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function classifyCategoryFamily(rawCategory: string): CategoryFamilyId {
  const norm = normalizeForMatch(rawCategory);
  if (!norm) return 'uncategorized';

  // Order matters: check more specific terms before substrings (e.g. adverbe before verbe, pronom before nom)
  if (norm.startsWith('adverbe') || /\badv\b/.test(norm)) return 'adverbe';
  if (norm.startsWith('adjectif') || /\badj\b/.test(norm) || norm.includes('adjectif')) return 'adjectif';
  if (norm.startsWith('verbe') || /\bverb(e)?\b/.test(norm) || norm.includes('verbe')) return 'verbe';
  if (norm.startsWith('pronom') || norm.includes('pronom')) return 'pronom';
  if (norm.startsWith('expression') || norm.includes('expression') || norm.includes('locution') || norm.includes('idiome')) {
    return 'expression';
  }
  if (
    norm.startsWith('particule') ||
    norm.includes('particule') ||
    norm.startsWith('conjonction') ||
    norm.includes('conjonction') ||
    norm.includes('preposition') ||
    norm.includes('postposition')
  ) {
    return 'particule';
  }
  if (
    norm.startsWith('prefixe') ||
    norm.startsWith('suffixe') ||
    norm.startsWith('compteur') ||
    norm.includes('classificateur')
  ) {
    return 'affixe';
  }
  if (norm.startsWith('interjection') || norm.includes('exclamation') || norm.includes('salutation')) {
    return 'interjection';
  }
  if (norm.startsWith('numeral') || norm.startsWith('nombre') || norm.startsWith('chiffre')) {
    return 'numeral';
  }
  if (norm.startsWith('nom') || norm.includes('substantif') || norm === 'noun') {
    return 'nom';
  }
  return 'autre';
}

export function getCategoryFamilyMeta(familyId: CategoryFamilyId): CategoryFamilyMeta {
  return FAMILY_META[familyId];
}

export interface CategorySubOption {
  value: CategoryFilter; // 'sub:<rawCategory>'
  label: string;
  count: number;
}

export interface CategoryFamilyGroup {
  id: CategoryFamilyId;
  label: string;
  allValue: CategoryFilter; // 'family:<id>'
  allLabel: string;
  count: number; // Count of unique countable entries belonging to this family
  subcategories: CategorySubOption[];
}

export function buildCategoryFamilyGroups(
  words: string[],
  metaByWord: Record<string, VocabEntry>,
): CategoryFamilyGroup[] {
  const familyWordSets = new Map<CategoryFamilyId, Set<number>>();
  const subCounts = new Map<CategoryFamilyId, Map<string, number>>();

  const addFamilyHit = (familyId: CategoryFamilyId, idx: number) => {
    let set = familyWordSets.get(familyId);
    if (!set) {
      set = new Set();
      familyWordSets.set(familyId, set);
    }
    set.add(idx);
  };

  for (let i = 0; i < words.length; i++) {
    const raw = words[i];
    if (raw === undefined) continue;
    const base = raw.replace(/\*+$/, '');
    const meta = metaByWord[base];
    const countable = meta ? meta.isCountable : isKanaOrKanjiWord(base);
    if (!countable) continue;

    const cats = meta?.categories ?? [];
    if (cats.length === 0) {
      addFamilyHit('uncategorized', i);
      continue;
    }

    for (const cat of cats) {
      const familyId = classifyCategoryFamily(cat);
      addFamilyHit(familyId, i);
      let map = subCounts.get(familyId);
      if (!map) {
        map = new Map();
        subCounts.set(familyId, map);
      }
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
  }

  const groups: CategoryFamilyGroup[] = [];
  for (const [familyId, wordSet] of familyWordSets.entries()) {
    const meta = FAMILY_META[familyId];
    const subsMap = subCounts.get(familyId);
    const subcategories: CategorySubOption[] = [];
    if (subsMap) {
      for (const [rawCat, count] of subsMap.entries()) {
        subcategories.push({
          value: `sub:${rawCat}`,
          label: rawCat,
          count,
        });
      }
      subcategories.sort((a, b) => a.label.localeCompare(b.label, 'fr'));
    }

    groups.push({
      id: familyId,
      label: meta.label,
      allValue: `family:${familyId}`,
      allLabel: meta.allLabel,
      count: wordSet.size,
      subcategories,
    });
  }

  groups.sort((a, b) => FAMILY_META[a.id].order - FAMILY_META[b.id].order);
  return groups;
}

export function matchesCategoryFilter(
  categories: string[],
  filter: CategoryFilter,
): boolean {
  if (!filter || filter === 'all') return true;

  if (filter.startsWith('family:')) {
    const targetFamily = filter.slice('family:'.length) as CategoryFamilyId;
    if (targetFamily === 'uncategorized') {
      return categories.length === 0;
    }
    return categories.some((cat) => classifyCategoryFamily(cat) === targetFamily);
  }

  if (filter.startsWith('sub:')) {
    const targetSub = filter.slice('sub:'.length);
    return categories.includes(targetSub);
  }

  // Direct category name fallback if ever passed raw
  return categories.includes(filter);
}

export function matchesCategorySelection(
  categories: string[],
  selectedFilters: CategoryFilter[],
): boolean {
  if (!selectedFilters || selectedFilters.length === 0) return true;
  if (selectedFilters.includes('all')) return true;
  return selectedFilters.some((token) => matchesCategoryFilter(categories, token));
}

export function isSingleLeafFamily(group: CategoryFamilyGroup): boolean {
  if (group.id === 'uncategorized') return true;
  if (group.subcategories.length === 0) return true;
  return (
    group.subcategories.length === 1 &&
    group.subcategories[0]?.label.toLowerCase() ===
      group.label.toLowerCase().replace(/s$/, '')
  );
}

export function getFamilySelectionTokens(group: CategoryFamilyGroup): string[] {
  if (isSingleLeafFamily(group)) {
    return [group.allValue];
  }
  return group.subcategories.map((sub) => sub.value);
}

export function getFamilyCheckState(
  group: CategoryFamilyGroup,
  selected: string[],
): 'none' | 'some' | 'all' {
  const tokens = getFamilySelectionTokens(group);
  if (tokens.length === 0) return 'none';
  const selectedSet = new Set(selected);
  if (selectedSet.has(group.allValue)) return 'all';
  let matchCount = 0;
  for (const token of tokens) {
    if (selectedSet.has(token)) matchCount++;
  }
  if (matchCount === 0) return 'none';
  return matchCount === tokens.length ? 'all' : 'some';
}

export function toggleFamilySelection(
  group: CategoryFamilyGroup,
  selected: string[],
): string[] {
  const tokens = getFamilySelectionTokens(group);
  const state = getFamilyCheckState(group, selected);
  const tokenSet = new Set([group.allValue, ...tokens]);
  const withoutFamily = selected.filter((t) => !tokenSet.has(t));
  if (state === 'all') {
    return withoutFamily;
  }
  return [...withoutFamily, ...tokens];
}

export function toggleSubcategorySelection(
  group: CategoryFamilyGroup,
  subValue: string,
  selected: string[],
): string[] {
  const selectedSet = new Set(selected);
  if (selectedSet.has(group.allValue)) {
    // Expand whole family into subcategories, then uncheck the clicked one
    const expanded = getFamilySelectionTokens(group).filter((t) => t !== subValue);
    return [
      ...selected.filter((t) => t !== group.allValue),
      ...expanded,
    ];
  }
  if (selectedSet.has(subValue)) {
    return selected.filter((t) => t !== subValue);
  }
  return [...selected, subValue];
}
