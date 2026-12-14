import { Assessment } from '../../shared/models/assessment';
import { PHAST as SharedPHAST } from '../../shared/models/phast/phast';
import { Settings } from '../../shared/models/settings';
import { PHAST } from '../models/phast';
import { LegacyModification } from '../models/modification';
import { toLegacyJustifiAssessment } from './legacy-justifi-assessment.util';
import { migrateLegacyPhast } from './legacy-phast-migration.util';
import { scenarioSettingsFor } from './scenario-settings.util';

/**
 * The legacy module reads each modification's full `phast` copy and calculates it with the baseline's energy source.
 * This module keeps the copy current on every save; a modification it saved before doing so has a stale copy and no fingerprint.
 * @param phast Process Heating assessment as saved by either module, never a converted copy
 * @returns whether the legacy module can open the assessment
 */
export function canOpenInLegacyPhast(phast: SharedPHAST): boolean {
  const modifications = (phast?.modifications ?? []) as unknown as LegacyModification[];
  return modifications.every(modification => modification.phast
    && !modification.energySource
    && (!modification.scenarioOverrides || !!modification.legacyCopyFingerprint));
}

export type PhastModuleChoice = 'phast' | 'process-heating';

/** The module new Process Heating assessments, and assessments without a remembered choice, open in. Set to `'phast'` to make Classic View the default again. */
export const PROCESS_HEATING_DEFAULT_MODULE: PhastModuleChoice = 'process-heating';

/** Last day the legacy module (Classic View) is offered, as both modules' notices state it. */
export const CLASSIC_VIEW_AVAILABLE_UNTIL = 'March 1, 2027';

/**
 * Both modules keep each other's copy of an assessment current, so either can open it unless the legacy module can't.
 * @param phast Process Heating assessment as saved by either module, never a converted copy
 * @param override module the user picked, if any
 * @param defaultModule module to open when the user picked none
 * @returns the module to open the assessment in
 */
export function phastModuleFor(phast: SharedPHAST, override?: PhastModuleChoice, defaultModule = PROCESS_HEATING_DEFAULT_MODULE): PhastModuleChoice {
  if (!canOpenInLegacyPhast(phast)) {
    return 'process-heating';
  }
  return override ?? defaultModule;
}

/**
 * Code outside this module (dashboard, rollup, JUSTIFI export, Treasure Hunt) calculates from each modification's
 * full `phast` clone. That clone keeps Auxiliary Power and hidden-tab losses, and one saved here before clones were
 * kept current is stale, so every modification is rebuilt from its `scenarioOverrides`. Modifications are migrated
 * first, which takes in never-opened legacy modifications and legacy edits to a copy written here.
 *
 * A modification on a different energy source than the baseline keeps its `energySource`, which consumers apply to
 * calculate it with its own settings, and its `exportWithoutResults` flag, which the JUSTIFI exporter still needs.
 * @param assessment Process Heating assessment as saved by either module
 * @param settings the assessment's settings
 * @returns a copy in the legacy shape; the input is not mutated
 */
export function toLegacyPhastAssessment(assessment: Assessment, settings: Settings): Assessment {
  const phast = migrateLegacyPhast(assessment.phast as unknown as PHAST, settings.unitsOfMeasure);
  return toLegacyJustifiAssessment(
    { ...assessment, phast: phast as unknown as SharedPHAST },
    !!phast.setupDone,
    scenario => scenarioSettingsFor(settings, phast, scenario)
  );
}
