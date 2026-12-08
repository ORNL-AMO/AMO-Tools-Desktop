import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, of } from 'rxjs';
import { ROUTE_TOKENS } from '../constants/process-heating-routes';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { ProcessHeatingAssessmentResolver } from './process-heating-assessment.resolver';

/**
 * Backs the disabled Assessment and Report tabs for keyboard, history and direct-URL navigation.
 * Guards run before the parent's resolver, so a first load fetches the assessment here and the resolver reuses it.
 * Once it's loaded, the guard only checks the view: the parent resolver refreshes the material lists on entering the module.
 * A blocked in-app navigation is cancelled so the user stays on their current step; a blocked first load goes to Baseline.
 */
export const requiresValidBaselineGuard: CanActivateFn = route => {
  const uiService = inject(ProcessHeatingUiService);
  const router = inject(Router);
  const resolver = inject(ProcessHeatingAssessmentResolver);
  const assessmentRoute = route.parent;
  const loaded$ = resolver.isLoaded(assessmentRoute) ? of(undefined) : resolver.resolve(assessmentRoute);
  return loaded$.pipe(
    map(() => uiService.canVisitView(route.data['mainView'])
      || (router.navigated ? false : router.createUrlTree(['/process-heating', assessmentRoute.paramMap.get('assessmentId'), ROUTE_TOKENS.baseline]))),
  );
};
