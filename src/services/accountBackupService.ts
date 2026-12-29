import { collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { MenuItem, VisitRecord } from '../types';
import { getUserPreferences, type UserPreferences } from './menuService';
import { getTodayDateString } from './visitService';

export interface AccountBackupPayload {
  version: 1;
  exportedAt: string;
  sourceEmail: string | null;
  visits: VisitRecord[];
  menus: MenuItem[];
  preferences: UserPreferences;
}

const stripUndefined = <T extends object>(obj: T): T => {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined)
  ) as T;
};

export const exportUserAccountData = async (
  uid: string,
  email: string | null
): Promise<AccountBackupPayload> => {
  const [visitsSnap, menusSnap, preferences] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'visits')),
    getDocs(collection(db, 'users', uid, 'menus')),
    getUserPreferences(uid),
  ]);

  const visits = visitsSnap.docs.map((d) => {
    const data = d.data() as Partial<VisitRecord>;
    return {
      ...data,
      id: data.id || d.id,
      visitDate: data.visitDate || getTodayDateString(),
      storeName: data.storeName || '기록된 식당',
      createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
      source: data.source || 'manual',
    } as VisitRecord;
  });

  const menus = menusSnap.docs.map((d) => {
    const data = d.data() as Partial<MenuItem>;
    return {
      ...data,
      id: data.id || d.id,
    } as MenuItem;
  });

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceEmail: email,
    visits,
    menus,
    preferences,
  };
};

export const parseAccountBackupJson = (rawText: string): AccountBackupPayload => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('올바른 JSON 파일이 아닙니다.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('백업 파일 형식이 올바르지 않습니다.');
  }

  const candidate = parsed as Partial<AccountBackupPayload>;
  if (candidate.version !== 1 || !Array.isArray(candidate.visits) || !Array.isArray(candidate.menus)) {
    throw new Error('Lunch Cup 계정 백업 파일(version 1) 형식이 아닙니다.');
  }

  return {
    version: 1,
    exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : new Date().toISOString(),
    sourceEmail: typeof candidate.sourceEmail === 'string' ? candidate.sourceEmail : null,
    visits: candidate.visits,
    menus: candidate.menus,
    preferences: {
      excludedMasterIds: Array.isArray(candidate.preferences?.excludedMasterIds)
        ? candidate.preferences.excludedMasterIds.filter((id): id is string => typeof id === 'string')
        : [],
      includedCatalogIds: Array.isArray(candidate.preferences?.includedCatalogIds)
        ? candidate.preferences.includedCatalogIds.filter((id): id is string => typeof id === 'string')
        : [],
      migratedLegacyVisits: Boolean(candidate.preferences?.migratedLegacyVisits),
    },
  };
};

export const importUserAccountData = async (
  uid: string,
  payload: AccountBackupPayload
): Promise<{ visitsImported: number; menusImported: number }> => {
  const normalizedVisits: VisitRecord[] = payload.visits
    .filter((v) => v && typeof v.storeName === 'string' && v.storeName.trim().length > 0)
    .map((v, idx) =>
      stripUndefined({
        ...v,
        id: typeof v.id === 'string' && v.id.trim() ? v.id.trim() : `visit-import-${Date.now()}-${idx}`,
        visitDate: typeof v.visitDate === 'string' && v.visitDate.trim() ? v.visitDate.trim() : getTodayDateString(),
        storeName: v.storeName.trim().slice(0, 200),
        createdAt: typeof v.createdAt === 'number' ? v.createdAt : Date.now(),
        source: v.source || 'manual',
      })
    );

  const normalizedMenus: MenuItem[] = payload.menus
    .filter(
      (m) =>
        m &&
        typeof m.id === 'string' &&
        m.id.trim().length > 0 &&
        typeof m.name === 'string' &&
        m.name.trim().length > 0 &&
        typeof m.category === 'string'
    )
    .map((m) =>
      stripUndefined({
        ...m,
        id: m.id.trim(),
        name: m.name.trim().slice(0, 200),
      })
    );

  const operations: Array<{ path: ['visits' | 'menus', string]; data: VisitRecord | MenuItem }> = [
    ...normalizedVisits.map((visit) => ({ path: ['visits', visit.id] as ['visits', string], data: visit })),
    ...normalizedMenus.map((menu) => ({ path: ['menus', menu.id] as ['menus', string], data: menu })),
  ];

  // Commit in batches of 400 to stay safely under Firestore's 500-write batch limit
  for (let i = 0; i < operations.length; i += 400) {
    const chunk = operations.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      batch.set(doc(db, 'users', uid, op.path[0], op.path[1]), op.data, { merge: true });
    });
    await batch.commit();
  }

  const currentPrefs = await getUserPreferences(uid);
  const mergedPrefs: UserPreferences = {
    excludedMasterIds: Array.from(
      new Set([...currentPrefs.excludedMasterIds, ...payload.preferences.excludedMasterIds])
    ),
    includedCatalogIds: Array.from(
      new Set([...currentPrefs.includedCatalogIds, ...payload.preferences.includedCatalogIds])
    ),
    migratedLegacyVisits: Boolean(
      currentPrefs.migratedLegacyVisits || payload.preferences.migratedLegacyVisits
    ),
  };

  await setDoc(doc(db, 'users', uid, 'settings', 'preferences'), mergedPrefs, { merge: true });

  return {
    visitsImported: normalizedVisits.length,
    menusImported: normalizedMenus.length,
  };
};
