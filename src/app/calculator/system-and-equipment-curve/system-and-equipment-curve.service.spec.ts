import { TestBed } from '@angular/core/testing';
import { UntypedFormBuilder } from '@angular/forms';
import { SystemAndEquipmentCurveService } from './system-and-equipment-curve.service';
import { RegressionEquationsService } from './regression-equations.service';
import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { PumpSystemCurveFormService } from './system-curve/pump-system-curve-form.service';
import { FanSystemCurveFormService } from './system-curve/fan-system-curve-form.service';
import { Settings } from '../../shared/models/settings';

describe('SystemAndEquipmentCurveService', () => {
  let service: SystemAndEquipmentCurveService;
  let pumpFormService: PumpSystemCurveFormService;
  let fanFormService: FanSystemCurveFormService;
  let regressionService: jasmine.SpyObj<RegressionEquationsService>;
  const settings = {} as Settings;

  beforeEach(() => {
    regressionService = jasmine.createSpyObj('RegressionEquationsService', [
      'setPumpSystemCurveRegressionEquation',
      'calculatePumpSystemCurveData',
      'setFanSystemCurveRegressionEquation',
      'calculateFanSystemCurveData',
    ]);
    regressionService.calculatePumpSystemCurveData.and.returnValue([{ x: 1, y: 2, fluidPower: 3 }]);
    regressionService.calculateFanSystemCurveData.and.returnValue([{ x: 1, y: 2, fluidPower: 3 }]);

    TestBed.configureTestingModule({
      providers: [
        SystemAndEquipmentCurveService,
        PumpSystemCurveFormService,
        FanSystemCurveFormService,
        UntypedFormBuilder,
        { provide: ConvertUnitsService, useValue: {} },
        { provide: RegressionEquationsService, useValue: regressionService },
      ],
    });
    service = TestBed.inject(SystemAndEquipmentCurveService);
    pumpFormService = TestBed.inject(PumpSystemCurveFormService);
    fanFormService = TestBed.inject(FanSystemCurveFormService);
    spyOn(service, 'calculateModificationEquipment');
  });

  const cases = [
    {
      equipmentType: 'pump',
      getValid: () => pumpFormService.getPumpSystemCurveExample({ flowMeasurement: 'gpm', distanceMeasurement: 'ft' } as Settings),
      publish: (data: any) => service.pumpSystemCurveData.next(data),
    },
    {
      equipmentType: 'fan',
      getValid: () => fanFormService.getFanSystemCurveExample({ fanFlowRate: 'ft3/min', fanPressureMeasurement: 'inH2o' } as Settings),
      publish: (data: any) => service.fanSystemCurveData.next(data),
    },
  ];

  cases.forEach(c => {
    describe(c.equipmentType, () => {
      it('draws the system curve for valid data', () => {
        c.publish(c.getValid());
        service.calculateSystemCurveRegressionData(c.equipmentType, settings, 100);
        expect(service.systemCurveRegressionData).toEqual([{ x: 1, y: 2, fluidPower: 3 }]);
      });

      [
        { name: 'a negative flow rate', change: (data: any) => data.pointTwoFlowRate = -5 },
        { name: 'a missing value', change: (data: any) => data.pointTwoFlowRate = null },
        { name: 'a loss exponent above 2.5', change: (data: any) => data.systemLossExponent = 3 },
        { name: 'a loss exponent below 1', change: (data: any) => data.systemLossExponent = 0.5 },
      ].forEach(invalid => {
        it(`clears a drawn system curve for ${invalid.name}`, () => {
          c.publish(c.getValid());
          service.calculateSystemCurveRegressionData(c.equipmentType, settings, 100);

          let data = c.getValid();
          invalid.change(data);
          c.publish(data);
          service.calculateSystemCurveRegressionData(c.equipmentType, settings, 100);

          expect(service.systemCurveRegressionData).toBeUndefined();
        });
      });

      it('ignores invalid system curve flow when sizing the graph', () => {
        service.systemCurveCollapsed.next('open');
        let data = c.getValid();
        data.pointTwoFlowRate = 5000;
        data.systemLossExponent = 3;
        c.publish(data);
        expect(service.getMaxFlowRate(c.equipmentType)).toBe(50);
      });
    });
  });
});
