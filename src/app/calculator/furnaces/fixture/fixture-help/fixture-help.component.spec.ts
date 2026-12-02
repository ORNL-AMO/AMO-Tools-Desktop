import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FixtureHelpComponent } from './fixture-help.component';
import { FixtureService } from '../fixture.service';
import { Settings } from '../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

const FIELD_HEADINGS: Array<[field: string, heading: string]> = [
  ['operationHours', 'Annual Operating Hours'],
  ['fuelCost', 'Fuel Cost'],
  ['energySourceType', 'Energy Source'],
  ['materialName', 'Material Name'],
  ['specificHeat', 'Average Specific Heat of Material'],
  ['feedRate', 'Fixture Feed Rate'],
  ['initialTemp', 'Inlet Temperature'],
  ['finalTemp', 'Outlet Temperature'],
  ['correctionFactor', 'Correction Factor'],
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('FixtureHelpComponent', () => {
  let component: FixtureHelpComponent;
  let fixture: ComponentFixture<FixtureHelpComponent>;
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
    currentField = new BehaviorSubject<string>('default');
    const fixtureServiceMock: Partial<FixtureService> = { currentField };

    await TestBed.configureTestingModule({
      declarations: [FixtureHelpComponent],
      providers: [{ provide: FixtureService, useValue: fixtureServiceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(FixtureHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('creates the component', () => {
      expect(component).toBeTruthy();
    });

    it('reads the current field from the service', () => {
      expect(component.currentField).toBe('default');
    });

    it('shows no field help for an unrelated field', () => {
      expect(fieldHeadings()).toEqual([]);
    });

    it('always shows the calculation docs link', () => {
      expect(query('a[target="_blank"]').getAttribute('href')).toContain('group__fixture__heat__loss__calculator');
    });
  });

  describe('savings suggestions toggle', () => {
    it('starts collapsed', () => {
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
      expect(fixture.nativeElement.textContent).not.toContain('Review design of fixtures');
    });

    it('expands and collapses when the label is clicked', () => {
      const label: HTMLElement = query('label');
      label.click();
      fixture.detectChanges();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-right')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Review design of fixtures');

      label.click();
      fixture.detectChanges();
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(fixture.nativeElement.textContent).not.toContain('Review design of fixtures');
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

    it('shows the database note only for specific heat', () => {
      currentField.next('specificHeat');
      fixture.detectChanges();
      expect(query('.alert-info')).not.toBeNull();

      currentField.next('feedRate');
      fixture.detectChanges();
      expect(query('.alert-info')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops following the current field', () => {
      fixture.destroy();
      currentField.next('feedRate');
      expect(component.currentField).toBe('default');
    });
  });
});
