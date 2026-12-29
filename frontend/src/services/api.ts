import axios from "axios";
import type { Application, CampaignCostReport, Feature, Journey, OverviewData, Profile, SavedReport, SyncJob } from "../types";

export type EventMode = "offline" | "online" | "second";

export type ApplicationInput = {
  name: string;
  packageName: string;
  appUrl: string;
  ga4PropertyId: string;
  appIconData?: string | null;
  appIconUrl?: string | null;
};

export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "/api/v1";
export const googleAuthUrl = `${apiBaseUrl}/auth/google`;
export const googleReconnectUrl = `${apiBaseUrl}/auth/google?reconnect=1`;

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 65000,
  headers: { "Content-Type": "application/json" },
});

export const REAUTH_EVENT = "google-reauth-required";
api.interceptors.response.use((response) => response, async (error) => {
  const request = error?.config;
  // The session check already has its own retry budget. Never replay a POST.
  if (request && request.url !== "/auth/me" && ["get", "delete"].includes(request.method)
      && error.response?.status === 503 && error.response.data?.code === "DATABASE_BUSY"
      && !request._busyRetried) {
    const seconds = Number(error.response.headers?.["retry-after"] ?? 2);
    if (Number.isFinite(seconds) && seconds >= 0 && seconds <= 10) {
      request._busyRetried = true;
      await new Promise(resolve => setTimeout(resolve, Math.max(500, seconds * 1000) + Math.random() * 450));
      return api.request(request);
    }
  }
  if (error?.response?.data?.code === "GOOGLE_REAUTH_REQUIRED") window.dispatchEvent(new Event(REAUTH_EVENT));
  return Promise.reject(error);
});

export const services = {
  me: async () => (await api.get<{ profile: Profile; googleConnected: boolean }>("/auth/me")).data,
  apps: async () => (await api.get<Application[]>("/apps")).data,
  createApp: async (input: ApplicationInput) => (await api.post<Application>("/apps", input)).data,
  updateApp: async (id: string, input: ApplicationInput) => (await api.patch<Application>(`/apps/${id}`, input)).data,
  deleteApp: async (id: string) => { await api.delete(`/apps/${id}`); },
  googlePlayIcon: async (appUrl: string) =>
    (await api.post<{ packageName: string; appIconUrl: string }>("/apps/google-play-icon", { appUrl })).data,
  googlePlayMetadata: async (appId: string) =>
    (await api.get<{ latestVersion: string | null; lastUpdated: string | null }>(`/apps/${appId}/google-play-metadata`)).data,
  validateProperty: async (appId: string, propertyId: string) =>
    (await api.post(`/apps/${appId}/ga4/validate-property`, { propertyId })).data,
  allFeatures: async () => (await api.get<Array<Feature & { appsId: string }>>("/features")).data,
  features: async (appId: string) => (await api.get<Feature[]>(`/apps/${appId}/features`)).data,
  reorderFeatures: async (appId: string, featureIds: string[]) => (await api.put(`/apps/${appId}/features/order`, { featureIds })).data,
  createFeature: async (appId: string, name: string, events: string[]) =>
    (await api.post<Feature>(`/apps/${appId}/features`, { name, events })).data,
  updateFeatureEvents: async (featureId: string, events: string[]) =>
    (await api.put<Feature>(`/features/${featureId}/events`, { events })).data,
  updateFeature: async (featureId: string, name: string, events: string[]) =>
    (await api.patch<Feature>(`/features/${featureId}`, { name, events })).data,
  deleteFeature: async (featureId: string) => { await api.delete(`/features/${featureId}`); },
  discoverEvents: async (appId: string, startDate: string, endDate: string, appVersion: string) =>
    (await api.get<{ events: string[] }>(`/apps/${appId}/ga4/events`, {
      params: { startDate, endDate, ...(appVersion ? { appVersion } : {}) },
    })).data.events,
  journey: async (appId: string, featureId: string, startDate: string, endDate: string, appVersion: string, eventMode: EventMode = "online") =>
    (await api.get<Journey>(`/apps/${appId}/features/${featureId}/journey`, {
      params: { eventMode, startDate, endDate, ...(appVersion ? { appVersion } : {}) },
    })).data,
  refreshAnalytics: async (appId: string) => (await api.post(`/apps/${appId}/ga4/refresh`)).data,
  ga4TimeZone: async (appId: string) => (await api.get<{ timeZone: string | null }>(`/apps/${appId}/ga4/timezone`)).data,
  overview: async (appId: string, startDate: string, endDate: string, appVersion: string, country: string, fresh = false, eventMode: EventMode = "online") =>
    (await api.get<OverviewData & { eventMode?: EventMode; secondSessionUsers?: number | null }>(`/apps/${appId}/ga4/overview`, {
      params: { eventMode, startDate, endDate, ...(fresh ? { fresh: "1" } : {}), ...(appVersion ? { appVersion } : {}), ...(country ? { country } : {}) },
    })).data,
  campaigns: async (startDate: string, endDate: string, appId = "") =>
    (await api.get<CampaignCostReport>(appId ? `/apps/${appId}/ga4/campaigns` : "/ga4/campaigns", { params: { startDate, endDate } })).data,
  sync: async (appId: string) => (await api.post<SyncJob>(`/apps/${appId}/sync`)).data,
  saveReport: async (appId: string, name: string, config: Record<string, unknown>) =>
    (await api.post(`/apps/${appId}/reports`, { name, config })).data,
  reports: async (appId: string) => (await api.get<SavedReport[]>(`/apps/${appId}/reports`)).data,
  syncJobs: async (appId: string) => (await api.get<SyncJob[]>(`/apps/${appId}/sync`)).data,
};
