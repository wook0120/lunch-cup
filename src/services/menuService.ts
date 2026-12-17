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
import { INITIAL_MENUS } from '../data/menus';

export interface UserPreferences {
  excludedMasterIds: string[];
  migratedLegacyVisits?: boolean;
}

const masterIdsSet = new Set(INITIAL_MENUS.map((m) => m.id));

export const getUserPreferences = async (uid: string): Promise<UserPreferences> => {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'preferences'));
    if (snap.exists()) {
      const data = snap.data() as Partial<UserPreferences>;
      return {
        excludedMasterIds: Array.isArray(data.excludedMasterIds) ? data.excludedMasterIds : [],
        migratedLegacyVisits: Boolean(data.migratedLegacyVisits),
      };
    }
  } catch (error) {
    console.error('Error fetching user preferences:', error);
  }
  return { excludedMasterIds: [], migratedLegacyVisits: false };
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
): Promise<{ menus: MenuItem[]; excludedMasterIds: string[] }> => {
  if (!uid) {
    return { menus: INITIAL_MENUS, excludedMasterIds: [] };
  }

  try {
    const [prefs, userMenusSnap] = await Promise.all([
      getUserPreferences(uid),
      getDocs(collection(db, 'users', uid, 'menus')),
    ]);

    const excludedSet = new Set(prefs.excludedMasterIds);
    const userOverrideMap = new Map<string, MenuItem>();
    const customMenus: MenuItem[] = [];

    userMenusSnap.docs.forEach((d) => {
      const item = d.data() as MenuItem;
      if (masterIdsSet.has(item.id)) {
        userOverrideMap.set(item.id, item);
      } else {
        customMenus.push(item);
      }
    });

    const activeMasterMenus = INITIAL_MENUS.filter((m) => !excludedSet.has(m.id)).map(
      (m) => userOverrideMap.get(m.id) || m
    );

    return {
      menus: [...activeMasterMenus, ...customMenus],
      excludedMasterIds: prefs.excludedMasterIds,
    };
  } catch (error) {
    console.error('Error fetching user menus:', error);
    return { menus: INITIAL_MENUS, excludedMasterIds: [] };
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
  currentExcluded: string[] = []
): Promise<string[]> => {
  if (!uid) return currentExcluded;

  if (masterIdsSet.has(id)) {
    const nextExcluded = Array.from(new Set([...currentExcluded, id]));
    await saveUserPreferences(uid, { excludedMasterIds: nextExcluded });
    return nextExcluded;
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'menus', id));
  } catch (error) {
    console.error('Error deleting user custom menu:', error);
  }
  return currentExcluded;
};

export const toggleMasterMenuForUser = async (
  uid: string,
  masterId: string,
  include: boolean,
  currentExcluded: string[]
): Promise<string[]> => {
  const nextExcluded = include
    ? currentExcluded.filter((id) => id !== masterId)
    : Array.from(new Set([...currentExcluded, masterId]));
  await saveUserPreferences(uid, { excludedMasterIds: nextExcluded });
  return nextExcluded;
};

export const setAllMasterMenusForUser = async (
  uid: string,
  includeAll: boolean
): Promise<string[]> => {
  const nextExcluded = includeAll ? [] : INITIAL_MENUS.map((m) => m.id);
  await saveUserPreferences(uid, { excludedMasterIds: nextExcluded });
  return nextExcluded;
};
