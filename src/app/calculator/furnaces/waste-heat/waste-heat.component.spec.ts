import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { WasteHeatComponent } from './waste-heat.component';
import { WasteHeatService } from './waste-heat.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { WasteHeatInput, WasteHeatOutput } from '../../../shared/models/phast/wasteHeat';
import { Settings } from '../../../shared/models/settings';
import { Treasure, WasteHeatTreasureHunt } from '../../../shared/models/treasure-hunt';

const GLOBAL_SETTINGS = { unitsOfMeasure: 'Imperial', electricityCost: 0.12, defaultPanelTab: 'results' } as Settings;

function makeInput(overrides: Partial<WasteHeatInput> = {}): WasteHeatInput {
  return {
    oppHours: 8760,
    cost: undefined,
    availableHeat: undefined,
    heatInput: undefined,
    hxEfficiency: undefined,
    chillerInTemperature: undefined,
    chillerOutTemperature: undefined,
    copChiller: undefined,
    chillerEfficiency: undefined,
    copCompressor: undefined,
    ...overrides,
  };
}

type WasteHeatServiceMock = jasmine.SpyObj<WasteHeatService> & {
  wasteHeatInput: BehaviorSubject<WasteHeatInput>,
  wasteHeatOutput: BehaviorSubject<WasteHeatOutput>,
  resetData: BehaviorSubject<boolean>,
  generateExample: BehaviorSubject<boolean>,
  modalOpen: BehaviorSubject<boolean>,
};

function makeWasteHeatServiceMock(): WasteHeatServiceMock {
  const mock = jasmine.createSpyObj<WasteHeatService>('WasteHeatService',
    ['initDefaultEmptyInputs', 'initDefaultEmptyOutputs', 'calculate', 'generateExampleData']) as WasteHeatServiceMock;
  mock.wasteHeatInput = new BehaviorSubject<WasteHeatInput>(undefined);
  mock.wasteHeatOutput = new BehaviorSubject<WasteHeatOutput>(undefined);
  mock.resetData = new BehaviorSubject<boolean>(undefined);
  mock.generateExample = new BehaviorSubject<boolean>(undefined);
  mock.modalOpen = new BehaviorSubject<boolean>(false);
  mock.initDefaultEmptyInputs.and.callFake((cost?: number) => mock.wasteHeatInput.next(makeInput({ cost })));
  return mock;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('WasteHeatComponent', () => {
  let component: WasteHeatComponent;
  let fixture: ComponentFixture<WasteHeatComponent>;
  let serviceMock: WasteHeatServiceMock;
  let settingsDbServiceMock: Partial<SettingsDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getActionItems(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.action-item'));
  }

  function getPanelTab(label: string): HTMLElement {
    return Array.from(fixture.nativeElement.querySelectorAll('.panel-tab-item a'))
      .find((link: HTMLElement) => normalize(link.textContent) === label) as HTMLElement;
  }

  function getButton(label: string): HTMLElement {
    return Array.from(fixture.nativeElement.querySelectorAll('button'))
      .find((button: HTMLElement) => normalize(button.textContent) === label) as HTMLElement;
  }

  function createComponent(inputs: { inTreasureHunt?: boolean, settings?: Settings } = {}): void {
    fixture = TestBed.createComponent(WasteHeatComponent);
    component = fixture.componentInstance;
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.settings !== undefined) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceMock = makeWasteHeatServiceMock();
    settingsDbServiceMock = { globalSettings: GLOBAL_SETTINGS };
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [WasteHeatComponent],
      providers: [
        { provide: WasteHeatService, useValue: serviceMock },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-waste-heat');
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

    it('initializes empty inputs without a cost outside of treasure hunt', () => {
      createComponent();
      expect(serviceMock.initDefaultEmptyInputs).toHaveBeenCalledWith();
      expect(serviceMock.initDefaultEmptyOutputs).toHaveBeenCalled();
    });

    it('initializes empty inputs with the settings electricity cost in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(serviceMock.initDefaultEmptyInputs).toHaveBeenCalledWith(0.12);
    });

    it('keeps existing inputs', () => {
      serviceMock.wasteHeatInput.next(makeInput());
      createComponent();
      expect(serviceMock.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(serviceMock.initDefaultEmptyOutputs).not.toHaveBeenCalled();
    });
  });

  describe('observers', () => {
    beforeEach(() => {
      createComponent();
    });

    it('calculates when the input emits', () => {
      serviceMock.calculate.calls.reset();
      serviceMock.wasteHeatInput.next(makeInput({ heatInput: 10 }));
      expect(serviceMock.calculate).toHaveBeenCalledWith(GLOBAL_SETTINGS);
    });

    it('does not calculate when the input is cleared', () => {
      serviceMock.calculate.calls.reset();
      serviceMock.wasteHeatInput.next(undefined);
      expect(serviceMock.calculate).not.toHaveBeenCalled();
    });

    it('follows the modal open state', () => {
      serviceMock.modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
    });
  });

  describe('treasure hunt header', () => {
    it('hides the save and cancel actions outside of treasure hunt', () => {
      createComponent();
      expect(getActionItems().length).toBe(0);
      expect(query('.treasure-hunt-help')).toBeNull();
    });

    it('shows the save and cancel actions in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(getActionItems().length).toBe(2);
      expect(query('.treasure-hunt-help')).not.toBeNull();
    });

    it('emits the current input when save is clicked', () => {
      createComponent({ inTreasureHunt: true });
      let saved: WasteHeatTreasureHunt;
      component.emitSave.subscribe(value => saved = value);
      getActionItems()[0].click();
      expect(saved).toEqual({ inputData: makeInput({ cost: 0.12 }), opportunityType: Treasure.wasteHeat });
    });

    it('emits cancel when cancel is clicked', () => {
      createComponent({ inTreasureHunt: true });
      let cancelled: boolean;
      component.emitCancel.subscribe(value => cancelled = value);
      getActionItems()[1].click();
      expect(cancelled).toBeTrue();
    });
  });

  describe('panel tabs', () => {
    beforeEach(() => {
      createComponent();
    });

    it('shows the results panel for the results tab', () => {
      expect(query('app-waste-heat-results')).not.toBeNull();
      expect(query('app-waste-heat-help')).toBeNull();
    });

    it('switches to the help panel', () => {
      getPanelTab('Help').click();
      fixture.detectChanges();
      expect(query('app-waste-heat-help')).not.toBeNull();
      expect(query('app-waste-heat-results')).toBeNull();
    });

    it('switches back to the results panel', () => {
      getPanelTab('Help').click();
      fixture.detectChanges();
      getPanelTab('Results').click();
      fixture.detectChanges();
      expect(query('app-waste-heat-results')).not.toBeNull();
      expect(query('app-waste-heat-help')).toBeNull();
    });

    it('shows the help panel by default when no default tab is set', () => {
      fixture.destroy();
      settingsDbServiceMock.globalSettings = { ...GLOBAL_SETTINGS, defaultPanelTab: undefined };
      createComponent();
      expect(component.tabSelect).toBe('help');
      expect(query('app-waste-heat-help')).not.toBeNull();
      expect(query('app-waste-heat-results')).toBeNull();
    });
  });

  describe('user actions', () => {
    beforeEach(() => {
      createComponent();
    });

    it('always renders the form', () => {
      expect(query('app-waste-heat-form')).not.toBeNull();
    });

    it('resets data', () => {
      serviceMock.initDefaultEmptyInputs.calls.reset();
      let resetValue: boolean;
      serviceMock.resetData.subscribe(value => resetValue = value);
      getButton('Reset Data').click();
      expect(serviceMock.initDefaultEmptyInputs).toHaveBeenCalledWith();
      expect(resetValue).toBeTrue();
    });

    it('generates example data', () => {
      let exampleValue: boolean;
      serviceMock.generateExample.subscribe(value => exampleValue = value);
      getButton('Generate Example').click();
      expect(serviceMock.generateExampleData).toHaveBeenCalledWith(GLOBAL_SETTINGS);
      expect(exampleValue).toBeTrue();
    });

    it('selects the small screen tab', () => {
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('destroy', () => {
    it('stops following the input and modal state', () => {
      createComponent();
      fixture.destroy();
      serviceMock.calculate.calls.reset();
      serviceMock.wasteHeatInput.next(makeInput({ heatInput: 5 }));
      serviceMock.modalOpen.next(true);
      expect(serviceMock.calculate).not.toHaveBeenCalled();
      expect(component.isModalOpen).toBeFalse();
    });

    it('clears the input in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      fixture.destroy();
      expect(serviceMock.wasteHeatInput.getValue()).toBeUndefined();
    });

    it('keeps the input outside of treasure hunt', () => {
      createComponent();
      fixture.destroy();
      expect(serviceMock.wasteHeatInput.getValue()).toEqual(makeInput());
    });
  });
});
