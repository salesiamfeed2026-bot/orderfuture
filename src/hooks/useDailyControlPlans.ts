import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAppStore } from '../store/useAppStore';
import type { DailyControlPlan } from '../types';
import {
  createEmptyDailyControlPlan,
  DEFAULT_YIELD_CONFIG,
  getPreviousIsoDate,
} from '../utils/dailyControlEngine';

const LOCAL_STORAGE_KEY = 'siam_poultry_daily_control_plans_v1';

function readLocalPlans(): Record<string, DailyControlPlan> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DailyControlPlan>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalPlans(plans: Record<string, DailyControlPlan>): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(plans));
  } catch {
    // Ignore storage quota issues
  }
}

function sanitizePlan(raw: Partial<DailyControlPlan>, dayKey: string): DailyControlPlan {
  const base = createEmptyDailyControlPlan(dayKey);
  return {
    dayKey,
    shiftBDate:
      typeof raw.shiftBDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.shiftBDate)
        ? raw.shiftBDate
        : getPreviousIsoDate(dayKey),
    shiftADate:
      typeof raw.shiftADate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.shiftADate)
        ? raw.shiftADate
        : dayKey,
    supplyMode: raw.supplyMode === 'actual' ? 'actual' : 'plan',
    planning: {
      B: { ...base.planning.B, ...(raw.planning?.B || {}) },
      A: { ...base.planning.A, ...(raw.planning?.A || {}) },
    },
    usageMeat: {
      B: { ...base.usageMeat.B, ...(raw.usageMeat?.B || {}) },
      A: { ...base.usageMeat.A, ...(raw.usageMeat?.A || {}) },
    },
    plannedTrucks: Array.isArray(raw.plannedTrucks) ? raw.plannedTrucks.slice(0, 80) : [],
    actualTrucks: Array.isArray(raw.actualTrucks) ? raw.actualTrucks.slice(0, 80) : [],
    liveCatch: Array.isArray(raw.liveCatch) ? raw.liveCatch.slice(0, 40) : [],
    cutting: { ...base.cutting, ...(raw.cutting || {}) },
    dispatchB: raw.dispatchB && typeof raw.dispatchB === 'object' ? raw.dispatchB : {},
    dispatchA: raw.dispatchA && typeof raw.dispatchA === 'object' ? raw.dispatchA : {},
    subCustomers: Array.isArray(raw.subCustomers) ? raw.subCustomers.slice(0, 200) : [],
    yieldConfig: {
      broiler: { ...DEFAULT_YIELD_CONFIG.broiler, ...(raw.yieldConfig?.broiler || {}) },
      capon: { ...DEFAULT_YIELD_CONFIG.capon, ...(raw.yieldConfig?.capon || {}) },
      gradeCYieldFactor: Number(raw.yieldConfig?.gradeCYieldFactor) || DEFAULT_YIELD_CONFIG.gradeCYieldFactor,
      thighCutRatio: Number(raw.yieldConfig?.thighCutRatio) || DEFAULT_YIELD_CONFIG.thighCutRatio,
      midWingCutRatio: Number(raw.yieldConfig?.midWingCutRatio) || DEFAULT_YIELD_CONFIG.midWingCutRatio,
    },
  };
}

function buildFirestorePayload(plan: DailyControlPlan, workspaceOwnerId: string) {
  return {
    workspaceOwnerId,
    dayKey: plan.dayKey,
    shiftBDate: plan.shiftBDate,
    shiftADate: plan.shiftADate,
    supplyMode: plan.supplyMode,
    planning: plan.planning,
    usageMeat: plan.usageMeat,
    plannedTrucks: plan.plannedTrucks.slice(0, 80).map((t) => ({
      id: String(t.id),
      shift: t.shift === 'B' ? 'B' : 'A',
      chickenType: t.chickenType,
      truckNo: String(t.truckNo || '').slice(0, 40),
      birds: Math.max(0, Math.round(Number(t.birds) || 0)),
      avgWeightKg: Math.max(0, Math.round((Number(t.avgWeightKg) || 0) * 1000) / 1000),
      ...(t.queueTime ? { queueTime: String(t.queueTime).slice(0, 16) } : {}),
      ...(t.weighTime ? { weighTime: String(t.weighTime).slice(0, 16) } : {}),
      ...(t.slaughterTime ? { slaughterTime: String(t.slaughterTime).slice(0, 16) } : {}),
      ...(t.truckPlate ? { truckPlate: String(t.truckPlate).slice(0, 40) } : {}),
      ...(t.truckType ? { truckType: String(t.truckType).slice(0, 30) } : {}),
      ...(t.lotNo ? { lotNo: String(t.lotNo).slice(0, 30) } : {}),
      ...(t.farm ? { farm: String(t.farm).slice(0, 80) } : {}),
      ...(t.batchCode ? { batchCode: String(t.batchCode).slice(0, 30) } : {}),
      ...(typeof t.ageDays === 'number' && t.ageDays > 0 ? { ageDays: Math.round(t.ageDays) } : {}),
      ...(t.sex ? { sex: String(t.sex).slice(0, 16) } : {}),
      ...(t.isExternalContract ? { isExternalContract: true } : {}),
      ...(t.note ? { note: String(t.note).slice(0, 120) } : {}),
    })),
    actualTrucks: plan.actualTrucks.slice(0, 80).map((t) => ({
      id: String(t.id),
      shift: t.shift === 'B' ? 'B' : 'A',
      chickenType: t.chickenType,
      truckNo: String(t.truckNo || '').slice(0, 40),
      truckType: String(t.truckType || '').slice(0, 30),
      farm: String(t.farm || '').slice(0, 80),
      birds: Math.max(0, Math.round(Number(t.birds) || 0)),
      boxes: Math.max(0, Math.round(Number(t.boxes) || 0)),
      avgWeightKg: Math.max(0, Math.round((Number(t.avgWeightKg) || 0) * 100) / 100),
      catchingTeam: String(t.catchingTeam || '').slice(0, 50),
      ...(t.note ? { note: String(t.note).slice(0, 120) } : {}),
    })),
    liveCatch: (plan.liveCatch || []).slice(0, 40).map((c) => ({
      id: String(c.id),
      chickenType: String(c.chickenType || 'ไก่เนื้อ').slice(0, 40),
      birds: Math.max(0, Math.round(Number(c.birds) || 0)),
      avgWeightKg: Math.max(0, Math.round((Number(c.avgWeightKg) || 0) * 1000) / 1000),
      farm: String(c.farm || '').slice(0, 100),
      ...(c.sex ? { sex: String(c.sex).slice(0, 16) } : {}),
      customer: String(c.customer || '').slice(0, 60),
      ...(c.note ? { note: String(c.note).slice(0, 120) } : {}),
    })),
    cutting: plan.cutting,
    dispatchB: plan.dispatchB,
    dispatchA: plan.dispatchA,
    subCustomers: plan.subCustomers.slice(0, 200).map((s) => ({
      id: String(s.id),
      channel: String(s.channel || '').slice(0, 40),
      skuKey: s.skuKey,
      customer: String(s.customer || '').slice(0, 80),
      kg: Math.max(0, Math.round((Number(s.kg) || 0) * 100) / 100),
      ...(s.note ? { note: String(s.note).slice(0, 120) } : {}),
    })),
    yieldConfig: plan.yieldConfig,
  };
}

export function useDailyControlPlans() {
  const { user, workspaceId, workspaceOwnerId } = useAppStore();
  const [plans, setPlans] = useState<Record<string, DailyControlPlan>>(() => readLocalPlans());
  const [syncState, setSyncState] = useState<'local' | 'saving' | 'synced' | 'error'>('local');
  const existingRemoteKeysRef = useRef<Set<string>>(new Set());
  const debounceTimersRef = useRef<Record<string, number>>({});

  // Subscribe to Firestore dailyPlans when authenticated
  useEffect(() => {
    if (!user || !workspaceId || !workspaceOwnerId) {
      setSyncState('local');
      return;
    }

    const colPath = `workspaces/${workspaceId}/dailyPlans`;
    const q = query(
      collection(db, colPath),
      where('workspaceOwnerId', '==', workspaceOwnerId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const remoteMap: Record<string, DailyControlPlan> = {};
        const keySet = new Set<string>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<DailyControlPlan>;
          const key = docSnap.id;
          if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
            keySet.add(key);
            remoteMap[key] = sanitizePlan(data, key);
          }
        });
        existingRemoteKeysRef.current = keySet;
        if (Object.keys(remoteMap).length > 0) {
          setPlans((prev) => {
            const next = { ...prev, ...remoteMap };
            writeLocalPlans(next);
            return next;
          });
        }
        setSyncState('synced');
      },
      (err) => {
        // Surface gracefully without crashing if rules aren't deployed yet
        console.warn('dailyPlans listener warning:', err);
        setSyncState('error');
        try {
          handleFirestoreError(err, OperationType.LIST, colPath);
        } catch {
          // Swallow so UI stays usable via localStorage fallback
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [user, workspaceId, workspaceOwnerId]);

  const persistRemote = useCallback(
    async (plan: DailyControlPlan) => {
      if (!user || !workspaceId || !workspaceOwnerId) {
        setSyncState('local');
        return;
      }
      const path = `workspaces/${workspaceId}/dailyPlans/${plan.dayKey}`;
      const docRef = doc(db, path);
      setSyncState('saving');
      try {
        const payload = buildFirestorePayload(plan, workspaceOwnerId);
        if (existingRemoteKeysRef.current.has(plan.dayKey)) {
          const { workspaceOwnerId: _omitOwner, dayKey: _omitKey, ...updateFields } = payload;
          await updateDoc(docRef, {
            ...updateFields,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          existingRemoteKeysRef.current.add(plan.dayKey);
        }
        setSyncState('synced');
      } catch (err) {
        console.warn('dailyPlans save warning:', err);
        setSyncState('error');
      }
    },
    [user, workspaceId, workspaceOwnerId]
  );

  const savePlan = useCallback(
    (dayKey: string, updater: DailyControlPlan | ((prev: DailyControlPlan) => DailyControlPlan)) => {
      setPlans((prev) => {
        const current = prev[dayKey] || createEmptyDailyControlPlan(dayKey);
        const nextPlanRaw = typeof updater === 'function' ? updater(current) : updater;
        const nextPlan = sanitizePlan(nextPlanRaw, dayKey);
        const nextAll = { ...prev, [dayKey]: nextPlan };
        writeLocalPlans(nextAll);

        if (user && workspaceId && workspaceOwnerId) {
          if (debounceTimersRef.current[dayKey]) {
            window.clearTimeout(debounceTimersRef.current[dayKey]);
          }
          debounceTimersRef.current[dayKey] = window.setTimeout(() => {
            void persistRemote(nextPlan);
          }, 900);
        }
        return nextAll;
      });
    },
    [user, workspaceId, workspaceOwnerId, persistRemote]
  );

  useEffect(() => {
    return () => {
      Object.values(debounceTimersRef.current).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const getPlan = useCallback(
    (dayKey: string): DailyControlPlan => {
      return plans[dayKey] || createEmptyDailyControlPlan(dayKey);
    },
    [plans]
  );

  return {
    plans,
    getPlan,
    savePlan,
    syncState,
  };
}
