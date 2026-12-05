import {
  CrimpLookupResult,
  CrimpSpecificationRecord,
  ManufacturerFittingSpec,
  ManufacturerHoseSpec,
} from '../../types/designer';
import { MANUFACTURER_CRIMP_DATABASE } from '../../data/designerCrimpDb';

function scoreCrimpMatch(
  record: CrimpSpecificationRecord,
  hose: ManufacturerHoseSpec,
  fitting: ManufacturerFittingSpec
): number {
  if (record.dashSize !== hose.dashSize) return -1;

  let score = 0;
  const hoseFam = hose.family.toUpperCase();
  const hoseStd = hose.standard.toUpperCase();
  const recFam = record.hoseFamily.toUpperCase();
  const recStd = record.hoseStandard.toUpperCase();
  const partUpper = fitting.partNumber.toUpperCase();

  // Exact fitting part number listed in validated crimp table
  if (record.fittingPartNumbers.some((p) => p.toUpperCase() === partUpper)) {
    score += 50;
  }

  // Hose manufacturer + family check (never silently mix incompatible manufacturer systems)
  const hoseMfg = hose.manufacturer.toUpperCase();
  const recMfg = record.hoseManufacturer.toUpperCase();
  const mfgOverlap =
    recMfg.includes(hoseMfg) ||
    hoseMfg.includes(recMfg) ||
    (hoseMfg.includes('ALFAGOMMA') && recMfg.includes('ALFAGOMMA')) ||
    (hoseMfg.includes('GATES') && recMfg.includes('GATES')) ||
    (hoseMfg.includes('MANULI') && recMfg.includes('MANULI'));

  if (mfgOverlap) {
    score += 30;
  } else {
    return -1;
  }

  if (
    recFam === hoseFam ||
    hoseFam.includes(recFam.split(' ')[0]) ||
    recFam.includes(hoseFam.split(' ')[0])
  ) {
    score += 40;
  } else if (
    (hoseStd.includes('EN 856') && recStd.includes('EN 856') && hose.family.includes('4SH') && recFam.includes('4SH')) ||
    (hoseStd.includes('SAE 100R13') && recStd.includes('SAE 100R13')) ||
    (hoseStd.includes('SAE 100R15') && recStd.includes('SAE 100R15')) ||
    (hoseStd.includes('SAE 100R2') && recStd.includes('SAE 100R2'))
  ) {
    score += 20;
  } else {
    return -1;
  }

  // Check fitting series alignment
  const fitSeriesUpper = fitting.series.toUpperCase();
  const recSeriesUpper = record.fittingSeries.toUpperCase();
  if (
    fitSeriesUpper.includes('INTERLOCK') && recSeriesUpper.includes('INTERLOCK') ||
    fitSeriesUpper.includes('GLOBALSPIRAL') && recSeriesUpper.includes('GLOBALSPIRAL') ||
    fitSeriesUpper.includes('MEGACRIMP') && recSeriesUpper.includes('MEGACRIMP')
  ) {
    score += 20;
  }

  return score;
}

export function lookupCrimpSpecification(
  hose: ManufacturerHoseSpec,
  fitting: ManufacturerFittingSpec
): CrimpLookupResult {
  // Check hose-to-fitting stem size match first
  const fittingHoseDash = fitting.hoseDashSize || fitting.dashSize;
  if (fittingHoseDash !== hose.dashSize) {
    return {
      verified: false,
      statusMessage: `CRIMP SPECIFICATION NOT VERIFIED – MANUFACTURER DATA REQUIRED. (Fitting stem ${fittingHoseDash} does not match hose bore ${hose.dashSize}.)`,
      hoseManufacturer: hose.manufacturer,
      hoseSeries: `${hose.family} (${hose.partNumber})`,
      hoseIdAndDash: `${hose.idInches} (${hose.dashSize})`,
      fittingManufacturer: fitting.manufacturer,
      fittingSeriesAndPart: `${fitting.series} · ${fitting.partNumber}`,
      fittingConnectionType: `${fitting.threadStandard} ${fitting.gender} ${fitting.geometry}`,
      fittingDashSize: fitting.dashSize,
      ferrulePartNumber: fitting.requiredFerruleSeries || 'UNVERIFIED',
      crimpingMachine: 'UNVERIFIED — Stem/hose bore mismatch',
      dieSet: 'UNVERIFIED',
      crimpDiameterDisplay: 'UNVERIFIED',
      crimpToleranceDisplay: 'UNVERIFIED',
      skiveRequirement: hose.skiveRequirement,
      insertionDepthDisplay: 'UNVERIFIED',
      assemblyInstructions: [
        'Do NOT crimp: selected fitting stem size does not match selected hose internal diameter.',
      ],
      inspectionRequirements: [
        'Engineering intervention required before releasing to workshop.',
      ],
      sourceReference: 'No verified manufacturer crimp table for mismatched stem',
    };
  }

  let bestRecord: CrimpSpecificationRecord | null = null;
  let bestScore = -1;

  for (const record of MANUFACTURER_CRIMP_DATABASE) {
    const s = scoreCrimpMatch(record, hose, fitting);
    if (s > bestScore) {
      bestScore = s;
      bestRecord = record;
    }
  }

  if (!bestRecord || bestScore < 45) {
    return {
      verified: false,
      statusMessage: 'CRIMP SPECIFICATION NOT VERIFIED – MANUFACTURER DATA REQUIRED.',
      hoseManufacturer: hose.manufacturer,
      hoseSeries: `${hose.family} (${hose.partNumber})`,
      hoseIdAndDash: `${hose.idInches} (${hose.dashSize})`,
      fittingManufacturer: fitting.manufacturer,
      fittingSeriesAndPart: `${fitting.series} · ${fitting.partNumber}`,
      fittingConnectionType: `${fitting.threadStandard} ${fitting.gender} ${fitting.geometry}`,
      fittingDashSize: fitting.dashSize,
      ferrulePartNumber: fitting.requiredFerruleSeries || 'UNVERIFIED (Verify Ferrule Chart)',
      crimpingMachine: 'Manufacturer Crimp Chart Required',
      dieSet: 'UNVERIFIED — Do not guess die size',
      crimpDiameterDisplay: 'CRIMP SPECIFICATION NOT VERIFIED',
      crimpToleranceDisplay: 'UNVERIFIED',
      skiveRequirement: hose.skiveRequirement,
      insertionDepthDisplay: 'UNVERIFIED',
      assemblyInstructions: [
        `Obtain official ${hose.manufacturer} ${hose.family} (${hose.dashSize}) × ${fitting.manufacturer} ${fitting.series} crimp chart prior to swaging.`,
        'Never assume different manufacturers’ hose, insert, and ferrule diameters are interchangeable.',
      ],
      inspectionRequirements: [
        'Hold assembly until verified manufacturer crimp diameter and tolerance are attached.',
      ],
      sourceReference: `${hose.sourceReference} — Crimp table entry absent`,
    };
  }

  const minOd = (bestRecord.crimpDiameterMm - bestRecord.toleranceMm).toFixed(2);
  const maxOd = (bestRecord.crimpDiameterMm + bestRecord.toleranceMm).toFixed(2);

  return {
    verified: true,
    statusMessage: `VERIFIED CRIMP DATA (${bestRecord.sourceReference})`,
    hoseManufacturer: hose.manufacturer,
    hoseSeries: `${hose.family} (${hose.partNumber})`,
    hoseIdAndDash: `${hose.idInches} / ${hose.idMm} mm (${hose.dashSize})`,
    fittingManufacturer: bestRecord.fittingManufacturer,
    fittingSeriesAndPart: `${bestRecord.fittingSeries} · ${fitting.partNumber}`,
    fittingConnectionType: `${fitting.threadStandard.replace(/_/g, ' ')} ${fitting.gender} ${fitting.geometry}`,
    fittingDashSize: fitting.dashSize,
    ferrulePartNumber: bestRecord.ferrulePartNumber,
    crimpingMachine: bestRecord.crimpingMachine,
    dieSet: bestRecord.dieSet,
    crimpDiameterDisplay: `${bestRecord.crimpDiameterMm.toFixed(2)} mm (Range: ${minOd}–${maxOd} mm)`,
    crimpToleranceDisplay: `±${bestRecord.toleranceMm.toFixed(2)} mm`,
    skiveRequirement:
      bestRecord.skiveLengthMm !== null
        ? `${bestRecord.skiveRequirement} (Skive ${bestRecord.skiveLengthMm.toFixed(1)} mm)`
        : bestRecord.skiveRequirement,
    insertionDepthDisplay: `${bestRecord.insertionDepthMm.toFixed(1)} mm`,
    assemblyInstructions: bestRecord.assemblyInstructions,
    inspectionRequirements: bestRecord.inspectionRequirements,
    sourceReference: bestRecord.sourceReference,
  };
}
