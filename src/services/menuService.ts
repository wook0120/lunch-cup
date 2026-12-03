import { collection, doc, getDocs, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { MenuItem } from '../types';
import { INITIAL_MENUS } from '../data/menus';

const COLLECTION_NAME = 'menus';

export const getMenusFromFirestore = async (): Promise<MenuItem[]> => {
  try {
    const snapshot = await getDocs(collection(db, COLLECTION_NAME));
    if (snapshot.empty) {
      // Initialize with default menus if empty
      await initializeMenus(INITIAL_MENUS);
      return INITIAL_MENUS;
    }
    const initialMap = new Map(INITIAL_MENUS.map((m) => [m.id, m]));
    const docsToBackfill: MenuItem[] = [];
    const docsToDelete: string[] = [];

    const rawDocs = snapshot.docs.map((d) => d.data() as MenuItem);
    const hasCanonicalJecheol = rawDocs.some((d) => d.id === 'store-jecheol');

    const fetched: MenuItem[] = [];

    for (const data of rawDocs) {
      // If both 'store-jecheol' and a manually added duplicate of '제철식탁' exist, remove the duplicate
      const normalizedName = data.name.replace(/\s+/g, '');
      if (
        hasCanonicalJecheol &&
        data.id !== 'store-jecheol' &&
        normalizedName.includes('제철식탁')
      ) {
        docsToDelete.push(data.id);
        continue;
      }

      let updated = { ...data };
      let changed = false;

      // Match by ID or by store name prefix
      const matchedDefault =
        initialMap.get(data.id) ||
        INITIAL_MENUS.find(
          (im) =>
            data.name.trim() === im.name.trim() ||
            im.name.startsWith(data.name.trim() + ' ') ||
            im.name.startsWith(data.name.trim() + '-') ||
            (normalizedName.includes('제철식탁') && im.id === 'store-jecheol')
        );

      if (matchedDefault) {
        if (
          normalizedName === '제철식탁' ||
          !data.tagline?.trim() ||
          (matchedDefault.id === 'store-manchun' && data.category === 'chinese')
        ) {
          updated.name = matchedDefault.name;
          updated.category = matchedDefault.category;
          updated.tagline =
            matchedDefault.id === 'store-manchun' && data.category === 'chinese'
              ? matchedDefault.tagline
              : data.tagline?.trim() || matchedDefault.tagline;
          updated.location = data.location?.trim() || matchedDefault.location;
          updated.emoji =
            !data.emoji ||
            data.emoji === '🍽️' ||
            (matchedDefault.id === 'store-manchun' && data.category === 'chinese')
              ? matchedDefault.emoji
              : data.emoji;
          if (
            !data.image ||
            data.image.includes('photo-1555396273-367ea4eb4db5') ||
            (matchedDefault.id === 'store-manchun' && data.category === 'chinese')
          ) {
            updated.image = matchedDefault.image;
          }
          changed = true;
        }
      }

      // Force false/true for stores confirmed by user regarding Gwacheon Tori
      if (normalizedName.includes('동남집')) {
        if (updated.isGwacheonTori !== true) {
          updated.isGwacheonTori = true;
          changed = true;
        }
      } else if (normalizedName.includes('제철식탁') || normalizedName.includes('고불짬뽕')) {
        if (updated.isGwacheonTori !== false) {
          updated.isGwacheonTori = false;
          changed = true;
        }
      } else if (updated.isGwacheonTori === undefined) {
        updated.isGwacheonTori = matchedDefault?.isGwacheonTori ?? true;
        changed = true;
      }

      if (changed) {
        docsToBackfill.push(updated);
      }
      fetched.push(updated);
    }

    // Seed newly added default stores (store-frankburger, store-manchun, store-samgyetang, store-banposix) if not yet present in Firestore
    const newDefaultStores: Array<{ id: string; keyword: string; storageKey: string }> = [
      { id: 'store-frankburger', keyword: '프랭크버거', storageKey: 'seeded_store_frankburger' },
      { id: 'store-manchun', keyword: '만춘', storageKey: 'seeded_store_manchun' },
      { id: 'store-samgyetang', keyword: '정통삼계탕', storageKey: 'seeded_store_samgyetang' },
      { id: 'store-banposix', keyword: '반포식스', storageKey: 'seeded_store_banposix' },
      { id: 'store-megazone', keyword: '메가존', storageKey: 'seeded_store_megazone' },
      { id: 'store-soneuison', keyword: '손의손', storageKey: 'seeded_store_soneuison' },
    ];

    for (const storeSpec of newDefaultStores) {
      const exists = fetched.some(
        (m) => m.id === storeSpec.id || m.name.replace(/\s+/g, '').includes(storeSpec.keyword)
      );
      const defaultItem = initialMap.get(storeSpec.id);
      if (
        !exists &&
        defaultItem &&
        typeof window !== 'undefined' &&
        !window.localStorage.getItem(storeSpec.storageKey)
      ) {
        docsToBackfill.push(defaultItem);
        fetched.push(defaultItem);
        window.localStorage.setItem(storeSpec.storageKey, '1');
      }
    }

    if (docsToBackfill.length > 0 || docsToDelete.length > 0) {
      try {
        const batch = writeBatch(db);
        docsToBackfill.forEach((m) => {
          batch.set(doc(collection(db, COLLECTION_NAME), m.id), m);
        });
        docsToDelete.forEach((id) => {
          batch.delete(doc(collection(db, COLLECTION_NAME), id));
        });
        await batch.commit();
      } catch (e) {
        console.error("Error updating/deduplicating menus:", e);
      }
    }

    return fetched;
  } catch (error) {
    console.error("Error fetching menus from Firestore:", error);
    return INITIAL_MENUS; // Fallback
  }
};

export const initializeMenus = async (menus: MenuItem[]) => {
  const batch = writeBatch(db);
  menus.forEach(menu => {
    const docRef = doc(collection(db, COLLECTION_NAME), menu.id);
    batch.set(docRef, menu);
  });
  await batch.commit();
};

export const saveMenuToFirestore = async (menu: MenuItem) => {
  try {
    await setDoc(doc(db, COLLECTION_NAME, menu.id), menu);
  } catch (error) {
    console.error("Error saving menu:", error);
  }
};

export const deleteMenuFromFirestore = async (id: string) => {
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
  } catch (error) {
    console.error("Error deleting menu:", error);
  }
};
