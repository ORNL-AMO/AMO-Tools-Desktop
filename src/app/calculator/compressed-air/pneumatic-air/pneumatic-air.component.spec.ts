import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PneumaticAirComponent } from './pneumatic-air.component';
import { PneumaticAirService } from './pneumatic-air.service';
import { StandaloneService } from '../../standalone.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { PneumaticAirRequirementInput, PneumaticAirRequirementOutput } from '../../../shared/models/standalone';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeInput(cylinderDiameter: number = 6): PneumaticAirRequirementInput {
  return {
    pistonType: 0,
    cylinderDiameter: cylinderDiameter,
    cylinderStroke: 4,
    airPressure: 90,
    cyclesPerMinute: 10
  };
}

function makeOutput(airRequirement: number): PneumaticAirRequirementOutput {
  return {
    volumeAirIntakePiston: 1,
    airRequirementPneumaticCylinder: airRequirement,
    compressionRatio: 7
  };
}

const HELP_SECTIONS: Array<{ field: string, heading: string }> = [
  { field: 'pistonType', heading: 'Piston Type' },
  { field: 'cylinderDiameter', heading: 'Cylinder Diameter' },
  { field: 'cylinderStroke', heading: 'Cylinder Stroke' },
  { field: 'pistonRodDiameter', heading: 'Piston Rod Diameter' },
  { field: 'airPressure', heading: 'Air Pressure' },
  { field: 'cyclesPerMinute', heading: 'Cycles Per Minute' },
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('PneumaticAirComponent', () => {
  let component: PneumaticAirComponent;
  let fixture: ComponentFixture<PneumaticAirComponent>;
  let pneumaticAirServiceSpy: jasmine.SpyObj<PneumaticAirService>;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;

  // The last .my-2 block is the always-visible docs link; field sections precede it.
  function getFieldHeadings(): Array<string> {
    const sections = Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2')).slice(0, -1) as Array<HTMLElement>;
    return sections.map(section => {
      const heading = section.querySelector('h6').cloneNode(true) as HTMLElement;
      heading.querySelectorAll('small').forEach(small => small.remove());
      return normalize(heading.textContent);
    });
  }

  function createComponent(inputs: { [key: string]: any } = { settings: MOCK_SETTINGS }): void {
    fixture = TestBed.createComponent(PneumaticAirComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    pneumaticAirServiceSpy = jasmine.createSpyObj('PneumaticAirService', ['getDefaultData', 'getExampleData', 'convertPneumaticCylinderAirExample']);
    pneumaticAirServiceSpy.inputs = makeInput(6);
    pneumaticAirServiceSpy.getDefaultData.and.returnValue(makeInput(0));
    pneumaticAirServiceSpy.getExampleData.and.returnValue(makeInput(10));
    pneumaticAirServiceSpy.convertPneumaticCylinderAirExample.and.returnValue(makeInput(25));
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['pneumaticAirRequirement']);
    standaloneServiceSpy.pneumaticAirRequirement.and.returnValue(makeOutput(5));
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbServiceMock = { globalSettings: { unitsOfMeasure: 'Metric' } as Settings };

    await TestBed.configureTestingModule({
      declarations: [PneumaticAirComponent],
      providers: [
        { provide: PneumaticAirService, useValue: pneumaticAirServiceSpy },
        { provide: StandaloneService, useValue: standaloneServiceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-pneumatic-air');
    });

    it('loads the saved inputs and calculates them', () => {
      createComponent();
      expect(component.inputs).toEqual(makeInput(6));
      expect(standaloneServiceSpy.pneumaticAirRequirement).toHaveBeenCalledOnceWith(makeInput(6), MOCK_SETTINGS);
      expect(component.outputs).toEqual(makeOutput(5));
    });

    it('falls back to global settings when no settings input is given', () => {
      createComponent({});
      expect(component.settings).toBe(settingsDbServiceMock.globalSettings);
    });
  });

  describe('calculation', () => {
    it('recalculates with new inputs', () => {
      createComponent();
      standaloneServiceSpy.pneumaticAirRequirement.and.returnValue(makeOutput(9));
      component.calculatePneumaticAirRequirement(makeInput(12));
      expect(standaloneServiceSpy.pneumaticAirRequirement).toHaveBeenCalledWith(makeInput(12), MOCK_SETTINGS);
      expect(component.outputs).toEqual(makeOutput(9));
    });
  });

  describe('user actions', () => {
    it('resets to the default data and recalculates', () => {
      createComponent();
      component.btnResetData();
      expect(component.inputs).toEqual(makeInput(0));
      expect(standaloneServiceSpy.pneumaticAirRequirement).toHaveBeenCalledWith(makeInput(0), MOCK_SETTINGS);
    });

    it('generates the converted example and recalculates', () => {
      createComponent();
      component.btnGenerateExample();
      expect(pneumaticAirServiceSpy.convertPneumaticCylinderAirExample).toHaveBeenCalledOnceWith(makeInput(10), MOCK_SETTINGS);
      expect(component.inputs).toEqual(makeInput(25));
      expect(standaloneServiceSpy.pneumaticAirRequirement).toHaveBeenCalledWith(makeInput(25), MOCK_SETTINGS);
    });

    it('sets the small screen tab', () => {
      createComponent();
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('help visibility', () => {
    it('shows no field help by default', () => {
      createComponent();
      expect(getFieldHeadings()).toEqual([]);
    });

    HELP_SECTIONS.forEach(section => {
      it(`shows only the ${section.field} help when that field is focused`, () => {
        createComponent();
        component.setField(section.field);
        fixture.detectChanges();
        expect(getFieldHeadings()).toEqual([section.heading]);
      });
    });

    it('always shows the docs link', () => {
      createComponent();
      expect(fixture.nativeElement.querySelector('.help-info a.click-link')).not.toBeNull();
    });
  });

  describe('destroy', () => {
    it('saves the current inputs back to the service', () => {
      createComponent();
      component.btnResetData();
      fixture.destroy();
      expect(pneumaticAirServiceSpy.inputs).toEqual(makeInput(0));
    });
  });
});
