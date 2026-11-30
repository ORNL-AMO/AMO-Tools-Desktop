import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AirVelocityFormComponent } from './air-velocity-form.component';
import { Settings } from '../../../../shared/models/settings';
import { AirVelocityInput, PipeSizes } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

const PIPES: Array<{ key: keyof PipeSizes, imperial: string, metric: string }> = [
  { key: 'oneHalf', imperial: '1⁄2', metric: '15' },
  { key: 'threeFourths', imperial: '3⁄4', metric: '20' },
  { key: 'one', imperial: '1', metric: '25' },
  { key: 'oneAndOneFourth', imperial: '11⁄4', metric: '32' },
  { key: 'oneAndOneHalf', imperial: '11⁄2', metric: '40' },
  { key: 'two', imperial: '2', metric: '50' },
  { key: 'twoAndOneHalf', imperial: '21⁄2', metric: '65' },
  { key: 'three', imperial: '3', metric: '80' },
  { key: 'threeAndOneHalf', imperial: '31⁄2', metric: '90' },
  { key: 'four', imperial: '4', metric: '100' },
  { key: 'five', imperial: '5', metric: '125' },
  { key: 'six', imperial: '6', metric: '150' },
  { key: 'eight', imperial: '8', metric: '200' },
  { key: 'ten', imperial: '10', metric: '250' },
  { key: 'twelve', imperial: '12', metric: '300' },
  { key: 'fourteen', imperial: '14', metric: '350' },
  { key: 'sixteen', imperial: '16', metric: '400' },
  { key: 'eighteen', imperial: '18', metric: '450' },
  { key: 'twenty', imperial: '20', metric: '500' },
  { key: 'twentyFour', imperial: '24', metric: '600' },
];

const DASH = '— —';

function makeInputs(): AirVelocityInput {
  return { airFlow: 1800, pipePressure: 100, atmosphericPressure: 14.7 };
}

function makeOutputs(fill: (index: number) => number): PipeSizes {
  const outputs = {} as PipeSizes;
  PIPES.forEach((p, i) => outputs[p.key] = fill(i));
  return outputs;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('AirVelocityFormComponent', () => {
  let component: AirVelocityFormComponent;
  let fixture: ComponentFixture<AirVelocityFormComponent>;

  function texts(selector: string, collapse = false): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll(selector))
      .map((el: HTMLElement) => collapse ? el.textContent.replace(/\s+/g, '') : normalize(el.textContent));
  }

  function render(settings: Settings, outputs: PipeSizes, inputs: AirVelocityInput = makeInputs()) {
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('inputs', inputs);
    fixture.componentRef.setInput('outputs', outputs);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AirVelocityFormComponent],
      imports: [FormsModule],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(AirVelocityFormComponent);
    component = fixture.componentInstance;
  });

  describe('input unit labels', () => {
    it('shows imperial units for non-metric settings', () => {
      render(IMPERIAL_SETTINGS, makeOutputs(() => 0));
      expect(texts('.input-group-addon.units')).toEqual(['scfm', 'psig', 'psia']);
    });

    it('shows metric units for metric settings', () => {
      render(METRIC_SETTINGS, makeOutputs(() => 0));
      expect(texts('.input-group-addon.units')).toEqual(['Nm3/min', 'kPag', 'kPaa']);
    });
  });

  describe('pipe size labels', () => {
    it('shows inch headings and sizes for non-metric settings', () => {
      render(IMPERIAL_SETTINGS, makeOutputs(() => 0));
      expect(texts('.col-6 > label.bold')).toEqual(['Pipe Size (in)', 'Pipe Size (in)']);
      expect(texts('.col-6 .form-group > label.bold', true)).toEqual(PIPES.map(p => p.imperial));
    });

    it('shows millimeter headings and sizes for metric settings', () => {
      render(METRIC_SETTINGS, makeOutputs(() => 0));
      expect(texts('.col-6 > label.bold')).toEqual(['Pipe Size (mm)', 'Pipe Size (mm)']);
      expect(texts('.col-6 .form-group > label.bold', true)).toEqual(PIPES.map(p => p.metric));
    });
  });

  describe('pipe velocities', () => {
    it('shows every velocity in ft/s for non-metric settings', () => {
      render(IMPERIAL_SETTINGS, makeOutputs(i => i + 1.234));
      expect(texts('.col-6 .text-center.small')).toEqual(PIPES.map((p, i) => `${(i + 1.234).toFixed(2)} ft/s`));
    });

    it('shows every velocity in m/s for metric settings', () => {
      render(METRIC_SETTINGS, makeOutputs(i => i + 1.234));
      expect(texts('.col-6 .text-center.small')).toEqual(PIPES.map((p, i) => `${(i + 1.234).toFixed(2)} m/s`));
    });

    it('shows dashes for every pipe when no velocity is calculated', () => {
      render(IMPERIAL_SETTINGS, makeOutputs(() => 0));
      expect(texts('.col-6 .text-center.small')).toEqual(PIPES.map(() => DASH));
    });

    PIPES.filter(p => p.key !== 'oneAndOneHalf').forEach(p => {
      it(`shows dashes only for ${p.key} when only it is missing`, () => {
        render(IMPERIAL_SETTINGS, makeOutputs(i => PIPES[i].key === p.key ? 0 : 5));
        const cells = texts('.col-6 .text-center.small');
        PIPES.forEach((pipe, i) => {
          if (p.key === 'one' && pipe.key === 'oneAndOneHalf') {
            return;
          }
          expect(cells[i]).withContext(pipe.key).toBe(pipe.key === p.key ? DASH : '5 ft/s');
        });
      });
    });

    describe('oneAndOneHalf dash keyed on outputs.one', () => {
      function oneAndOneHalfSpans(): Array<string> {
        const index = PIPES.findIndex(p => p.key === 'oneAndOneHalf');
        const cell: HTMLElement = fixture.nativeElement.querySelectorAll('.col-6 .text-center.small')[index];
        return Array.from(cell.querySelectorAll(':scope > span')).map((span: HTMLElement) => normalize(span.textContent));
      }

      it('shows the velocity and dashes when one is missing but oneAndOneHalf is set', () => {
        render(IMPERIAL_SETTINGS, makeOutputs(i => PIPES[i].key === 'one' ? 0 : 5));
        expect(oneAndOneHalfSpans()).toEqual(['5 ft/s', DASH]);
      });

      it('shows nothing when oneAndOneHalf is missing but one is set', () => {
        render(IMPERIAL_SETTINGS, makeOutputs(i => PIPES[i].key === 'oneAndOneHalf' ? 0 : 5));
        expect(oneAndOneHalfSpans()).toEqual([]);
      });
    });

    it('updates the rendered velocities when outputs change', () => {
      render(IMPERIAL_SETTINGS, makeOutputs(() => 0));
      fixture.componentRef.setInput('outputs', makeOutputs(() => 7));
      fixture.detectChanges();
      expect(texts('.col-6 .text-center.small')).toEqual(PIPES.map(() => '7 ft/s'));
    });
  });

  describe('user actions', () => {
    it('emits calculate with the inputs when a field changes', async () => {
      const inputs = makeInputs();
      render(IMPERIAL_SETTINGS, makeOutputs(() => 0), inputs);
      await fixture.whenStable();
      const emitted = jasmine.createSpy('calculate');
      component.calculate.subscribe(emitted);

      const airFlow: HTMLInputElement = fixture.nativeElement.querySelector('#airFlow');
      airFlow.value = '2500';
      airFlow.dispatchEvent(new Event('input'));

      expect(inputs.airFlow).toBe(2500);
      expect(emitted).toHaveBeenCalledWith(inputs);
    });

    ['airFlow', 'pipePressure', 'atmosphericPressure'].forEach(field => {
      it(`emits ${field} on focus`, () => {
        render(IMPERIAL_SETTINGS, makeOutputs(() => 0));
        const emitted = jasmine.createSpy('emitChangeField');
        component.emitChangeField.subscribe(emitted);

        fixture.nativeElement.querySelector(`#${field}`).dispatchEvent(new Event('focus'));

        expect(emitted).toHaveBeenCalledWith(field);
      });
    });
  });
});
