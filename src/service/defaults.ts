import type { Settings } from '../../shared/contract';

export const DEFAULT_APP_SETTINGS: Settings = {
  complianceProjectKey: null,
  autoApproveVerified: false,
  dueSoonHours: 10,
  dueSoonDays: 14,
  nextAnnualMonths: 12,
};
