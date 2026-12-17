import { collection, doc, getDocs, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { VisitRecord, MenuItem, VisitSource } from '../types';
import { getUserPreferences, saveUserPreferences } from './menuService';

const LEGACY_VISITS_COLLECTION = 'visits';
const GUEST_STORAGE_KEY = 'lunch-cup-visits-guest';

export const getTodayDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const sortVisits = (visits: VisitRecord[]): VisitRecord[] => {
  return [...visits].sort((a, b) => {
    if (a.visitDate !== b.visitDate) {
      return b.visitDate.localeCompare(a.visitDate);
    }
    return b.createdAt - a.createdAt;
  });
};

export const getVisitsFromFirestore = async (uid?: string): Promise<VisitRecord[]> => {
  if (!uid) {
    try {
      const cached = localStorage.getItem(GUEST_STORAGE_KEY);
      if (cached) {
        return sortVisits(JSON.parse(cached) as VisitRecord[]);
      }
    } catch {
      // ignore
    }
    return [];
  }

  try {
    const snapshot = await getDocs(collection(db, 'users', uid, 'visits'));
    const records = snapshot.docs.map((d) => d.data() as VisitRecord);
    const sorted = sortVisits(records);
    localStorage.setItem(`lunch-cup-visits-${uid}`, JSON.stringify(sorted));
    return sorted;
  } catch (error) {
    console.error('Error fetching user visits from Firestore:', error);
    const saved = localStorage.getItem(`lunch-cup-visits-${uid}`);
    if (saved) {
      try {
        return sortVisits(JSON.parse(saved));
      } catch {
        return [];
      }
    }
    return [];
  }
};

export const saveVisitToFirestore = async (visit: VisitRecord, uid?: string): Promise<void> => {
  // Remove undefined fields so Firestore setDoc does not complain
  const cleanRecord = Object.fromEntries(
    Object.entries(visit).filter(([, v]) => v !== undefined)
  ) as VisitRecord;

  if (!uid) return;

  try {
    await setDoc(doc(db, 'users', uid, 'visits', cleanRecord.id), cleanRecord);
  } catch (error) {
    console.error('Error saving visit to Firestore:', error);
  }
};

export const deleteVisitFromFirestore = async (id: string, uid?: string): Promise<void> => {
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'visits', id));
  } catch (error) {
    console.error('Error deleting visit from Firestore:', error);
  }
};

export const checkLegacyVisitsCount = async (uid: string): Promise<number> => {
  try {
    const prefs = await getUserPreferences(uid);
    if (prefs.migratedLegacyVisits) return 0;

    const legacySnap = await getDocs(collection(db, LEGACY_VISITS_COLLECTION));
    return legacySnap.size;
  } catch (error) {
    console.error('Error checking legacy visits:', error);
    return 0;
  }
};

export const migrateLegacyVisitsToUser = async (
  uid: string
): Promise<{ migratedCount: number; visits: VisitRecord[] }> => {
  const [legacySnap, existingSnap] = await Promise.all([
    getDocs(collection(db, LEGACY_VISITS_COLLECTION)),
    getDocs(collection(db, 'users', uid, 'visits')),
  ]);

  const existingIds = new Set(existingSnap.docs.map((d) => d.id));
  const toMigrate: VisitRecord[] = [];

  legacySnap.docs.forEach((d) => {
    const data = d.data() as Partial<VisitRecord>;
    const id = data.id || d.id;
    if (!existingIds.has(id)) {
      const normalized: VisitRecord = {
        ...data,
        id,
        visitDate: data.visitDate || getTodayDateString(),
        storeName: data.storeName || '기록된 식당',
        createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
        source: data.source || 'manual',
      };
      const cleanRecord = Object.fromEntries(
        Object.entries(normalized).filter(([, v]) => v !== undefined)
      ) as VisitRecord;
      toMigrate.push(cleanRecord);
    }
  });

  // Batch write in chunks of 400
  for (let i = 0; i < toMigrate.length; i += 400) {
    const chunk = toMigrate.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((rec) => {
      batch.set(doc(db, 'users', uid, 'visits', rec.id), rec);
    });
    await batch.commit();
  }

  await saveUserPreferences(uid, { migratedLegacyVisits: true });

  const updatedVisits = await getVisitsFromFirestore(uid);
  return { migratedCount: toMigrate.length, visits: updatedVisits };
};

export const createVisitRecordFromMenu = (
  menu: MenuItem,
  source: VisitSource,
  visitDate: string = getTodayDateString(),
  memo?: string
): VisitRecord => {
  return {
    id: `visit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    visitDate,
    createdAt: Date.now(),
    storeId: menu.id,
    storeName: menu.name,
    category: menu.category,
    emoji: menu.emoji || '🍽️',
    location: menu.location,
    isGwacheonTori: menu.isGwacheonTori,
    source,
    memo: memo?.trim() ? memo.trim() : undefined,
  };
};

export const normalizeStoreBaseName = (name: string): string => {
  const base = name.includes('-')
    ? name.split('-')[0]
    : name.includes('(')
    ? name.split('(')[0]
    : name;
  return base.replace(/\s+/g, '').toLowerCase();
};

export const isSameStore = (
  visit: VisitRecord,
  target: { storeId?: string; storeName: string }
): boolean => {
  if (visit.storeId && target.storeId && visit.storeId === target.storeId) {
    return true;
  }
  const vBase = normalizeStoreBaseName(visit.storeName);
  const tBase = normalizeStoreBaseName(target.storeName);
  if (!vBase || !tBase) return false;
  return vBase === tBase;
};

export interface DuplicateVisitCheckResult {
  sameDaySameStore: VisitRecord[];
  sameDayOtherStores: VisitRecord[];
  recentSameStore: VisitRecord[];
}

export const checkDuplicateVisit = (
  visits: VisitRecord[],
  target: { visitDate: string; storeId?: string; storeName: string },
  recentDays: number = 7
): DuplicateVisitCheckResult => {
  const sameDaySameStore: VisitRecord[] = [];
  const sameDayOtherStores: VisitRecord[] = [];
  const recentSameStore: VisitRecord[] = [];

  const [ty, tm, td] = target.visitDate.split('-').map(Number);
  const targetTime = ty && tm && td ? new Date(ty, tm - 1, td).getTime() : 0;
  const dayMs = 24 * 60 * 60 * 1000;

  for (const v of visits) {
    const sameStore = isSameStore(v, target);

    if (v.visitDate === target.visitDate) {
      if (sameStore) {
        sameDaySameStore.push(v);
      } else {
        sameDayOtherStores.push(v);
      }
      continue;
    }

    if (sameStore && targetTime > 0 && recentDays > 0) {
      const [vy, vm, vd] = v.visitDate.split('-').map(Number);
      if (vy && vm && vd) {
        const vTime = new Date(vy, vm - 1, vd).getTime();
        const diffDays = Math.abs(targetTime - vTime) / dayMs;
        if (diffDays <= recentDays) {
          recentSameStore.push(v);
        }
      }
    }
  }

  return { sameDaySameStore, sameDayOtherStores, recentSameStore };
};

export const confirmDuplicateBeforeSave = (
  visits: VisitRecord[],
  target: { visitDate: string; storeId?: string; storeName: string }
): boolean => {
  const { sameDaySameStore, sameDayOtherStores, recentSameStore } = checkDuplicateVisit(
    visits,
    target,
    7
  );

  if (sameDaySameStore.length > 0) {
    return window.confirm(
      `⚠️ [중복 방문 기록 경고]\n\n선택하신 날짜(${target.visitDate})에 이미 '${sameDaySameStore[0].storeName}' 방문 기록이 등록되어 있습니다!\n\n중복으로 한 번 더 저장하시겠습니까?`
    );
  }

  if (sameDayOtherStores.length > 0) {
    const existingNames = sameDayOtherStores.map((v) => `'${v.storeName}'`).join(', ');
    return window.confirm(
      `⚠️ [같은 날짜 중복 기록 경고]\n\n선택하신 날짜(${target.visitDate})에는 이미 ${existingNames} 방문 기록이 있습니다.\n\n같은 날에 '${target.storeName}' 기록을 추가로 저장하시겠습니까?`
    );
  }

  if (recentSameStore.length > 0) {
    return window.confirm(
      `⚠️ [최근 7일 내 재방문 알림]\n\n'${target.storeName}'은(는) 최근 [${recentSameStore[0].visitDate}]에 방문한 이력이 있습니다.\n\n그래도 [${target.visitDate}] 방문 기록으로 저장하시겠습니까?`
    );
  }

  return true;
};

export const isVisitedWithinDays = (
  menu: MenuItem,
  visits: VisitRecord[],
  days: number = 7
): boolean => {
  if (days <= 0) return false;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const cutoffTime = now.getTime() - days * 24 * 60 * 60 * 1000;

  return visits.some((v) => {
    const [y, m, d] = v.visitDate.split('-').map(Number);
    if (!y || !m || !d) return false;
    const visitTime = new Date(y, m - 1, d).getTime();
    if (visitTime < cutoffTime) return false;

    return isSameStore(v, { storeId: menu.id, storeName: menu.name });
  });
};
