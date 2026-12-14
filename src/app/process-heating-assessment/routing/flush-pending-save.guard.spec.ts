import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { ProcessHeatingPersistenceService } from '../services/process-heating-persistence.service';
import { flushPendingSaveGuard } from './flush-pending-save.guard';

describe('flushPendingSaveGuard', () => {
  it('lets the user leave once the pending auto-save is written', async () => {
    let resolveFlush: () => void = () => {};
    const flushPendingSave = jasmine.createSpy('flushPendingSave').and.returnValue(new Promise<void>(resolve => resolveFlush = resolve));
    TestBed.configureTestingModule({ providers: [{ provide: ProcessHeatingPersistenceService, useValue: { flushPendingSave } }] });
    let allowed: boolean | undefined;

    const result = TestBed.runInInjectionContext(() =>
      flushPendingSaveGuard({}, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot) as Promise<boolean>);
    result.then(value => allowed = value);
    await Promise.resolve();

    expect(flushPendingSave).toHaveBeenCalled();
    expect(allowed).toBeUndefined();
    resolveFlush();
    expect(await result).toBeTrue();
  });
});
