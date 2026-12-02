import { getNewIdString } from '../../shared/helperFunctions';
import { AuxEquipment, AuxiliaryEquipmentItem } from '../../shared/models/phast/auxEquipment';
import { PHAST } from '../models/phast';
import { AuxiliaryEquipmentMeasurementMethod } from '../models/auxiliary-equipment';
import { HOURS_PER_YEAR } from '../../shared/app-constants';
import { DEFAULT_LINE_FREQUENCY_HZ, DEFAULT_MOTOR_AND_DRIVE_EFFICIENCY_PERCENT } from '../constants/auxiliary-equipment';

/**
 * Legacy "Calculated" equipment is a multimeter reading and "Rated" is nameplate data at a percent of capacity.
 * Rated power is read in the unit legacy labels it with: hp for Imperial, kW for Metric. Legacy itself always
 * calculates it as hp. Legacy duty cycle is dropped: this module assumes 100%.
 * @param equipment legacy auxiliary equipment item
 * @param hoursPerYear annual operating hours to run the item for
 * @param id id to give the item, so a modification's item can keep its baseline counterpart's id
 * @param unitsOfMeasure the assessment's unit system
 * @returns the item in the Electricity Reduction shape
 */
function toAuxiliaryEquipmentItem(equipment: AuxEquipment, hoursPerYear: number, id: string, unitsOfMeasure: string): AuxiliaryEquipmentItem {
  return {
    id,
    name: equipment.name,
    operatingHours: hoursPerYear,
    measurementMethod: equipment.motorPower === 'Rated' ? AuxiliaryEquipmentMeasurementMethod.NAMEPLATE : AuxiliaryEquipmentMeasurementMethod.MULTIMETER,
    multimeterData: {
      numberOfPhases: Number(equipment.motorPhase),
      supplyVoltage: equipment.supplyVoltage,
      averageCurrent: equipment.averageCurrent,
      powerFactor: equipment.powerFactor,
    },
    nameplateData: {
      ratedMotorPower: equipment.totalConnectedPower,
      variableSpeedMotor: false,
      operationalFrequency: undefined,
      lineFrequency: DEFAULT_LINE_FREQUENCY_HZ,
      motorAndDriveEfficiency: DEFAULT_MOTOR_AND_DRIVE_EFFICIENCY_PERCENT,
      loadFactor: equipment.ratedCapacity,
    },
    powerMeterData: { power: undefined },
    otherMethodData: { energy: undefined },
    units: 1,
    userSelectedHP: unitsOfMeasure !== 'Metric',
  };
}

/**
 * Converts legacy `auxEquipment` into `auxiliaryEquipment` when the scenario has not been migrated yet.
 * The legacy field is left in place for the legacy module.
 * @template T PHAST, or undefined for a legacy modification without a phast clone
 * @param phast baseline or legacy modification scenario
 * @param unitsOfMeasure the assessment's unit system
 * @param idSource already migrated baseline items; a modification's item reuses the id at the same position so the two can be compared
 * @returns the scenario with `auxiliaryEquipment` set, or the same object when there is nothing to migrate
 */
export function migrateLegacyAuxEquipment<T extends PHAST | undefined>(phast: T, unitsOfMeasure: string, idSource?: AuxiliaryEquipmentItem[]): T {
  if (!phast?.auxEquipment || phast.auxiliaryEquipment !== undefined) {
    return phast;
  }
  // Full-year default matches the Electricity Reduction calculator.
  const hoursPerYear = phast.operatingHours?.hoursPerYear ?? HOURS_PER_YEAR;
  const auxiliaryEquipment = phast.auxEquipment.map((equipment, index) =>
    toAuxiliaryEquipmentItem(equipment, hoursPerYear, idSource?.[index]?.id ?? getNewIdString(), unitsOfMeasure));
  return { ...phast, auxiliaryEquipment };
}
