
export type MeasurItemType = 'page' | 'assessment' | 'inventory' | 'data-explorer' | 'opportunities';
export type MeasurStandardUnitType = 'Metric' | 'Imperial' | 'Custom';


export type LocalStorageKey = 'disabledDefaultNotifications' | 'pcSelectedModification' | 'featureFlags' | 'phastClassicViewAssessmentIds' | 'phastClassicViewNoticeDismissed';
export const DISABLED__DEFAULT_NOTIFICATIONS_KEY: LocalStorageKey = 'disabledDefaultNotifications';
export const PC_SELECTED_MODIFICATION_KEY: LocalStorageKey = 'pcSelectedModification';
export const FEATURE_FLAGS_KEY: LocalStorageKey = 'featureFlags';
export const PHAST_CLASSIC_VIEW_KEY: LocalStorageKey = 'phastClassicViewAssessmentIds';
export const PHAST_CLASSIC_VIEW_NOTICE_DISMISSED_KEY: LocalStorageKey = 'phastClassicViewNoticeDismissed';

