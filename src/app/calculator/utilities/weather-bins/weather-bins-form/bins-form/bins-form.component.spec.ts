import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { BinsFormComponent } from './bins-form.component';
import { WeatherBinCase, WeatherBinsInput, WeatherBinsService } from '../../weather-bins.service';
import { WeatherBinsFormService } from '../weather-bins-form.service';
import { ConvertUnitsService } from '../../../../../shared/convert-units/convert-units.service';
import { CsvImportData } from '../../../../../shared/helper-services/csv-to-json.service';
import { Settings } from '../../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const MOCK_CSV = { meta: { fields: ['Date'] }, data: [] } as unknown as CsvImportData;

function makeBinForm(name: string = 'Dry-bulb (C)'): FormGroup {
  return new FormGroup({
    name: new FormControl(name),
    range: new FormControl(10),
    min: new FormControl(0),
    max: new FormControl(100),
    startingValue: new FormControl(0),
    endValue: new FormControl(100),
  });
}

function makeCase(caseParameterCount: number = 0): WeatherBinCase {
  return {
    caseName: 'Bin',
    field: 'Dry-bulb (C)',
    lowerBound: 0,
    upperBound: 10,
    caseParameters: Array.from({ length: caseParameterCount }, () => ({ field: 'RHum (%)', lowerBound: 0, upperBound: 50 })),
    totalNumberOfDataPoints: 0,
  };
}

function makeInput(cases: WeatherBinCase[] = [], binParameterCount: number = 1): WeatherBinsInput {
  return {
    fileName: 'file.csv',
    startDay: 1,
    startMonth: 0,
    endDay: 31,
    endMonth: 11,
    cases,
    graphType: undefined,
    binParameters: Array.from({ length: binParameterCount }, () => ({ name: 'Dry-bulb (C)', range: 10, startingValue: 0, endValue: 100 })),
    totalDataPoints: 0,
  };
}

describe('BinsFormComponent', () => {
  let component: BinsFormComponent;
  let fixture: ComponentFixture<BinsFormComponent>;
  let weatherBinsService: WeatherBinsService;
  let formServiceSpy: jasmine.SpyObj<WeatherBinsFormService>;
  let updateBinParametersForm: BehaviorSubject<boolean>;
  let forms: FormGroup[];

  const query = (selector: string) => fixture.nativeElement.querySelector(selector);
  const queryAll = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector));

  beforeEach(async () => {
    forms = [makeBinForm()];
    updateBinParametersForm = new BehaviorSubject<boolean>(undefined);
    formServiceSpy = jasmine.createSpyObj(
      'WeatherBinsFormService',
      ['getBinParametersForms', 'addBinParameter', 'setBinParameters', 'getFormValid', 'setParameterMinMax', 'setFormDefaultBounds', 'setValidators'],
      { updateBinParametersForm }
    );
    formServiceSpy.getBinParametersForms.and.callFake(() => forms);
    formServiceSpy.getFormValid.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [BinsFormComponent],
      providers: [
        WeatherBinsService,
        ConvertUnitsService,
        { provide: WeatherBinsFormService, useValue: formServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    weatherBinsService = TestBed.inject(WeatherBinsService);
    spyOn(weatherBinsService, 'save');
    fixture = TestBed.createComponent(BinsFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  });

  function loadCsv(input: WeatherBinsInput = makeInput()) {
    weatherBinsService.inputData.next(input);
    weatherBinsService.importDataFromCsv.next(MOCK_CSV);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('loads imperial parameter options for the settings', () => {
      expect(component.parameterOptions.length).toBe(8);
      expect(component.parameterOptions[0].display).toBe('Dry-bulb Temperature (F)');
    });

    it('assigns input data from the service', () => {
      expect(component.weatherBinsInput).toBe(weatherBinsService.inputData.getValue());
    });

    it('does not build forms when there is no imported CSV data', () => {
      expect(formServiceSpy.getBinParametersForms).not.toHaveBeenCalled();
      expect(component.binParametersForms).toBeUndefined();
    });
  });

  describe('observers', () => {
    it('builds forms from input data and settings when CSV data is imported', () => {
      const input = makeInput();
      loadCsv(input);
      expect(formServiceSpy.getBinParametersForms).toHaveBeenCalledWith(input, MOCK_SETTINGS);
      expect(component.binParametersForms).toBe(forms);
    });

    it('rebuilds forms when updateBinParametersForm emits', () => {
      loadCsv();
      formServiceSpy.getBinParametersForms.calls.reset();
      updateBinParametersForm.next(true);
      expect(formServiceSpy.getBinParametersForms).toHaveBeenCalledTimes(1);
    });

    it('flags an integrated calculator parameter when integratedCalculator emits', () => {
      weatherBinsService.integratedCalculator.next({ binningParameters: ['Dry-bulb (C)'] });
      expect(component.hasIntegratedCalculatorParameter).toBeTrue();
    });
  });

  describe('getIsDisabled', () => {
    it('is disabled for a secondary parameter when there are no cases', () => {
      expect(component.getIsDisabled(1, 0, makeBinForm())).toBeTrue();
    });

    it('is disabled when the form is invalid', () => {
      const form = makeBinForm();
      form.controls.range.setErrors({ required: true });
      expect(component.getIsDisabled(0, 0, form)).toBeTrue();
    });

    it('is enabled for the primary parameter with a valid form', () => {
      expect(component.getIsDisabled(0, 0, makeBinForm())).toBeFalse();
    });
  });

  describe('user actions', () => {
    beforeEach(() => loadCsv(makeInput([makeCase(2), makeCase(2)], 2)));

    it('focusField pushes the field name to the service', () => {
      component.focusField('range');
      expect(weatherBinsService.currentField.getValue()).toBe('range');
    });

    it('addBinParameter delegates to the form service', () => {
      component.addBinParameter();
      expect(formServiceSpy.addBinParameter).toHaveBeenCalledWith(forms, component.weatherBinsInput, MOCK_SETTINGS);
    });

    it('save(0) generates primary bin cases and saves', () => {
      const generated = makeInput([makeCase()]);
      spyOn(weatherBinsService, 'setAutoBinCases').and.returnValue(generated);
      const input = component.weatherBinsInput;
      component.save(0);
      expect(formServiceSpy.setBinParameters).toHaveBeenCalledWith(forms, input);
      expect(weatherBinsService.setAutoBinCases).toHaveBeenCalledWith(input, MOCK_SETTINGS);
      expect(weatherBinsService.save).toHaveBeenCalledWith(generated, MOCK_SETTINGS);
    });

    it('save(1) clears case parameters, generates sub bins and saves', () => {
      const input = component.weatherBinsInput;
      spyOn(weatherBinsService, 'setAutoSubBins').and.callFake(data => data);
      component.save(1);
      expect(input.cases.every(c => c.caseParameters.length === 0)).toBeTrue();
      expect(weatherBinsService.setAutoSubBins).toHaveBeenCalledWith(input);
      expect(weatherBinsService.save).toHaveBeenCalledWith(input, MOCK_SETTINGS);
    });

    it('save does not save when the parameter forms are invalid', () => {
      formServiceSpy.getFormValid.and.returnValue(false);
      component.save(0);
      expect(weatherBinsService.save).not.toHaveBeenCalled();
    });

    it('clearBins(0) removes all cases and saves', () => {
      component.clearBins(0);
      expect(component.weatherBinsInput.cases).toEqual([]);
      expect(weatherBinsService.save).toHaveBeenCalledWith(component.weatherBinsInput, MOCK_SETTINGS);
    });

    it('clearBins(1) empties each case parameter list and saves', () => {
      component.clearBins(1);
      expect(component.weatherBinsInput.cases.length).toBe(2);
      expect(component.weatherBinsInput.cases.every(c => c.caseParameters.length === 0)).toBeTrue();
      expect(weatherBinsService.save).toHaveBeenCalled();
    });

    it('deleteBinParameter removes the parameter, sets graph type, and requests a form rebuild', () => {
      spyOn(weatherBinsService, 'setGraphType').and.callThrough();
      const input = component.weatherBinsInput;
      formServiceSpy.getBinParametersForms.calls.reset();
      component.deleteBinParameter(1);
      expect(input.binParameters.length).toBe(1);
      expect(weatherBinsService.setGraphType).toHaveBeenCalledWith(input);
      expect(weatherBinsService.inputData.getValue()).toBe(input);
      expect(updateBinParametersForm.getValue()).toBeTrue();
      expect(formServiceSpy.getBinParametersForms).toHaveBeenCalled();
    });

    it('changeParameter resets min/max, bounds and validators, then clears bins', () => {
      const form = forms[0];
      component.changeParameter(form, 0);
      expect(formServiceSpy.setParameterMinMax).toHaveBeenCalledWith(form, component.weatherBinsInput, MOCK_SETTINGS);
      expect(formServiceSpy.setFormDefaultBounds).toHaveBeenCalledWith(form, true);
      expect(formServiceSpy.setValidators).toHaveBeenCalledWith(form, true);
      expect(component.weatherBinsInput.cases).toEqual([]);
      expect(weatherBinsService.save).toHaveBeenCalled();
    });
  });

  describe('template visibility', () => {
    it('hides the whole form when no CSV data is imported', () => {
      expect(query('.form-section')).toBeNull();
      expect(query('select#name')).toBeNull();
    });

    it('renders one section per bin parameter form with numbered labels', () => {
      forms = [makeBinForm(), makeBinForm('RHum (%)')];
      loadCsv();
      const sections = queryAll('.form-section');
      expect(sections.length).toBe(2);
      expect(sections[0].querySelector('.group-label').textContent).toContain('Bin Parameter 1');
      expect(sections[1].querySelector('.group-label').textContent).toContain('Bin Parameter 2');
    });

    it('shows the delete icon only for parameters after the first', () => {
      forms = [makeBinForm(), makeBinForm()];
      loadCsv();
      const sections = queryAll('.form-section');
      expect(sections[0].querySelector('.delete')).toBeNull();
      expect(sections[1].querySelector('.delete')).not.toBeNull();
    });

    it('renders one option per parameter option', () => {
      loadCsv();
      const options = queryAll('select#name option');
      expect(options.length).toBe(8);
      expect(options[2].textContent).toContain('Relative Humidity (%)');
    });

    it('shows the add parameter link when there is fewer than two parameters', () => {
      loadCsv();
      expect(query('.click-link.small')).not.toBeNull();
    });

    it('hides the add parameter link when there are two parameters', () => {
      forms = [makeBinForm(), makeBinForm()];
      loadCsv();
      expect(queryAll('a.click-link').length).toBe(0);
    });

    describe('bin detail form vs. generate warning', () => {
      const cases: Array<{ name: string, input: () => WeatherBinsInput, formCount: number, detailIndexes: number[], warningCount: number }> = [
        { name: 'primary parameter with no cases', input: () => makeInput([]), formCount: 1, detailIndexes: [], warningCount: 1 },
        { name: 'primary parameter with cases', input: () => makeInput([makeCase()]), formCount: 1, detailIndexes: [0], warningCount: 0 },
        { name: 'secondary parameter with cases but no case parameters', input: () => makeInput([makeCase(0)], 2), formCount: 2, detailIndexes: [0], warningCount: 1 },
        { name: 'secondary parameter with cases and case parameters', input: () => makeInput([makeCase(2)], 2), formCount: 2, detailIndexes: [0, 1], warningCount: 0 },
        { name: 'secondary parameter with no cases', input: () => makeInput([], 2), formCount: 2, detailIndexes: [], warningCount: 2 },
      ];
      cases.forEach(({ name, input, formCount, detailIndexes, warningCount }) => {
        it(`${name}`, () => {
          forms = Array.from({ length: formCount }, () => makeBinForm());
          loadCsv(input());
          const sections = queryAll('.form-section');
          sections.forEach((section, index) => {
            const hasDetail = section.querySelector('app-bin-detail-form') !== null;
            expect(hasDetail).toBe(detailIndexes.includes(index));
          });
          const warnings = queryAll('.alert.alert-warning').filter(el => el.textContent.includes('You must generate bins for each parameter'));
          expect(warnings.length).toBe(warningCount);
        });
      });
    });

    describe('Generate Bins button', () => {
      const generateButton = () => queryAll('.form-section button').find(b => b.textContent.includes('Generate Bins')) as HTMLButtonElement;

      it('is enabled for a valid primary parameter', () => {
        loadCsv();
        expect(generateButton().disabled).toBeFalse();
      });

      it('is disabled when the form is invalid', () => {
        loadCsv();
        forms[0].controls.range.setErrors({ required: true });
        fixture.detectChanges();
        expect(generateButton().disabled).toBeTrue();
      });
    });

    describe('validation messages', () => {
      const errorSpan = (control: string) =>
        fixture.nativeElement.querySelector(`#${control}`).closest('.input-group').querySelector('.alert-danger');

      beforeEach(() => loadCsv());

      it('hides range errors while the control is pristine', () => {
        forms[0].controls.range.setErrors({ required: true });
        fixture.detectChanges();
        expect(errorSpan('range')).toBeNull();
      });

      it('shows the range required message when dirty and invalid', () => {
        forms[0].controls.range.setErrors({ required: true });
        forms[0].controls.range.markAsDirty();
        fixture.detectChanges();
        const span = errorSpan('range');
        expect(span.textContent).toContain('Value required.');
        expect(span.textContent).not.toContain('Value must be greater than');
      });

      it('shows the range greaterThan message when dirty and invalid', () => {
        forms[0].controls.range.setErrors({ greaterThan: 0 });
        forms[0].controls.range.markAsDirty();
        fixture.detectChanges();
        const span = errorSpan('range');
        expect(span.textContent).toContain('Value must be greater than');
        expect(span.textContent).toContain('0.');
        expect(span.textContent).not.toContain('Value required.');
      });

      ['startingValue', 'endValue'].forEach(control => {
        it(`hides ${control} errors while pristine`, () => {
          forms[0].controls[control].setErrors({ required: true });
          fixture.detectChanges();
          expect(errorSpan(control)).toBeNull();
        });

        const messages: Array<{ errors: any, text: string }> = [
          { errors: { required: true }, text: 'Value required.' },
          { errors: { greaterThan: 5 }, text: 'Value must be greater than' },
          { errors: { lessThan: 50 }, text: 'Value must be less than' },
        ];
        messages.forEach(({ errors, text }) => {
          it(`shows only the ${control} ${Object.keys(errors)[0]} message`, () => {
            forms[0].controls[control].setErrors(errors);
            forms[0].controls[control].markAsDirty();
            fixture.detectChanges();
            const children = Array.from(errorSpan(control).children) as HTMLElement[];
            expect(children.length).toBe(1);
            expect(children[0].textContent).toContain(text);
          });
        });
      });
    });
  });

  describe('bin parameter form tracking', () => {
    it('keeps the remaining form section DOM node and values when the first form is removed', () => {
      forms = [makeBinForm(), makeBinForm('RHum (%)')];
      forms[1].controls.range.setValue(25);
      loadCsv();
      const secondSection = queryAll('.form-section')[1];
      component.binParametersForms.splice(0, 1);
      fixture.detectChanges();
      const sections = queryAll('.form-section');
      expect(sections.length).toBe(1);
      expect(sections[0]).toBe(secondSection);
      expect((sections[0].querySelector('#range') as HTMLInputElement).value).toBe('25');
    });
  });

  describe('destroy', () => {
    it('stops rebuilding forms and tracking input data after destroy', () => {
      loadCsv();
      const input = component.weatherBinsInput;
      formServiceSpy.getBinParametersForms.calls.reset();
      fixture.destroy();
      weatherBinsService.importDataFromCsv.next(MOCK_CSV);
      updateBinParametersForm.next(true);
      weatherBinsService.inputData.next(makeInput());
      expect(formServiceSpy.getBinParametersForms).not.toHaveBeenCalled();
      expect(component.weatherBinsInput).toBe(input);
    });
  });
});
