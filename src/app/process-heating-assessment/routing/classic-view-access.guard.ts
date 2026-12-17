import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { canOpenInLegacyPhast } from '../services/legacy-phast-assessment.util';

/**
 * Covers the ways into Classic View that skip `ClassicViewChoiceService.moduleFor`: a typed or bookmarked URL and history.
 * Reads IndexedDB rather than the in-memory list, which is still empty on a first load and can lag behind the rebuild's last save.
 */
export const classicViewAccessGuard: CanActivateFn = route => {
  const router = inject(Router);
  const id = Number(route.paramMap.get('id'));
  return inject(AssessmentDbService).getByIdWithObservable(id).pipe(
    map(assessment => assessment?.type === 'PHAST' && !canOpenInLegacyPhast(assessment.phast)
      ? router.createUrlTree(['/process-heating', id])
      : true),
  );
};
