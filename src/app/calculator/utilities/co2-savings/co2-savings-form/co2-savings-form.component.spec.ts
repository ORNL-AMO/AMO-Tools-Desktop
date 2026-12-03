import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Co2SavingsFormComponent } from './co2-savings-form.component';
import { Co2SavingsData } from '../co2-savings.service';
import { otherFuels } from './co2FuelSavingsFuels';
import { electricityGridRegions } from './electricityGridRegions';
import { EGridService, SubRegionData } from '../../../../shared/helper-services/e-grid.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { unitsOfMeasure: 'Imperial', ...overrides } as Settings;
}

function makeData(overrides: Partial<Co2SavingsData> = {}): Co2SavingsData {
  return {
    energyType: 'fuel',
    totalEmissionOutputRate: undefined,
    electricityUse: undefined,
    energySource: undefined,
    fuelType: undefined,
    eGridRegion: undefined,
    eGridSubregion: undefined,
    totalEmissionOutput: undefined,
    ...overrides,
  };
}

const ZIP_DATA: Array<SubRegionData> = [
  { zip: '11111', state: 'TN', subregions: ['SRTV', '', 'SRMW'] },
  { zip: '22222', state: 'TN', subregions: ['RFCW'] },
  { zip: '33333', state: 'TN', subregions: [''] },
];

describe('Co2SavingsFormComponent', () => {
  let component: Co2SavingsFormComponent;
  let fixture: ComponentFixture<Co2SavingsFormComponent>;
  let eGridSpy: jasmine.SpyObj<EGridService>;
  let convertSpy: jasmine.SpyObj<ConvertUnitsService>;
  let calculateEmitSpy: jasmine.Spy;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function rateUnitText(): string {
    return query('.input-group-addon.units.small').textContent.replace(/\s+/g, ' ').trim();
  }

  function useUnits(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.input-group-addon.units:not(.small)'))
      .map((el: HTMLElement) => el.textContent.trim());
  }

  function useLabelText(): string {
    return query('label[for="electricityUsebaseline0"]').textContent.replace(/\s+/g, ' ').trim();
  }

  function createComponent(data: Co2SavingsData, settings: Settings = makeSettings()): void {
    fixture = TestBed.createComponent(Co2SavingsFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('modId', 'baseline');
    fixture.componentRef.setInput('index', 0);
    calculateEmitSpy = spyOn(component.emitCalculate, 'emit');
    fixture.detectChanges();
  }

  beforeEach(async () => {
    eGridSpy = jasmine.createSpyObj('EGridService', ['findEGRIDCO2Emissions']);
    eGridSpy.subRegionsByZipcode = ZIP_DATA;
    eGridSpy.findEGRIDCO2Emissions.and.callFake((subregion: string) => subregion ? { subregion, co2Emissions: 400 } : undefined);
    convertSpy = jasmine.createSpyObj('ConvertUnitsService', ['convertInvertedEnergy']);
    convertSpy.convertInvertedEnergy.and.returnValue(50.29123);

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [Co2SavingsFormComponent],
      providers: [
        { provide: EGridService, useValue: eGridSpy },
        { provide: ConvertUnitsService, useValue: convertSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('initialization', () => {
    it('loads fuel and grid option lists and emits a calculation', () => {
      createComponent(makeData());
      expect(component.otherFuels).toBe(otherFuels);
      expect(component.eGridRegions).toBe(electricityGridRegions);
      expect(calculateEmitSpy).toHaveBeenCalled();
    });

    it('sets fuel options from the saved energy source when a fuel type is saved', () => {
      createComponent(makeData({ energySource: 'Natural Gas', fuelType: 'Natural Gas' }));
      expect(component.fuelOptions).toEqual(otherFuels.find(f => f.energySource === 'Natural Gas').fuelTypes);
    });

    it('sets subregions from the saved eGrid region', () => {
      createComponent(makeData({ energyType: 'electricity', eGridRegion: 'ASCC' }));
      expect(component.subregions).toEqual(electricityGridRegions.find(r => r.region === 'ASCC').subregions);
    });

    it('leaves fuel options and subregions unset when nothing is saved', () => {
      createComponent(makeData());
      expect(component.fuelOptions).toBeUndefined();
      expect(component.subregions).toBeUndefined();
    });
  });

  describe('energy type sections', () => {
    it('shows energy source and fuel type selects and hides zip code for fuel', () => {
      createComponent(makeData({ energyType: 'fuel' }));
      expect(query('#energySourcebaseline0')).not.toBeNull();
      expect(query('#fuelTypebaseline0')).not.toBeNull();
      expect(query('#zipcodebaseline0')).toBeNull();
    });

    it('shows zip code and hides fuel selects for electricity', () => {
      createComponent(makeData({ energyType: 'electricity' }));
      expect(query('#zipcodebaseline0')).not.toBeNull();
      expect(query('#energySourcebaseline0')).toBeNull();
      expect(query('#fuelTypebaseline0')).toBeNull();
    });

    it('renders one energy source option per fuel source', () => {
      createComponent(makeData());
      const options = Array.from(query('#energySourcebaseline0').querySelectorAll('option')).map(o => o.textContent.trim());
      expect(options).toEqual(otherFuels.map(f => f.energySource));
    });

    it('renders fuel type options from the selected energy source', () => {
      createComponent(makeData({ energySource: 'Petroleum-based fuels', fuelType: 'Motor Gasoline' }));
      const options = Array.from(query('#fuelTypebaseline0').querySelectorAll('option')).map(o => o.textContent.trim());
      expect(options).toEqual(otherFuels.find(f => f.energySource === 'Petroleum-based fuels').fuelTypes.map(f => f.fuelType));
    });

    it('renders no fuel type options before an energy source is chosen', () => {
      createComponent(makeData());
      expect(query('#fuelTypebaseline0').querySelectorAll('option').length).toBe(0);
    });
  });

  describe('eGrid subregion display', () => {
    it('hides the subregion group until a zip code has been looked up', () => {
      createComponent(makeData({ energyType: 'electricity' }));
      expect(query('label[for="eGridSubregionbaseline0"]')).toBeNull();
    });

    it('keeps the subregion group hidden for fuel even when zip data exists', () => {
      createComponent(makeData({ energyType: 'fuel' }));
      component.zipCodeSubRegionData = ['SRTV', 'SRMW'];
      component.hasValidSubRegion = true;
      fixture.detectChanges();
      expect(query('label[for="eGridSubregionbaseline0"]')).toBeNull();
    });

    it('shows a subregion select with one option per subregion when a zip has several', () => {
      createComponent(makeData({ energyType: 'electricity', zipcode: '11111' }));
      component.setZipcode();
      fixture.detectChanges();
      const select = query('#eGridSubregionbaseline0');
      expect(select).not.toBeNull();
      expect(Array.from(select.querySelectorAll('option')).map(o => o.textContent.trim())).toEqual(['SRTV', 'SRMW']);
      expect(query('.text-center.small')).toBeNull();
    });

    it('shows the single subregion as text when a zip has one subregion', () => {
      createComponent(makeData({ energyType: 'electricity', zipcode: '22222' }));
      component.setZipcode();
      fixture.detectChanges();
      expect(query('#eGridSubregionbaseline0')).toBeNull();
      const texts = Array.from(fixture.nativeElement.querySelectorAll('.text-center.small')).map((el: HTMLElement) => el.textContent.trim());
      expect(texts).toEqual(['RFCW']);
    });

    it('shows the empty placeholder when the zip has no usable subregion', () => {
      createComponent(makeData({ energyType: 'electricity', zipcode: '33333' }));
      component.setZipcode();
      fixture.detectChanges();
      expect(query('#eGridSubregionbaseline0')).toBeNull();
      const texts = Array.from(fixture.nativeElement.querySelectorAll('.text-center.small')).map((el: HTMLElement) => el.textContent.trim());
      expect(texts.length).toBe(2);
      expect(texts[1]).toBe('— —');
    });

    it('shows only the placeholder when the zip is unknown', () => {
      createComponent(makeData({ energyType: 'electricity', zipcode: '99999' }));
      component.setZipcode();
      fixture.detectChanges();
      const texts = Array.from(fixture.nativeElement.querySelectorAll('.text-center.small')).map((el: HTMLElement) => el.textContent.trim());
      expect(texts).toEqual(['— —']);
    });
  });

  describe('unit labels', () => {
    const cases = [
      { energyType: 'fuel', unitsOfMeasure: 'Imperial', unit: 'MMBtu', useLabel: 'Fuel Use' },
      { energyType: 'fuel', unitsOfMeasure: 'Metric', unit: 'GJ', useLabel: 'Fuel Use' },
      { energyType: 'electricity', unitsOfMeasure: 'Imperial', unit: 'MWh', useLabel: 'Electricity Use' },
      { energyType: 'electricity', unitsOfMeasure: 'Metric', unit: 'MWh', useLabel: 'Electricity Use' },
    ];
    cases.forEach(c => {
      it(`shows ${c.unit} for ${c.energyType} with ${c.unitsOfMeasure} settings`, () => {
        createComponent(makeData({ energyType: c.energyType }), makeSettings({ unitsOfMeasure: c.unitsOfMeasure }));
        expect(rateUnitText()).toBe(`kg CO2/ ${c.unit}`);
        expect(useUnits()).toEqual([c.unit]);
        expect(useLabelText()).toBe(c.useLabel);
      });
    });
  });

  describe('user actions', () => {
    it('changeEnergyType clears dependent values and recalculates', () => {
      createComponent(makeData({ energySource: 'Natural Gas', fuelType: 'Natural Gas', totalEmissionOutputRate: 53, electricityUse: 10 }));
      calculateEmitSpy.calls.reset();
      component.data.energyType = 'electricity';
      component.changeEnergyType();
      expect(component.data.energySource).toBeUndefined();
      expect(component.data.fuelType).toBeUndefined();
      expect(component.data.totalEmissionOutputRate).toBeUndefined();
      expect(component.data.electricityUse).toBeUndefined();
      expect(calculateEmitSpy).toHaveBeenCalled();
    });

    it('setFuelOptions loads fuel types for the energy source and clears the fuel', () => {
      createComponent(makeData({ energySource: 'Natural Gas', fuelType: 'Natural Gas', totalEmissionOutputRate: 53 }));
      component.data.energySource = 'Petroleum-based fuels';
      component.setFuelOptions();
      expect(component.fuelOptions).toEqual(otherFuels.find(f => f.energySource === 'Petroleum-based fuels').fuelTypes);
      expect(component.data.fuelType).toBeUndefined();
      expect(component.data.totalEmissionOutputRate).toBeUndefined();
    });

    it('setFuel uses the fuel output rate directly for Imperial settings', () => {
      createComponent(makeData({ energySource: 'Natural Gas', fuelType: 'Natural Gas' }));
      calculateEmitSpy.calls.reset();
      component.setFuel();
      expect(component.data.totalEmissionOutputRate).toBe(53.06);
      expect(convertSpy.convertInvertedEnergy).not.toHaveBeenCalled();
      expect(calculateEmitSpy).toHaveBeenCalled();
    });

    it('setFuel converts the output rate to GJ for Metric settings', () => {
      createComponent(makeData({ energySource: 'Natural Gas', fuelType: 'Natural Gas' }), makeSettings({ unitsOfMeasure: 'Metric' }));
      component.setFuel();
      expect(convertSpy.convertInvertedEnergy).toHaveBeenCalledWith(53.06, 'MMBtu', 'GJ');
      expect(component.data.totalEmissionOutputRate).toBe(50.291);
    });

    it('setRegion loads subregions and clears the subregion selection', () => {
      createComponent(makeData({ energyType: 'electricity', eGridSubregion: 'x', totalEmissionOutputRate: 1 }));
      component.data.eGridRegion = 'ASCC';
      component.setRegion();
      expect(component.subregions.length).toBe(2);
      expect(component.data.eGridSubregion).toBeUndefined();
      expect(component.data.totalEmissionOutputRate).toBeUndefined();
    });

    it('setSubRegion sets the output rate from the chosen subregion', () => {
      createComponent(makeData({ energyType: 'electricity', eGridRegion: 'ASCC' }));
      component.data.eGridSubregion = 'AKMS: ASCC Miscellaneous';
      component.setSubRegion();
      expect(component.data.totalEmissionOutputRate).toBe(239.0434633);
    });

    it('setZipcode defaults to the first subregion and sets the emissions rate', () => {
      createComponent(makeData({ energyType: 'electricity', zipcode: '11111' }));
      calculateEmitSpy.calls.reset();
      component.setZipcode();
      expect(component.zipCodeSubRegionData).toEqual(['SRTV', 'SRMW']);
      expect(component.hasValidSubRegion).toBeTrue();
      expect(component.data.eGridSubregion).toBe('SRTV');
      expect(eGridSpy.findEGRIDCO2Emissions).toHaveBeenCalledWith('SRTV');
      expect(component.data.totalEmissionOutputRate).toBe(400);
      expect(calculateEmitSpy).toHaveBeenCalled();
    });

    it('setZipcode clears the subregion for an unknown zip', () => {
      createComponent(makeData({ energyType: 'electricity', zipcode: '99999', eGridSubregion: 'SRTV' }));
      component.setZipcode();
      expect(component.zipCodeSubRegionData).toEqual([]);
      expect(component.data.eGridSubregion).toBeUndefined();
    });

    it('focusField emits the field name', () => {
      createComponent(makeData());
      const changeFieldSpy = spyOn(component.emitChangeField, 'emit');
      component.focusField('zipcode');
      expect(changeFieldSpy).toHaveBeenCalledWith('zipcode');
    });
  });
});
