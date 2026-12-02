import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Co2SavingsComponent } from './co2-savings.component';
import { Co2SavingsData, Co2SavingsService } from './co2-savings.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { unitsOfMeasure: 'Imperial', ...overrides } as Settings;
}

function makeData(overrides: Partial<Co2SavingsData> = {}): Co2SavingsData {
  return {
    energyType: 'fuel',
    totalEmissionOutputRate: 53.06,
    electricityUse: 100,
    energySource: 'Natural Gas',
    fuelType: 'Natural Gas',
    totalEmissionOutput: 0,
    ...overrides,
  };
}

describe('Co2SavingsComponent', () => {
  let component: Co2SavingsComponent;
  let fixture: ComponentFixture<Co2SavingsComponent>;
  let serviceSpy: jasmine.SpyObj<Co2SavingsService>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbStub: Partial<SettingsDbService>;

  function baselinePanel(): HTMLElement {
    return fixture.nativeElement.querySelector('.calculator-panel-container.baseline');
  }

  function modificationPanel(): HTMLElement {
    return fixture.nativeElement.querySelector('.calculator-panel-container.modification:not(.baseline)');
  }

  function forms(panel: HTMLElement): Array<HTMLElement> {
    return Array.from(panel.querySelectorAll('app-co2-savings-form'));
  }

  function removeIcons(panel: HTMLElement): Array<HTMLElement> {
    return Array.from(panel.querySelectorAll('.fa-times-circle-o'));
  }

  function createComponent(): void {
    fixture = TestBed.createComponent(Co2SavingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('Co2SavingsService', ['setEmissionsUnit', 'generateExample', 'calculate']);
    serviceSpy.calculate.and.callFake((data: Co2SavingsData) => {
      data.totalEmissionOutput = data.electricityUse;
      return data;
    });
    serviceSpy.generateExample.and.callFake((isBaseline: boolean) => makeData({ electricityUse: isBaseline ? 1995 : 1500 }));
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbStub = { globalSettings: makeSettings() };

    await TestBed.configureTestingModule({
      declarations: [Co2SavingsComponent],
      providers: [
        { provide: Co2SavingsService, useValue: serviceSpy },
        { provide: SettingsDbService, useValue: settingsDbStub },
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('initialization', () => {
    it('sends the analytics event and sets the emissions unit from global settings', () => {
      createComponent();
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-co2-savings');
      expect(serviceSpy.setEmissionsUnit).toHaveBeenCalledWith(settingsDbStub.globalSettings);
      expect(component.settings).toBe(settingsDbStub.globalSettings);
    });

    it('uses the default panel tab from global settings', () => {
      settingsDbStub.globalSettings = makeSettings({ defaultPanelTab: 'help' });
      createComponent();
      expect(component.tabSelect).toBe('help');
    });

    it('starts with one empty baseline entry and no modification when the service has no data', () => {
      createComponent();
      expect(component.baselineData.length).toBe(1);
      expect(component.modificationExists).toBeFalse();
    });

    it('restores baseline and modification data from the service and calculates totals', () => {
      serviceSpy.baselineData = [makeData({ electricityUse: 10 }), makeData({ electricityUse: 20 })];
      serviceSpy.modificationData = [makeData({ electricityUse: 5 })];
      createComponent();
      expect(component.baselineData).toBe(serviceSpy.baselineData);
      expect(component.modificationData).toBe(serviceSpy.modificationData);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineTotal).toBe(30);
      expect(component.modificationTotal).toBe(5);
    });

    it('keeps modificationExists false when the service modification list is empty', () => {
      serviceSpy.modificationData = [];
      createComponent();
      expect(component.modificationExists).toBeFalse();
    });
  });

  describe('baseline list rendering', () => {
    it('renders one form per baseline entry with numbered labels', () => {
      serviceSpy.baselineData = [makeData(), makeData()];
      createComponent();
      const labels = Array.from(baselinePanel().querySelectorAll('label.group-label')).map((el: HTMLElement) => el.textContent.trim());
      expect(forms(baselinePanel()).length).toBe(2);
      expect(labels).toEqual(['Energy Use #1', 'Energy Use #2']);
    });

    it('hides the remove icon when there is a single baseline entry', () => {
      createComponent();
      expect(removeIcons(baselinePanel()).length).toBe(0);
    });

    it('shows a remove icon per entry when there are multiple baseline entries', () => {
      createComponent();
      component.addBaselineFixture();
      fixture.detectChanges();
      expect(removeIcons(baselinePanel()).length).toBe(2);
    });

    it('removes the clicked baseline entry and recalculates', () => {
      serviceSpy.baselineData = [makeData({ electricityUse: 10 }), makeData({ electricityUse: 20 })];
      createComponent();
      removeIcons(baselinePanel())[0].click();
      fixture.detectChanges();
      expect(component.baselineData.length).toBe(1);
      expect(component.baselineTotal).toBe(20);
      expect(forms(baselinePanel()).length).toBe(1);
    });

    it('keeps the remaining form element after deleting the first entry (identity tracking)', () => {
      serviceSpy.baselineData = [makeData({ electricityUse: 10 }), makeData({ electricityUse: 20 })];
      createComponent();
      const secondForm = forms(baselinePanel())[1];
      component.removeBaselineFixture(0);
      fixture.detectChanges();
      expect(forms(baselinePanel()).length).toBe(1);
      expect(forms(baselinePanel())[0]).toBe(secondForm);
    });
  });

  describe('modification panel rendering', () => {
    it('shows the add-modification prompt and no forms when no modification exists', () => {
      createComponent();
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
      expect(modificationPanel().textContent).toContain('Add Modified Condition');
      expect(forms(modificationPanel()).length).toBe(0);
    });

    it('shows modification forms and hides the prompt when a modification exists', () => {
      serviceSpy.modificationData = [makeData()];
      createComponent();
      expect(modificationPanel().querySelector('.no-data')).toBeNull();
      expect(forms(modificationPanel()).length).toBe(1);
      expect(modificationPanel().textContent).toContain('+Add Energy Use');
    });

    it('hides the remove icon when the modification has a single entry', () => {
      serviceSpy.modificationData = [makeData()];
      createComponent();
      expect(removeIcons(modificationPanel()).length).toBe(0);
    });

    it('shows a remove icon per entry when the modification has multiple entries', () => {
      serviceSpy.modificationData = [makeData(), makeData()];
      createComponent();
      expect(removeIcons(modificationPanel()).length).toBe(2);
    });

    it('removes the clicked modification entry', () => {
      serviceSpy.modificationData = [makeData({ electricityUse: 1 }), makeData({ electricityUse: 2 })];
      createComponent();
      removeIcons(modificationPanel())[1].click();
      fixture.detectChanges();
      expect(component.modificationData.length).toBe(1);
      expect(component.modificationTotal).toBe(1);
    });

    it('keeps the remaining modification form element after deleting the first entry (identity tracking)', () => {
      serviceSpy.modificationData = [makeData(), makeData()];
      createComponent();
      const secondForm = forms(modificationPanel())[1];
      component.removeModificationFixture(0);
      fixture.detectChanges();
      expect(forms(modificationPanel())[0]).toBe(secondForm);
    });

    it('clicking Add Modified Condition copies the baseline into the modification', () => {
      serviceSpy.baselineData = [makeData({ electricityUse: 42 })];
      createComponent();
      const addButton: HTMLButtonElement = modificationPanel().querySelector('.no-data button');
      addButton.click();
      fixture.detectChanges();
      expect(component.modificationExists).toBeTrue();
      expect(component.modificationData).toEqual(component.baselineData);
      expect(component.modificationData).not.toBe(component.baselineData);
      expect(forms(modificationPanel()).length).toBe(1);
    });
  });

  describe('results/help tabs', () => {
    it('shows results and hides help when the results tab is selected', () => {
      createComponent();
      expect(fixture.nativeElement.querySelector('app-co2-savings-results')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('app-co2-savings-help')).toBeNull();
    });

    it('shows help and hides results when the help tab is selected', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-co2-savings-help')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('app-co2-savings-results')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('addBaselineFixture appends an empty fuel entry', () => {
      createComponent();
      component.addBaselineFixture();
      expect(component.baselineData.length).toBe(2);
      expect(component.baselineData[1].energyType).toBe('fuel');
    });

    it('addModificationFixture appends an entry and recalculates', () => {
      serviceSpy.modificationData = [makeData({ electricityUse: 3 })];
      createComponent();
      component.addModificationFixture();
      expect(component.modificationData.length).toBe(2);
      expect(serviceSpy.calculate).toHaveBeenCalledWith(component.modificationData[1], component.settings);
    });

    it('btnResetData clears the modification and restores a single empty baseline', () => {
      serviceSpy.baselineData = [makeData(), makeData()];
      serviceSpy.modificationData = [makeData()];
      createComponent();
      component.btnResetData();
      fixture.detectChanges();
      expect(component.baselineData.length).toBe(1);
      expect(component.baselineData[0].electricityUse).toBeUndefined();
      expect(component.modificationData).toEqual([]);
      expect(component.modificationExists).toBeFalse();
      expect(serviceSpy.baselineData).toBe(component.baselineData);
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
    });

    it('btnGenerateExample loads baseline and modification examples and calculates', () => {
      createComponent();
      component.btnGenerateExample();
      fixture.detectChanges();
      expect(serviceSpy.generateExample).toHaveBeenCalledWith(true, component.settings);
      expect(serviceSpy.generateExample).toHaveBeenCalledWith(false, component.settings);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineTotal).toBe(1995);
      expect(component.modificationTotal).toBe(1500);
      expect(forms(modificationPanel()).length).toBe(1);
    });

    it('changeField updates the current help field', () => {
      createComponent();
      component.changeField('fuelType');
      expect(component.currentField).toBe('fuelType');
    });

    it('setSmallScreenTab selects the matching panel', () => {
      createComponent();
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
    });
  });

  describe('destroy', () => {
    it('saves baseline and modification data back to the service', () => {
      createComponent();
      component.addBaselineFixture();
      const baseline = component.baselineData;
      const modification = component.modificationData;
      fixture.destroy();
      expect(serviceSpy.baselineData).toBe(baseline);
      expect(serviceSpy.modificationData).toBe(modification);
    });
  });
});
