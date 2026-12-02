import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FixtureComponent } from './fixture.component';
import { FixtureService } from './fixture.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { FixtureLoss } from '../../../shared/models/phast/losses/fixtureLoss';
import { OperatingHours } from '../../../shared/models/operations';
import { Settings } from '../../../shared/models/settings';

const GLOBAL_SETTINGS = { unitsOfMeasure: 'Imperial', defaultPanelTab: 'results' } as Settings;
const OPERATING_HOURS: OperatingHours = { hoursPerYear: 5000 };

function makeLoss(index: number): FixtureLoss {
  return { name: 'Loss #' + (index + 1), energySourceType: 'Fuel', hoursPerYear: 8760, availableHeat: 100 };
}

type FixtureServiceMock = jasmine.SpyObj<FixtureService> & {
  baselineData: BehaviorSubject<Array<FixtureLoss>>,
  modificationData: BehaviorSubject<Array<FixtureLoss>>,
  resetData: BehaviorSubject<boolean>,
  modalOpen: BehaviorSubject<boolean>,
  currentField: BehaviorSubject<string>,
};

function makeFixtureServiceMock(): FixtureServiceMock {
  const mock = jasmine.createSpyObj<FixtureService>('FixtureService', [
    'initDefaultEmptyInputs', 'initDefaultEmptyOutput', 'calculate', 'addLoss', 'initModification', 'generateExampleData',
  ]) as FixtureServiceMock;
  mock.baselineData = new BehaviorSubject<Array<FixtureLoss>>(undefined);
  mock.modificationData = new BehaviorSubject<Array<FixtureLoss>>(undefined);
  mock.resetData = new BehaviorSubject<boolean>(undefined);
  mock.modalOpen = new BehaviorSubject<boolean>(false);
  mock.currentField = new BehaviorSubject<string>('default');
  mock.initDefaultEmptyInputs.and.callFake(() => {
    mock.baselineData.next([makeLoss(0)]);
    mock.modificationData.next(undefined);
  });
  mock.addLoss.and.callFake((hours: number, modificationExists: boolean) => {
    const baseline = mock.baselineData.getValue();
    mock.baselineData.next([...baseline, makeLoss(baseline.length)]);
    if (modificationExists) {
      const modification = mock.modificationData.getValue();
      mock.modificationData.next([...modification, makeLoss(modification.length)]);
    }
  });
  mock.initModification.and.callFake(() => {
    mock.modificationData.next(JSON.parse(JSON.stringify(mock.baselineData.getValue())));
  });
  mock.generateExampleData.and.callFake(() => {
    mock.baselineData.next([makeLoss(0)]);
    mock.modificationData.next([makeLoss(0)]);
  });
  return mock;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('FixtureComponent', () => {
  let component: FixtureComponent;
  let fixture: ComponentFixture<FixtureComponent>;
  let serviceMock: FixtureServiceMock;
  let settingsDbServiceMock: Partial<SettingsDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getPanels(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.panel-group > .calculator-panel-container'));
  }

  function getBaselineForms(): Array<HTMLElement> {
    return Array.from(getPanels()[0].querySelectorAll('app-fixture-form'));
  }

  function getModificationForms(): Array<HTMLElement> {
    return Array.from(getPanels()[1].querySelectorAll('app-fixture-form'));
  }

  function getNoModificationMessage(): HTMLElement | null {
    return getPanels()[1].querySelector('.no-data');
  }

  function getButton(label: string): HTMLElement {
    return Array.from(fixture.nativeElement.querySelectorAll('button'))
      .find((button: HTMLElement) => normalize(button.textContent) === label) as HTMLElement;
  }

  function getPanelTab(label: string): HTMLElement {
    return Array.from(fixture.nativeElement.querySelectorAll('.panel-tab-item a'))
      .find((link: HTMLElement) => normalize(link.textContent) === label) as HTMLElement;
  }

  function createComponent(inputs: { inTreasureHunt?: boolean, settings?: Settings } = {}): void {
    fixture = TestBed.createComponent(FixtureComponent);
    component = fixture.componentInstance;
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
      fixture.componentRef.setInput('operatingHours', OPERATING_HOURS);
    }
    if (inputs.settings !== undefined) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceMock = makeFixtureServiceMock();
    settingsDbServiceMock = { globalSettings: GLOBAL_SETTINGS };
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [FixtureComponent],
      providers: [
        { provide: FixtureService, useValue: serviceMock },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-fixture');
    });

    it('uses the global default panel tab and settings', () => {
      createComponent();
      expect(component.tabSelect).toBe('results');
      expect(component.settings).toBe(GLOBAL_SETTINGS);
    });

    it('keeps the settings input when provided', () => {
      const settings = { unitsOfMeasure: 'Metric' } as Settings;
      createComponent({ settings });
      expect(component.settings).toBe(settings);
    });

    it('initializes empty inputs and output when the service has no data', () => {
      createComponent();
      expect(serviceMock.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(serviceMock.initDefaultEmptyOutput).toHaveBeenCalled();
      expect(component.baselineData).toEqual([makeLoss(0)]);
      expect(component.modificationExists).toBeFalse();
    });

    it('keeps existing data and marks an existing modification', () => {
      serviceMock.baselineData.next([makeLoss(0)]);
      serviceMock.modificationData.next([makeLoss(0)]);
      createComponent();
      expect(serviceMock.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(component.modificationExists).toBeTrue();
    });

    it('calculates with the settings when data emits', () => {
      createComponent();
      serviceMock.calculate.calls.reset();
      serviceMock.baselineData.next([makeLoss(0)]);
      serviceMock.modificationData.next([makeLoss(0)]);
      expect(serviceMock.calculate).toHaveBeenCalledTimes(2);
      expect(serviceMock.calculate).toHaveBeenCalledWith(GLOBAL_SETTINGS);
    });

    it('follows the modal open state', () => {
      createComponent();
      serviceMock.modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
    });
  });

  describe('treasure hunt header', () => {
    it('hides the save and cancel actions outside of treasure hunt', () => {
      createComponent();
      expect(fixture.nativeElement.querySelectorAll('.action-item').length).toBe(0);
      expect(query('.treasure-hunt-help')).toBeNull();
    });

    it('shows the save and cancel actions in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(fixture.nativeElement.querySelectorAll('.action-item').length).toBe(2);
      expect(query('.treasure-hunt-help')).not.toBeNull();
    });
  });

  describe('baseline losses', () => {
    it('renders one form per baseline loss', () => {
      createComponent();
      expect(getBaselineForms().length).toBe(1);
    });

    it('adds a loss without treasure hunt hours', () => {
      createComponent();
      (query('.add-loss') as HTMLElement).click();
      fixture.detectChanges();
      expect(serviceMock.addLoss).toHaveBeenCalledWith(undefined, false);
      expect(getBaselineForms().length).toBe(2);
    });

    it('adds a loss with the treasure hunt operating hours', () => {
      createComponent({ inTreasureHunt: true });
      (query('.add-loss') as HTMLElement).click();
      expect(serviceMock.addLoss).toHaveBeenCalledWith(5000, false);
    });

    it('renders no baseline forms for an empty list', () => {
      createComponent();
      serviceMock.baselineData.next([]);
      fixture.detectChanges();
      expect(getBaselineForms().length).toBe(0);
    });

    it('keeps the remaining form element when the first loss is removed', () => {
      const losses = [makeLoss(0), makeLoss(1), makeLoss(2)];
      serviceMock.baselineData.next(losses);
      createComponent();
      const [, second, third] = getBaselineForms();
      serviceMock.baselineData.next([losses[1], losses[2]]);
      fixture.detectChanges();
      const remaining = getBaselineForms();
      expect(remaining.length).toBe(2);
      expect(remaining[0]).toBe(second);
      expect(remaining[1]).toBe(third);
    });
  });

  describe('modification', () => {
    it('shows the add modification message when no modification exists', () => {
      createComponent();
      expect(getNoModificationMessage()).not.toBeNull();
      expect(getModificationForms().length).toBe(0);
    });

    it('creates a modification from the message button', () => {
      createComponent();
      getButton('Add Modified Condition').click();
      fixture.detectChanges();
      expect(serviceMock.initModification).toHaveBeenCalled();
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
      expect(getNoModificationMessage()).toBeNull();
      expect(getModificationForms().length).toBe(1);
    });

    it('adds a loss to both lists when a modification exists', () => {
      createComponent();
      component.createModification();
      fixture.detectChanges();
      (query('.add-loss') as HTMLElement).click();
      fixture.detectChanges();
      expect(serviceMock.addLoss).toHaveBeenCalledWith(undefined, true);
      expect(getBaselineForms().length).toBe(2);
      expect(getModificationForms().length).toBe(2);
    });

    it('renders no modification forms when the modification exists but has no data', () => {
      createComponent();
      component.modificationExists = true;
      fixture.detectChanges();
      expect(getNoModificationMessage()).toBeNull();
      expect(getModificationForms().length).toBe(0);
    });

    it('keeps the remaining modification form element when the first loss is removed', () => {
      const losses = [makeLoss(0), makeLoss(1)];
      serviceMock.baselineData.next([makeLoss(0), makeLoss(1)]);
      serviceMock.modificationData.next(losses);
      createComponent();
      const [, second] = getModificationForms();
      serviceMock.modificationData.next([losses[1]]);
      fixture.detectChanges();
      expect(getModificationForms().length).toBe(1);
      expect(getModificationForms()[0]).toBe(second);
    });
  });

  describe('reset and example', () => {
    it('resets data and removes the modification', () => {
      createComponent();
      component.createModification();
      fixture.detectChanges();
      let resetValue: boolean;
      serviceMock.resetData.subscribe(value => resetValue = value);
      getButton('Reset Data').click();
      fixture.detectChanges();
      expect(serviceMock.initDefaultEmptyInputs).toHaveBeenCalledTimes(2);
      expect(resetValue).toBeTrue();
      expect(component.modificationExists).toBeFalse();
      expect(getNoModificationMessage()).not.toBeNull();
      expect(getModificationForms().length).toBe(0);
    });

    it('generates example data with a modification', () => {
      createComponent();
      getButton('Generate Example').click();
      fixture.detectChanges();
      expect(serviceMock.generateExampleData).toHaveBeenCalledWith(GLOBAL_SETTINGS);
      expect(component.modificationExists).toBeTrue();
      expect(getModificationForms().length).toBe(1);
    });
  });

  describe('panel tabs', () => {
    it('shows the results panel for the results tab', () => {
      createComponent();
      expect(query('app-fixture-results')).not.toBeNull();
      expect(query('app-fixture-help')).toBeNull();
    });

    it('switches to the help panel and back', () => {
      createComponent();
      getPanelTab('Help').click();
      fixture.detectChanges();
      expect(query('app-fixture-help')).not.toBeNull();
      expect(query('app-fixture-results')).toBeNull();

      getPanelTab('Results').click();
      fixture.detectChanges();
      expect(query('app-fixture-results')).not.toBeNull();
      expect(query('app-fixture-help')).toBeNull();
    });

    it('shows neither panel for an unknown tab', () => {
      createComponent();
      component.setTab('other');
      fixture.detectChanges();
      expect(query('app-fixture-results')).toBeNull();
      expect(query('app-fixture-help')).toBeNull();
    });
  });

  describe('panel selection', () => {
    it('selects baseline or modification from the small screen tabs', () => {
      createComponent();
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
      component.setSmallScreenTab('details');
      expect(component.baselineSelected).toBeTrue();
      expect(component.smallScreenTab).toBe('details');
    });

    it('sets the current help field', () => {
      createComponent();
      component.focusField('feedRate');
      expect(serviceMock.currentField.getValue()).toBe('feedRate');
    });
  });

  describe('destroy', () => {
    it('stops following data and modal state', () => {
      createComponent();
      fixture.destroy();
      serviceMock.calculate.calls.reset();
      serviceMock.baselineData.next([makeLoss(0), makeLoss(1)]);
      serviceMock.modificationData.next([makeLoss(0)]);
      serviceMock.modalOpen.next(true);
      expect(serviceMock.calculate).not.toHaveBeenCalled();
      expect(component.baselineData).toEqual([makeLoss(0)]);
      expect(component.isModalOpen).toBeFalse();
    });
  });
});
