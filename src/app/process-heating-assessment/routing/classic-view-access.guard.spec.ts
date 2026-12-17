import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom, Observable, of } from 'rxjs';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { Assessment } from '../../shared/models/assessment';
import { PHAST } from '../../shared/models/phast/phast';
import { classicViewAccessGuard } from './classic-view-access.guard';

describe('classicViewAccessGuard', () => {
  let saved: Assessment | undefined;

  const route = { paramMap: convertToParamMap({ id: '7' }) } as unknown as ActivatedRouteSnapshot;

  const runGuard = (): Promise<boolean | UrlTree> => TestBed.runInInjectionContext(() =>
    firstValueFrom(classicViewAccessGuard(route, {} as RouterStateSnapshot) as Observable<boolean | UrlTree>));

  const processHeating = (phast: PHAST): Assessment => ({ id: 7, name: 'furnace', type: 'PHAST', phast });

  beforeEach(() => {
    saved = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: AssessmentDbService, useValue: { getByIdWithObservable: () => of(saved) } }],
    });
  });

  it('sends an assessment Classic View cannot open to the rebuild', async () => {
    saved = processHeating({
      modifications: [{ id: 'mod', phast: {}, energySource: { energySourceType: 'Electricity', furnaceType: 'Induction' } }],
    });

    const result = await runGuard();

    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/process-heating/7');
  });

  it('lets Classic View open an assessment it can open', async () => {
    saved = processHeating({ modifications: [{ id: 'mod', phast: {} }] });

    expect(await runGuard()).toBeTrue();
  });

  it('leaves a missing assessment to Classic View\'s own not-found handling', async () => {
    expect(await runGuard()).toBeTrue();
  });
});
