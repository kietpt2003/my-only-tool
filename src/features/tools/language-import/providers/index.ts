import { herbalifeHubViewerProvider } from './herbalifeHub';
import type { LanguageImportProvider, LanguageViewerProvider } from '../types';
import { partnerHubProvider } from './partnerHub';

// Register a new adapter here; keep its API contract inside its provider module.
export const languageImportProviders: readonly LanguageImportProvider[] = [partnerHubProvider];

export const languageViewerProviders: readonly LanguageViewerProvider[] = [
  ...languageImportProviders.flatMap(provider => provider.viewer ? [{ id: provider.id, name: provider.name, viewer: provider.viewer }] : []),
  herbalifeHubViewerProvider,
];
