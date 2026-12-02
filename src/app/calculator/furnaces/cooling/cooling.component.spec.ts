import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CoolingComponent } from './cooling.component';
import { CoolingService } from './cooling.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';
import { CoolingLoss } from '../../../shared/models/phast/losses/coolingLoss';
import { EnergyData } from '../../../shared/models/phast/losses/chargeMaterial';

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const GLOBAL_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeLoss(name: string, coolingMedium: string = 'Liquid'): CoolingLoss {
  return { name, coolingMedium };
}

function makeCoolingService(baselineData?: Array<CoolingLoss>, modificationData?: Array<CoolingLoss>): jasmine.SpyObj<CoolingService> {
  return jasmine.createSpyObj('CoolingService',
    ['calculate', 'initDefaultEmptyInputs', 'initDefaultEmptyOutput', 'addLoss', 'initModification', 'generateExampleData'],
    {
      baselineData: new BehaviorSubject<Array<CoolingLoss>>(baselineData),
      modificationData: new BehaviorSubject<Array<CoolingLoss>>(modificationData),
      baselineEnergyData: new BehaviorSubject<EnergyData>(undefined),
      modificationEnergyData: new BehaviorSubject<EnergyData>(undefined),
      modalOpen: new BehaviorSubject<boolean>(false),
      resetData: new BehaviorSubject<boolean>(undefined),
      currentField: new BehaviorSubject<string>('default'),
    });
}

describe('CoolingComponent', () => {
  let component: CoolingComponent;
  let fixture: ComponentFixture<CoolingComponent>;
  let coolingService: jasmine.SpyObj<CoolingService>;
  let analyticsService: jasmine.SpyObj<AnalyticsService>;
  let settingsDbService: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function queryAll(selector: string): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll(selector));
  }

  function baselinePanel(): HTMLElement {
    return queryAll('.calculator-panel-container')[0];
  }

  function modificationPanel(): HTMLElement {
    return query('.calculator-panel-container.modification');
  }

  async function setup(baselineData: Array<CoolingLoss> = [makeLoss('Loss #1')], modificationData?: Array<CoolingLoss>,
    inputs: { [key: string]: any } = { settings: SETTINGS }) {
    coolingService = makeCoolingService(baselineData, modificationData);
    await TestBed.configureTestingModule({
      declarations: [CoolingComponent],
      providers: [
        { provide: CoolingService, useValue: coolingService },
        { provide: SettingsDbService, useValue: settingsDbService },
        { provide: AnalyticsService, useValue: analyticsService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(CoolingComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  beforeEach(() => {
    analyticsService = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbService = { globalSettings: { ...GLOBAL_SETTINGS } };
  });

  describe('initialization', () => {
    it('sends the analytics event and calculates from each subscription', async () => {
      await setup();
      expect(analyticsService.sendEvent).toHaveBeenCalledWith('calculator-PH-cooling');
      expect(coolingService.calculate).toHaveBeenCalledWith(SETTINGS);
      expect(coolingService.calculate).toHaveBeenCalledTimes(4);
    });

    it('initializes default inputs and output when there is no baseline data', async () => {
      await setup(null, undefined);
      expect(coolingService.initDefaultEmptyInputs).toHaveBeenCalledWith(SETTINGS);
      expect(coolingService.initDefaultEmptyOutput).toHaveBeenCalled();
    });

    it('keeps existing baseline data', async () => {
      await setup();
      expect(coolingService.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(coolingService.initDefaultEmptyOutput).not.toHaveBeenCalled();
    });

    it('falls back to global settings when none are provided', async () => {
      await setup([makeLoss('Loss #1')], undefined, {});
      expect(component.settings).toBe(settingsDbService.globalSettings);
    });

    it('uses the default panel tab from global settings', async () => {
      settingsDbService.globalSettings.defaultPanelTab = 'help';
      await setup();
      expect(component.tabSelect).toBe('help');
    });

    it('flags an existing modification', async () => {
      await setup([makeLoss('Loss #1')], [makeLoss('Loss #1')]);
      expect(component.modificationExists).toBeTrue();
    });

    it('tracks modal state from the service', async () => {
      await setup();
      coolingService.modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
    });
  });

  describe('template visibility: treasure hunt header', () => {
    it('hides the save/cancel actions outside treasure hunt', async () => {
      await setup();
      expect(query('.treasure-hunt-help')).toBeNull();
      expect(query('.fa-save')).toBeNull();
    });

    it('shows the save/cancel actions in treasure hunt', async () => {
      await setup([makeLoss('Loss #1')], undefined, { settings: SETTINGS, inTreasureHunt: true });
      expect(query('.treasure-hunt-help')).not.toBeNull();
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
    });
  });

  describe('template visibility: baseline losses', () => {
    it('renders one card per baseline loss', async () => {
      await setup([makeLoss('Loss #1'), makeLoss('Loss #2'), makeLoss('Loss #3')]);
      expect(baselinePanel().querySelectorAll('.form-card').length).toBe(3);
      expect(baselinePanel().querySelectorAll('app-loss-name-form').length).toBe(3);
    });

    it('renders the energy form only on the first loss', async () => {
      await setup([makeLoss('Loss #1'), makeLoss('Loss #2')]);
      const cards = baselinePanel().querySelectorAll('.form-card');
      expect(cards[0].querySelector('app-cooling-energy-form')).not.toBeNull();
      expect(cards[1].querySelector('app-cooling-energy-form')).toBeNull();
    });

    const mediumCases = [
      { medium: 'Gas', gas: true, liquid: false },
      { medium: 'Liquid', gas: false, liquid: true },
      { medium: 'Other', gas: false, liquid: false },
    ];
    mediumCases.forEach(({ medium, gas, liquid }) => {
      it(`renders the matching form for a ${medium} cooling medium`, async () => {
        await setup([makeLoss('Loss #1', medium)]);
        expect(!!baselinePanel().querySelector('app-gas-cooling-form')).toBe(gas);
        expect(!!baselinePanel().querySelector('app-liquid-cooling-form')).toBe(liquid);
      });
    });

    it('swaps the form when the cooling medium changes', async () => {
      const loss = makeLoss('Loss #1', 'Liquid');
      await setup([loss]);
      loss.coolingMedium = 'Gas';
      fixture.detectChanges();
      expect(baselinePanel().querySelector('app-gas-cooling-form')).not.toBeNull();
      expect(baselinePanel().querySelector('app-liquid-cooling-form')).toBeNull();
    });

    it('renders no cards when the baseline list is empty', async () => {
      await setup([]);
      expect(baselinePanel().querySelectorAll('.form-card').length).toBe(0);
    });

    it('keeps the DOM node of a remaining loss when the first loss is removed', async () => {
      const first = makeLoss('Loss #1');
      const second = makeLoss('Loss #2', 'Gas');
      await setup([first, second]);
      const secondNameForm = baselinePanel().querySelectorAll('app-loss-name-form')[1];
      const secondGasForm = baselinePanel().querySelector('app-gas-cooling-form');

      coolingService.baselineData.next([second]);
      fixture.detectChanges();

      const nameForms = baselinePanel().querySelectorAll('app-loss-name-form');
      expect(nameForms.length).toBe(1);
      expect(nameForms[0]).toBe(secondNameForm);
      expect(baselinePanel().querySelector('app-gas-cooling-form')).toBe(secondGasForm);
      expect(baselinePanel().querySelector('app-liquid-cooling-form')).toBeNull();
    });
  });

  describe('template visibility: modification', () => {
    it('shows the add-modification prompt when no modification exists', async () => {
      await setup();
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
      expect(modificationPanel().querySelectorAll('.form-card').length).toBe(0);
    });

    it('renders modification cards and hides the prompt when a modification exists', async () => {
      await setup([makeLoss('Loss #1'), makeLoss('Loss #2')], [makeLoss('Loss #1', 'Gas'), makeLoss('Loss #2', 'Liquid')]);
      expect(modificationPanel().querySelector('.no-data')).toBeNull();
      const cards = modificationPanel().querySelectorAll('.form-card');
      expect(cards.length).toBe(2);
      expect(cards[0].querySelector('app-cooling-energy-form')).not.toBeNull();
      expect(cards[1].querySelector('app-cooling-energy-form')).toBeNull();
      expect(cards[0].querySelector('app-gas-cooling-form')).not.toBeNull();
      expect(cards[0].querySelector('app-liquid-cooling-form')).toBeNull();
      expect(cards[1].querySelector('app-gas-cooling-form')).toBeNull();
      expect(cards[1].querySelector('app-liquid-cooling-form')).not.toBeNull();
    });

    it('renders no modification cards when the modification flag is set but data is missing', async () => {
      await setup();
      component.modificationExists = true;
      fixture.detectChanges();
      expect(modificationPanel().querySelector('.no-data')).toBeNull();
      expect(modificationPanel().querySelectorAll('.form-card').length).toBe(0);
    });

    it('keeps the DOM node of a remaining modification loss when the first loss is removed', async () => {
      const second = makeLoss('Loss #2');
      await setup([makeLoss('Loss #1'), makeLoss('Loss #2')], [makeLoss('Loss #1'), second]);
      const secondNameForm = modificationPanel().querySelectorAll('app-loss-name-form')[1];

      coolingService.modificationData.next([second]);
      fixture.detectChanges();

      const nameForms = modificationPanel().querySelectorAll('app-loss-name-form');
      expect(nameForms.length).toBe(1);
      expect(nameForms[0]).toBe(secondNameForm);
    });
  });

  describe('template visibility: results and help tabs', () => {
    it('shows results by default', async () => {
      await setup();
      expect(query('app-cooling-results')).not.toBeNull();
      expect(query('app-cooling-help')).toBeNull();
    });

    it('shows help when the help tab is selected', async () => {
      await setup();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-cooling-results')).toBeNull();
      expect(query('app-cooling-help')).not.toBeNull();
    });
  });

  describe('user actions', () => {
    it('adds a loss without treasure hours outside treasure hunt', async () => {
      await setup();
      component.addLoss();
      expect(coolingService.addLoss).toHaveBeenCalledWith(SETTINGS, undefined, false);
    });

    it('adds a loss with treasure hunt operating hours', async () => {
      await setup([makeLoss('Loss #1')], undefined,
        { settings: SETTINGS, inTreasureHunt: true, operatingHours: { hoursPerYear: 4000 } as OperatingHours });
      component.addLoss();
      expect(coolingService.addLoss).toHaveBeenCalledWith(SETTINGS, 4000, false);
    });

    it('creates a modification and selects it', async () => {
      await setup();
      component.createModification();
      fixture.detectChanges();
      expect(coolingService.initModification).toHaveBeenCalled();
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
      expect(modificationPanel().querySelector('.no-data')).toBeNull();
    });

    it('resets data and clears the modification', async () => {
      await setup([makeLoss('Loss #1')], [makeLoss('Loss #1')]);
      spyOn(coolingService.resetData, 'next');
      component.btnResetData();
      expect(component.modificationExists).toBeFalse();
      expect(coolingService.initDefaultEmptyInputs).toHaveBeenCalledWith(SETTINGS);
      expect(coolingService.resetData.next).toHaveBeenCalledWith(true);
    });

    it('generates example data and flags the modification', async () => {
      await setup();
      component.btnGenerateExample();
      expect(component.modificationExists).toBeTrue();
      expect(coolingService.generateExampleData).toHaveBeenCalledWith(SETTINGS);
    });

    it('publishes the focused field', async () => {
      await setup();
      component.focusField('coolingMedium');
      expect(coolingService.currentField.getValue()).toBe('coolingMedium');
    });

    const tabCases = [
      { tab: 'baseline', baselineSelected: true },
      { tab: 'modification', baselineSelected: false },
    ];
    tabCases.forEach(({ tab, baselineSelected }) => {
      it(`selects the ${tab} panel from the small screen tab`, async () => {
        await setup();
        component.baselineSelected = !baselineSelected;
        component.setSmallScreenTab(tab);
        expect(component.smallScreenTab).toBe(tab);
        expect(component.baselineSelected).toBe(baselineSelected);
      });
    });
  });

  describe('destroy', () => {
    it('stops calculating after destroy', async () => {
      await setup();
      coolingService.calculate.calls.reset();
      fixture.destroy();
      coolingService.baselineData.next([makeLoss('Loss #1')]);
      coolingService.modificationData.next([makeLoss('Loss #1')]);
      coolingService.baselineEnergyData.next({});
      coolingService.modificationEnergyData.next({});
      expect(coolingService.calculate).not.toHaveBeenCalled();
    });
  });
});
