import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PumpSystemCurveHelpComponent } from './pump-system-curve-help.component';

const PANEL_DESCRIPTION = 'A system-head curve is a graphical representation';

const FIELD_CASES: Array<{ field: string, text: string }> = [
  { field: 'specificGravity', text: 'Specific Gravity is the ratio of the density of the fluid to water at standard condition.' },
  { field: 'systemLossExponent', text: 'The system loss exponent, or system friction loss exponent' },
  { field: 'pointOneFlowRate', text: 'Point 1 Flow Rate' },
  { field: 'pointOneHead', text: 'Point 1 Head' },
  { field: 'pointTwoFlowRate', text: 'Point 2 Flow Rate' },
  { field: 'pointTwoHead', text: 'Point 2 Head' },
  { field: 'modifiedHead', text: 'Modified Condition: Flow Rate / Head' },
  { field: 'modifiedFlow', text: 'Modified Condition: Flow Rate / Head' },
];

const FIELD_TEXTS = Array.from(new Set(FIELD_CASES.map(fieldCase => fieldCase.text)));

const ALERT_FIELDS: string[] = [];

// Fields with no live help section (some only exist in commented-out HTML).
const HIDDEN_FIELDS: Array<string | undefined> = [undefined, 'default', 'compressibilityFactor', 'modifiedPressure'];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('PumpSystemCurveHelpComponent', () => {
  let component: PumpSystemCurveHelpComponent;
  let fixture: ComponentFixture<PumpSystemCurveHelpComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PumpSystemCurveHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PumpSystemCurveHelpComponent);
    component = fixture.componentInstance;
  });

  function render(currentField: string | undefined): string {
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
    return normalize(fixture.nativeElement.textContent);
  }

  function visibleFieldTexts(pageText: string): string[] {
    return FIELD_TEXTS.filter(text => pageText.includes(text));
  }

  describe('initialization', () => {
    it('creates the component', () => {
      fixture.detectChanges();
      expect(component).toBeTruthy();
    });
  });

  describe('template visibility', () => {
    HIDDEN_FIELDS.forEach(field => {
      it(`renders only the panel description when currentField is '${field}'`, () => {
        const pageText = render(field);
        expect(pageText).toContain(PANEL_DESCRIPTION);
        expect(visibleFieldTexts(pageText)).toEqual([]);
        expect(fixture.nativeElement.querySelector('.alert-warning')).toBeNull();
      });
    });

    FIELD_CASES.forEach(({ field, text }) => {
      it(`renders only the '${field}' help when currentField is '${field}'`, () => {
        const pageText = render(field);
        expect(pageText).toContain(PANEL_DESCRIPTION);
        expect(visibleFieldTexts(pageText)).toEqual([text]);
      });

      const showsAlert = ALERT_FIELDS.includes(field);
      it(`${showsAlert ? 'renders' : 'does not render'} the speed warning when currentField is '${field}'`, () => {
        render(field);
        expect(fixture.nativeElement.querySelectorAll('.alert-warning').length).toBe(showsAlert ? 1 : 0);
      });
    });

    it('replaces the field help when currentField changes', () => {
      const first = FIELD_CASES[0];
      const last = FIELD_CASES[FIELD_CASES.length - 1];
      render(first.field);
      const pageText = render(last.field);
      expect(visibleFieldTexts(pageText)).toEqual([last.text]);
    });
  });
});
