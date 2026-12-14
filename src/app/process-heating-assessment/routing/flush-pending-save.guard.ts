import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ProcessHeatingPersistenceService } from '../services/process-heating-persistence.service';

/** The legacy module, dashboard and rollup read the saved record, so an edit still in the auto-save delay is written first. */
export const flushPendingSaveGuard: CanDeactivateFn<unknown> = async () => {
  await inject(ProcessHeatingPersistenceService).flushPendingSave();
  return true;
};
