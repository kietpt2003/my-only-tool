import type { LanguageImportProvider } from '../types';
import { partnerHubProvider } from './partnerHub';

// Register a new adapter here; keep its API contract inside its provider module.
export const languageImportProviders: readonly LanguageImportProvider[] = [partnerHubProvider];
