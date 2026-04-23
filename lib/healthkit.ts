import { Platform } from 'react-native';
import type { BodyMetric, HealthSignal } from '@/types';

// HealthKit is iOS-only and requires a dev build.
// This module provides a unified interface — falls back gracefully on Android / Expo Go.

let Health: any = null;

async function getHealthModule() {
  if (Platform.OS !== 'ios') return null;
  try {
    Health = await import('react-native-health');
    return Health;
  } catch {
    return null;
  }
}

export async function requestHealthKitPermissions(): Promise<boolean> {
  const mod = await getHealthModule();
  if (!mod) return false;

  const { AppleHealthKit, HealthKitPermissions } = mod;

  const permissions: typeof HealthKitPermissions = {
    permissions: {
      read: [
        AppleHealthKit.Constants.Permissions.Steps,
        AppleHealthKit.Constants.Permissions.ActiveEnergyBurned,
        AppleHealthKit.Constants.Permissions.SleepAnalysis,
        AppleHealthKit.Constants.Permissions.HeartRateVariabilitySDNN,
        AppleHealthKit.Constants.Permissions.RestingHeartRate,
        AppleHealthKit.Constants.Permissions.Weight,
        AppleHealthKit.Constants.Permissions.BodyFatPercentage,
        AppleHealthKit.Constants.Permissions.Height,
      ],
      write: [
        AppleHealthKit.Constants.Permissions.Weight,
        AppleHealthKit.Constants.Permissions.BodyFatPercentage,
      ],
    },
  };

  return new Promise((resolve) => {
    AppleHealthKit.initHealthKit(permissions, (err: any) => resolve(!err));
  });
}

export async function fetchHealthKitDailySignals(date: string): Promise<Partial<HealthSignal> | null> {
  const mod = await getHealthModule();
  if (!mod) return null;

  const { AppleHealthKit } = mod;
  const options = { date: new Date(date).toISOString(), period: 1440 };

  const steps = await new Promise<number>((resolve) =>
    AppleHealthKit.getStepCount(options, (err: any, result: any) => resolve(err ? 0 : result?.value ?? 0))
  );

  const activeCalories = await new Promise<number>((resolve) =>
    AppleHealthKit.getActiveEnergyBurned({ ...options, startDate: new Date(date + 'T00:00:00').toISOString(), endDate: new Date(date + 'T23:59:59').toISOString() }, (err: any, results: any[]) =>
      resolve(err ? 0 : results?.reduce((sum, r) => sum + r.value, 0) ?? 0))
  );

  return { steps, active_calories: Math.round(activeCalories), source: 'apple_healthkit' };
}

export async function fetchHealthKitLatestBodyMetrics(): Promise<Partial<BodyMetric> | null> {
  const mod = await getHealthModule();
  if (!mod) return null;

  const { AppleHealthKit } = mod;

  const weight = await new Promise<number | null>((resolve) =>
    AppleHealthKit.getLatestWeight({}, (err: any, result: any) => resolve(err ? null : result?.value ?? null))
  );

  const bodyFat = await new Promise<number | null>((resolve) =>
    AppleHealthKit.getLatestBodyFatPercentage({}, (err: any, result: any) => resolve(err ? null : result?.value ?? null))
  );

  if (!weight) return null;
  return { weight_kg: weight, body_fat_pct: bodyFat ?? undefined, source: 'apple_healthkit' };
}

export async function fetchHealthKitSleep(date: string): Promise<Partial<HealthSignal> | null> {
  const mod = await getHealthModule();
  if (!mod) return null;

  const { AppleHealthKit } = mod;

  const sleepSamples = await new Promise<any[]>((resolve) =>
    AppleHealthKit.getSleepSamples(
      { startDate: new Date(date + 'T00:00:00').toISOString(), endDate: new Date(date + 'T23:59:59').toISOString() },
      (err: any, results: any[]) => resolve(err ? [] : results ?? [])
    )
  );

  const asleepMinutes = sleepSamples
    .filter((s) => s.value === 'ASLEEP' || s.value === 'CORE' || s.value === 'DEEP' || s.value === 'REM')
    .reduce((sum, s) => {
      const mins = (new Date(s.endDate).getTime() - new Date(s.startDate).getTime()) / 60_000;
      return sum + mins;
    }, 0);

  const sleep_hours = Math.round((asleepMinutes / 60) * 10) / 10;
  return { sleep_hours, source: 'apple_healthkit' };
}
