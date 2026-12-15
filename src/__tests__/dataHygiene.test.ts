import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const repoRoot = path.resolve(__dirname, '../..');

const read = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), 'utf-8');

const DASHES = /[\u2014\u2013]/;

const AUDITED_FILES = [
  'src/data/services.json',
  'src/data/wafData.ts',
  'public/data/details/bigquery-ml.json',
  'public/data/details/vertex-ai-model-monitoring.json',
  'public/data/details/ai-commerce-search.json',
  'public/data/details/ray-on-gemini-enterprise.json',
];

const detailsDir = path.join(repoRoot, 'public/data/details');
const DETAIL_FILES = fs
  .readdirSync(detailsDir)
  .filter((name) => name.endsWith('.json'))
  .map((name) => path.join('public/data/details', name));

function collectCodeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectCodeFiles(abs));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      out.push(path.relative(repoRoot, abs));
    }
  }
  return out;
}

const CODE_DASH_SCAN_FILES = [
  'index.html',
  'README.md',
  ...collectCodeFiles(path.join(repoRoot, 'src')),
];

const DASH_SCAN_FILES = [
  'src/data/services.json',
  'src/data/wafData.ts',
  'src/data/questions.json',
  'src/utils/spacedRepetition.ts',
  ...DETAIL_FILES,
];

const dashOffenders = (relativePath: string) =>
  read(relativePath)
    .split('\n')
    .map((line, index) => ({ line: index + 1, text: line }))
    .filter(({ text }) => DASHES.test(text));

describe('static data hygiene', () => {
  it('uses no em-dashes and no en-dashes in audited data files', () => {
    for (const file of AUDITED_FILES) {
      expect(dashOffenders(file), `${file} must not contain em-dashes or en-dashes`).toEqual([]);
    }
  });

  it('uses no em-dashes and no en-dashes across questions.json and every service detail sheet', () => {
    expect(DETAIL_FILES.length).toBeGreaterThanOrEqual(200);
    for (const file of DASH_SCAN_FILES) {
      expect(dashOffenders(file), `${file} must not contain em-dashes or en-dashes`).toEqual([]);
    }
  });

  it('uses no em-dashes and no en-dashes in any source, style, html, or test file', () => {
    for (const file of CODE_DASH_SCAN_FILES) {
      expect(dashOffenders(file), `${file} must not contain em-dashes or en-dashes`).toEqual([]);
    }
  });

  it('ships only the 8 original sample questions with unique IDs and no caseStudy field', () => {
    const questions = JSON.parse(read('src/data/questions.json')) as Array<{
      id: string;
      originalId: string;
      setNumber: number | null;
      caseStudy?: unknown;
    }>;
    expect(questions).toHaveLength(8);
    const ids = new Set(questions.map((q) => q.id));
    expect(ids.size).toBe(8);
    expect(questions.every((q) => /^sample-\d{3}$/.test(q.originalId))).toBe(true);
    expect(questions.every((q) => !('caseStudy' in q))).toBe(true);
  });

  it('contains zero (formerly ...), (previously ...), or Llama references and includes DeepSeek-V3.2 in core data files', () => {
    const targets = [
      'src/data/questions.json',
      'src/data/services.json',
      'src/data/wafData.ts',
      ...DETAIL_FILES,
    ];
    for (const file of targets) {
      const text = read(file);
      expect(text, `${file} has (formerly`).not.toMatch(/\(formerly/i);
      expect(text, `${file} has (previously`).not.toMatch(/\(previously/i);
      expect(text, `${file} has llama`).not.toMatch(/\bllama\b/i);
    }

    for (const file of [
      'src/data/wafData.ts',
      'public/data/details/model-garden.json',
    ]) {
      const matches = read(file).match(/DeepSeek-V3\.2/g) || [];
      expect(matches.length, `${file} must reference DeepSeek-V3.2`).toBeGreaterThanOrEqual(1);
    }
  });

  it('contains zero personal, Obsidian, or internal hostname strings in public repo files', () => {
    const componentsDir = path.join(repoRoot, 'src/components');
    const componentFiles = fs
      .readdirSync(componentsDir)
      .filter((name) => name.endsWith('.tsx'))
      .map((name) => path.join('src/components', name));

    const publicFiles = [
      ...componentFiles,
      'src/main.tsx',
      'convex/schema.ts',
      'convex/pmleSync.ts',
      'nginx/security-headers.conf',
      'Dockerfile',
      '.env.example',
      'README.md',
    ];

    expect(componentFiles.length).toBeGreaterThan(0);
    const forbidden = [
      'Obsidian',
      'PCA & AI-102',
      '2026-12-02',
      'convex.azril.io',
      'coolify.azril.io',
      'rosnadia',
      'usmlzhy4bjnfqxfrahfy4ivo',
      '/Users/azril',
      '/home/azril',
      'gcp-pmle-study-vault',
    ];
    for (const file of publicFiles) {
      const text = read(file);
      for (const term of forbidden) {
        expect(text, `${file} must not contain ${term}`).not.toContain(term);
      }
    }
  });

  it('documents the current BigQuery ML Beam and Gemini endpoints', () => {
    const details = read('public/data/details/bigquery-ml.json');
    expect(details).toContain('Apache Beam RunInference (apache_beam.ml.inference.RunInference)');
    expect(details).not.toContain('tfx_bsl.public.beam.RunInference');
    expect(details).toContain("ENDPOINT = 'gemini-2.5-flash'");
    expect(details).not.toContain('gemini-2.0-flash-001');
  });

  it('documents Agent Platform Pipelines and Model Monitoring v2 in the model monitoring sheet', () => {
    const details = read('public/data/details/vertex-ai-model-monitoring.json');
    expect(details).toContain('Agent Platform Pipelines');
    expect(details).toMatch(/Model Monitoring v2/);
    expect(details).toMatch(/Model Registry/);
  });

  it('clarifies the commerce search naming and uses current Ray machine types', () => {
    expect(read('public/data/details/ai-commerce-search.json')).toContain('Agent Search for commerce');
    const ray = read('public/data/details/ray-on-gemini-enterprise.json');
    expect(ray).toContain('n2-standard-16');
    expect(ray).not.toContain('n1-standard-16');
  });
});
