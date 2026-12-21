import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { MenuItem } from '../types';
import { INITIAL_MENUS, EXTRA_CATALOG_MENUS } from '../data/menus';

export interface UserPreferences {
  excludedMasterIds: string[];
  includedCatalogIds: string[];
  migratedLegacyVisits?: boolean;
}

const initialIdsSet = new Set(INITIAL_MENUS.map((m) => m.id));
const extraCatalogIdsSet = new Set(EXTRA_CATALOG_MENUS.map((m) => m.id));

export const getUserPreferences = async (uid: string): Promise<UserPreferences> => {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'preferences'));
    if (snap.exists()) {
      const data = snap.data() as Partial<UserPreferences>;
      return {
        excludedMasterIds: Array.isArray(data.excludedMasterIds) ? data.excludedMasterIds : [],
        includedCatalogIds: Array.isArray(data.includedCatalogIds) ? data.includedCatalogIds : [],
        migratedLegacyVisits: Boolean(data.migratedLegacyVisits),
      };
    }
  } catch (error) {
    console.error('Error fetching user preferences:', error);
  }
  return { excludedMasterIds: [], includedCatalogIds: [], migratedLegacyVisits: false };
};

export const saveUserPreferences = async (
  uid: string,
  prefs: Partial<UserPreferences>
): Promise<void> => {
  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'preferences'), prefs, { merge: true });
  } catch (error) {
    console.error('Error saving user preferences:', error);
  }
};

export const getUserMenus = async (
  uid?: string
): Promise<{
  menus: MenuItem[];
  excludedMasterIds: string[];
  includedCatalogIds: string[];
}> => {
  if (!uid) {
    return { menus: INITIAL_MENUS, excludedMasterIds: [], includedCatalogIds: [] };
  }

  try {
    const [prefs, userMenusSnap] = await Promise.all([
      getUserPreferences(uid),
      getDocs(collection(db, 'users', uid, 'menus')),
    ]);

    const excludedSet = new Set(prefs.excludedMasterIds);
    const includedCatalogSet = new Set(prefs.includedCatalogIds);
    const userOverrideMap = new Map<string, MenuItem>();
    const customMenus: MenuItem[] = [];

    userMenusSnap.docs.forEach((d) => {
      const item = d.data() as MenuItem;
      if (initialIdsSet.has(item.id) || extraCatalogIdsSet.has(item.id)) {
        userOverrideMap.set(item.id, item);
      } else {
        customMenus.push(item);
      }
    });

    const activeInitialMenus = INITIAL_MENUS.filter((m) => !excludedSet.has(m.id)).map(
      (m) => userOverrideMap.get(m.id) || m
    );

    const activeCatalogMenus = EXTRA_CATALOG_MENUS.filter((m) =>
      includedCatalogSet.has(m.id)
    ).map((m) => userOverrideMap.get(m.id) || m);

    return {
      menus: [...activeInitialMenus, ...activeCatalogMenus, ...customMenus],
      excludedMasterIds: prefs.excludedMasterIds,
      includedCatalogIds: prefs.includedCatalogIds,
    };
  } catch (error) {
    console.error('Error fetching user menus:', error);
    return { menus: INITIAL_MENUS, excludedMasterIds: [], includedCatalogIds: [] };
  }
};

export const saveMenuToFirestore = async (menu: MenuItem, uid?: string): Promise<void> => {
  if (!uid) return;
  try {
    const cleanMenu = Object.fromEntries(
      Object.entries(menu).filter(([, v]) => v !== undefined)
    ) as MenuItem;
    await setDoc(doc(db, 'users', uid, 'menus', cleanMenu.id), cleanMenu);
  } catch (error) {
    console.error('Error saving user menu:', error);
  }
};

export const deleteMenuFromFirestore = async (
  id: string,
  uid?: string,
  currentExcluded: string[] = [],
  currentIncludedCatalog: string[] = []
): Promise<{ excludedMasterIds: string[]; includedCatalogIds: string[] }> => {
  if (!uid) {
    return { excludedMasterIds: currentExcluded, includedCatalogIds: currentIncludedCatalog };
  }

  if (extraCatalogIdsSet.has(id)) {
    const nextIncluded = currentIncludedCatalog.filter((cid) => cid !== id);
    await saveUserPreferences(uid, { includedCatalogIds: nextIncluded });
    return { excludedMasterIds: currentExcluded, includedCatalogIds: nextIncluded };
  }

  if (initialIdsSet.has(id)) {
    const nextExcluded = Array.from(new Set([...currentExcluded, id]));
    await saveUserPreferences(uid, { excludedMasterIds: nextExcluded });
    return { excludedMasterIds: nextExcluded, includedCatalogIds: currentIncludedCatalog };
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'menus', id));
  } catch (error) {
    console.error('Error deleting user custom menu:', error);
  }
  return { excludedMasterIds: currentExcluded, includedCatalogIds: currentIncludedCatalog };
};

export const toggleMasterMenuForUser = async (
  uid: string,
  masterId: string,
  include: boolean,
  currentExcluded: string[],
  currentIncludedCatalog: string[]
): Promise<{ excludedMasterIds: string[]; includedCatalogIds: string[] }> => {
  if (extraCatalogIdsSet.has(masterId)) {
    const nextIncluded = include
      ? Array.from(new Set([...currentIncludedCatalog, masterId]))
      : currentIncludedCatalog.filter((id) => id !== masterId);
    await saveUserPreferences(uid, { includedCatalogIds: nextIncluded });
    return { excludedMasterIds: currentExcluded, includedCatalogIds: nextIncluded };
  }

  const nextExcluded = include
    ? currentExcluded.filter((id) => id !== masterId)
    : Array.from(new Set([...currentExcluded, masterId]));
  await saveUserPreferences(uid, { excludedMasterIds: nextExcluded });
  return { excludedMasterIds: nextExcluded, includedCatalogIds: currentIncludedCatalog };
};

export const setAllMasterMenusForUser = async (
  uid: string,
  includeAll: boolean
): Promise<{ excludedMasterIds: string[]; includedCatalogIds: string[] }> => {
  const nextExcluded = includeAll ? [] : INITIAL_MENUS.map((m) => m.id);
  const nextIncluded = includeAll ? EXTRA_CATALOG_MENUS.map((m) => m.id) : [];
  await saveUserPreferences(uid, {
    excludedMasterIds: nextExcluded,
    includedCatalogIds: nextIncluded,
  });
  return { excludedMasterIds: nextExcluded, includedCatalogIds: nextIncluded };
};
