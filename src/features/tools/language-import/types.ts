import type { ReactNode } from 'react';

export interface LanguageImportOption {
  value: string;
  label: string;
}

export interface LanguageAppEnvironment {
  id: string;
  label: string;
  apiUrl: string;
}

export interface LanguageImportField {
  id: string;
  label: string;
  placeholder?: string;
  help?: string;
  dependsOn?: string;
  loadOptions?: (request: { baseUrl: string; parentValue: string; signal: AbortSignal }) => Promise<LanguageImportOption[]>;
  validate: (value: string) => string | undefined;
}

export interface LanguageImportRequest {
  baseUrl: string;
  token?: string;
  values: Record<string, string>;
  file: File;
  signal: AbortSignal;
}

export interface LanguageImportResult {
  message: string;
  statusCode: number;
}

export interface LanguageKeyRow {
  group: string;
  key: string;
  value: string;
}

export interface LanguageKeysExportRequest {
  format: 'js' | 'xlsx';
  rows: readonly LanguageKeyRow[];
  fileName: string;
  signal: AbortSignal;
}

export interface LanguageKeysViewer {
  defaultBaseUrl: string;
  appEnvironments?: readonly LanguageAppEnvironment[];
  swaggerUrl?: string;
  description: string;
  requiresBearerToken?: boolean;
  showBearerToken?: boolean;
  fields: LanguageImportField[];
  fetchKeys: (request: Omit<LanguageImportRequest, 'file'>) => Promise<LanguageKeyRow[]>;
  groupLabel?: string;
  renderRows?: (rows: readonly LanguageKeyRow[]) => ReactNode;
  exportKeys?: (request: LanguageKeysExportRequest) => Promise<void>;
}

// Each provider owns its fields, validation, authentication and upload protocol.
// Add optional provider-specific UI here if a future app needs a multi-step flow.
export interface LanguageImportProvider {
  id: string;
  name: string;
  swaggerUrl: string;
  defaultBaseUrl: string;
  defaultLookupBaseUrl?: string;
  appEnvironments?: readonly LanguageAppEnvironment[];
  requiresBearerToken?: boolean;
  showBearerToken?: boolean;
  description: string;
  fileHelp: string;
  accept?: string;
  fields: LanguageImportField[];
  upload: (request: LanguageImportRequest) => Promise<LanguageImportResult>;
  viewer?: LanguageKeysViewer;
}

// Viewing does not require an upload API for the same app.
export interface LanguageViewerProvider {
  id: string;
  name: string;
  viewer: LanguageKeysViewer;
}
