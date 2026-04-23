import * as SecureStore from 'expo-secure-store';
import type { HealthSignal, OuraToken } from '@/types';

const OURA_API = 'https://api.ouraring.com/v2';
const TOKEN_KEY = 'oura_tokens';

export function getOuraAuthUrl(clientId: string, redirectUri: string): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'daily heartrate personal session spo2 workout',
  });
  return `https://cloud.ouraring.com/oauth/authorize?${params}`;
}

export async function exchangeOuraCode(
  code: string,
  clientId: string,
  clientSecret: string,
  redirectUri: string
): Promise<OuraToken> {
  const res = await fetch('https://api.ouraring.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    }),
  });

  if (!res.ok) throw new Error('Oura token exchange failed');
  const data = await res.json();
  const token: OuraToken = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000,
  };

  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(token));
  return token;
}

async function getValidToken(): Promise<OuraToken | null> {
  const raw = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!raw) return null;

  const token: OuraToken = JSON.parse(raw);
  if (token.expires_at > Date.now() + 60_000) return token;

  // Refresh
  const res = await fetch('https://api.ouraring.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: token.refresh_token,
      client_id: process.env.EXPO_PUBLIC_OURA_CLIENT_ID!,
      client_secret: process.env.OURA_CLIENT_SECRET!,
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const refreshed: OuraToken = {
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? token.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000,
  };
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(refreshed));
  return refreshed;
}

export async function isOuraConnected(): Promise<boolean> {
  const token = await getValidToken();
  return token !== null;
}

export async function disconnectOura(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function fetchOuraSleepData(date: string): Promise<Partial<HealthSignal> | null> {
  const token = await getValidToken();
  if (!token) return null;

  const res = await fetch(`${OURA_API}/usercollection/sleep?start_date=${date}&end_date=${date}`, {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });

  if (!res.ok) return null;
  const data = await res.json();
  const sleep = data.data?.[0];
  if (!sleep) return null;

  return {
    sleep_hours: Math.round((sleep.total_sleep_duration / 3600) * 10) / 10,
    sleep_quality: mapOuraSleepScore(sleep.score),
    resting_heart_rate: sleep.lowest_heart_rate,
    hrv: sleep.average_hrv,
    source: 'oura',
  };
}

export async function fetchOuraActivityData(date: string): Promise<Partial<HealthSignal> | null> {
  const token = await getValidToken();
  if (!token) return null;

  const res = await fetch(`${OURA_API}/usercollection/daily_activity?start_date=${date}&end_date=${date}`, {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });

  if (!res.ok) return null;
  const data = await res.json();
  const activity = data.data?.[0];
  if (!activity) return null;

  return {
    steps: activity.steps,
    active_calories: activity.active_calories,
    source: 'oura',
  };
}

function mapOuraSleepScore(score?: number): number {
  if (!score) return 3;
  if (score >= 85) return 5;
  if (score >= 70) return 4;
  if (score >= 55) return 3;
  if (score >= 40) return 2;
  return 1;
}
