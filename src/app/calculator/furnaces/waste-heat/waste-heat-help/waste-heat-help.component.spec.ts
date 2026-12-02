import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { WasteHeatHelpComponent } from './waste-heat-help.component';
import { WasteHeatService } from '../waste-heat.service';
import { Settings } from '../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

const FIELD_HEADINGS: Array<[field: string, heading: string]> = [
  ['availableHeat', 'Available Heat'],
  ['oppHours', 'Annual Operating Hours'],
  ['heatInput', 'Heat Input'],
  ['hxEfficiency', 'Proposed Heat Exchanger Effectiveness'],
  ['chillerInTemperature', 'Hot Water Temperature In'],
  ['chillerOutTemperature', 'Hot Water Temperature Out'],
  ['copChiller', 'Chiller COP'],
  ['chillerEfficiency', 'Chiller Efficiency'],
  ['copCompressor', 'Compressor COP'],
  ['cost', 'Electricity Cost'],
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('WasteHeatHelpComponent', () => {
  let component: WasteHeatHelpComponent;
  let fixture: ComponentFixture<WasteHeatHelpComponent>;
  let currentField: BehaviorSubject<string>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function fieldHeadings(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('div.my-2 > h6'))
      .map((heading: HTMLElement) => normalize(heading.childNodes[0].textContent))
      .filter(text => text.length > 0);
  }

  beforeEach(async () => {
    currentField = new BehaviorSubject<string>(undefined);
    const wasteHeatServiceMock: Partial<WasteHeatService> = { currentField };

    await TestBed.configureTestingModule({
      declarations: [WasteHeatHelpComponent],
      providers: [{ provide: WasteHeatService, useValue: wasteHeatServiceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(WasteHeatHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('creates the component', () => {
      expect(component).toBeTruthy();
    });

    it('shows no field help before a field is focused', () => {
      expect(component.currentField).toBeUndefined();
      expect(fieldHeadings()).toEqual([]);
    });

    it('always shows the calculation docs link', () => {
      expect(query('a[target="_blank"]').getAttribute('href')).toContain('group__water__heating__using__exhaust__calculator');
    });
  });

  describe('description toggle', () => {
    it('starts expanded', () => {
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-right')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('This tool is used to calculate energy savings');
    });

    it('collapses and expands when the label is clicked', () => {
      const label: HTMLElement = query('label');
      label.click();
      fixture.detectChanges();
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
      expect(fixture.nativeElement.textContent).not.toContain('This tool is used to calculate energy savings');

      label.click();
      fixture.detectChanges();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('This tool is used to calculate energy savings');
    });
  });

  describe('field help', () => {
    FIELD_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the ${heading} help when the current field is ${field}`, () => {
        currentField.next(field);
        fixture.detectChanges();
        expect(fieldHeadings()).toEqual([heading]);
      });
    });
  });

  describe('destroy', () => {
    it('stops following the current field', () => {
      fixture.destroy();
      currentField.next('cost');
      expect(component.currentField).toBeUndefined();
    });
  });
});
