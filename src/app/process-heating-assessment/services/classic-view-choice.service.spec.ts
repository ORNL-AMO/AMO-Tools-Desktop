import { TestBed } from '@angular/core/testing';
import { LocalStorageService } from '../../shared/local-storage.service';
import { ClassicViewChoiceService } from './classic-view-choice.service';

class FakeLocalStorageService {
  readonly stored = new Map<string, unknown>();

  retrieve(key: string): unknown {
    return this.stored.get(key) ?? null;
  }

  store(key: string, value: unknown): void {
    this.stored.set(key, value);
  }

  clearUserControlledKey(key: string): void {
    this.stored.delete(key);
  }
}

describe('ClassicViewChoiceService', () => {
  let service: ClassicViewChoiceService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: LocalStorageService, useClass: FakeLocalStorageService }] });
    service = TestBed.inject(ClassicViewChoiceService);
  });

  it('gives no override for an assessment the user has not chosen Classic View for', () => {
    expect(service.rememberedModule(1)).toBeUndefined();
  });

  it('remembers Classic View per assessment', () => {
    service.rememberModule(1, 'phast');

    expect(service.rememberedModule(1)).toBe('phast');
    expect(service.rememberedModule(2)).toBeUndefined();
  });

  it('forgets the choice when the user opens the assessment in Process Heating', () => {
    service.rememberModule(1, 'phast');
    service.rememberModule(2, 'phast');

    service.rememberModule(1, 'process-heating');

    expect(service.rememberedModule(1)).toBeUndefined();
    expect(service.rememberedModule(2)).toBe('phast');
  });

  it('remembers that the user dismissed the Classic View notice', () => {
    expect(service.isNoticeDismissed()).toBeFalse();

    service.dismissNotice();

    expect(service.isNoticeDismissed()).toBeTrue();
  });

  it('forgets every choice and the dismissed notice when all data is reset', () => {
    service.rememberModule(1, 'phast');
    service.dismissNotice();

    service.clearAll();

    expect(service.rememberedModule(1)).toBeUndefined();
    expect(service.isNoticeDismissed()).toBeFalse();
  });

  it('stores each assessment once', () => {
    service.rememberModule(1, 'phast');
    service.rememberModule(1, 'phast');

    expect((TestBed.inject(LocalStorageService) as unknown as FakeLocalStorageService).stored.get('phastClassicViewAssessmentIds')).toEqual([1]);
  });
});
