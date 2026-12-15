export interface SectionMetadata {
  id: string;
  short: string;
  name: string;
  weight: number;
}

export const OFFICIAL_EXAM_GUIDE_PDF_URL =
  'https://services.google.com/fh/files/misc/professional_machine_learning_engineer_exam_guide_english.pdf';

export const BLUEPRINT_SECTIONS: SectionMetadata[] = [
  { id: '1', short: '1 Low-Code', name: 'Architecting low-code AI solutions', weight: 13 },
  { id: '2', short: '2 Data/Feat', name: 'Collaborating within and across teams to manage data and models', weight: 16 },
  { id: '3', short: '3 Training', name: 'Scaling prototypes into ML models', weight: 21 },
  { id: '4', short: '4 Serving', name: 'Serving and scaling models', weight: 20 },
  { id: '5', short: '5 MLOps', name: 'Automating and orchestrating ML pipelines', weight: 18 },
  { id: '6', short: '6 Monitor', name: 'Monitoring AI solutions', weight: 13 },
];

const SET_RANGES: Array<[number, number, number]> = [
  [1, 50, 1],
  [51, 60, 2],
  [61, 70, 3],
  [71, 120, 4],
  [121, 170, 5],
  [171, 220, 6],
  [221, 270, 7],
  [271, 320, 8],
  [321, 370, 9],
  [371, 420, 10],
  [421, 477, 11],
  [478, 522, 12],
  [523, 567, 13],
  [568, 612, 14],
  [613, 657, 15],
  [658, 702, 16],
  [703, 747, 17],
  [748, 807, 18],
  [808, 906, 19],
  [907, 926, 20],
  [927, 999, 21],
];

export function extractQuestionNumber(id: string): number | null {
  const m = id.match(/(\d+)$/);
  return m ? parseInt(m[1], 10) : null;
}

export function getQuestionSectionNumber(q: { domain: string }): string | null {
  const m = q.domain.match(/Section\s+([1-6])\b/i);
  return m ? m[1] : null;
}

export function getQuestionSetNumber(q: { id: string; setNumber?: number | null }): number | null {
  if (typeof q.setNumber === 'number' && Number.isFinite(q.setNumber)) {
    return q.setNumber;
  }
  const num = extractQuestionNumber(q.id);
  if (num === null) return null;
  for (const [lo, hi, setNum] of SET_RANGES) {
    if (num >= lo && num <= hi) return setNum;
  }
  return null;
}

export function isOfficialSampleQuestion(q: { id: string; isOfficialSample?: boolean }): boolean {
  if (typeof q.isOfficialSample === 'boolean') return q.isOfficialSample;
  const num = extractQuestionNumber(q.id);
  return num !== null && num >= 61 && num <= 68;
}
