import { describe, it, expect } from 'vitest';
import { parseCardHtml } from '../utils/parseCardHtml';
import questionsRaw from '../data/questions.json';

interface RawQuestion {
  id: string;
  type: string;
  source?: string;
  cardHTML: string;
}

const questions = questionsRaw as RawQuestion[];

describe('parseCardHtml', () => {
  it('parses every sample card in questions.json cleanly with zero failures and no inline styles', () => {
    expect(questions).toHaveLength(8);

    for (const q of questions) {
      const parsed = parseCardHtml(q.cardHTML, q.type);

      expect(parsed.stemHtml.length, `${q.id} stemHtml`).toBeGreaterThan(10);
      expect(parsed.stemText.length, `${q.id} stemText`).toBeGreaterThan(10);
      expect(parsed.options.length, `${q.id} options count`).toBeGreaterThanOrEqual(4);
      expect(parsed.correctAnswers.length, `${q.id} correctAnswers`).toBeGreaterThanOrEqual(1);
      expect(parsed.explanationHtml.length, `${q.id} explanationHtml`).toBeGreaterThan(10);

      for (const opt of parsed.options) {
        expect(opt.letter, `${q.id} option letter`).toMatch(/^[A-F]$/);
        expect(opt.html.length, `${q.id} option ${opt.letter} html`).toBeGreaterThan(0);
        expect(opt.text.length, `${q.id} option ${opt.letter} text`).toBeGreaterThan(0);
        expect(opt.html, `${q.id} option ${opt.letter} inline style`).not.toMatch(/\bstyle\s*=/i);
      }

      for (const ans of parsed.correctAnswers) {
        expect(
          parsed.options.some((o) => o.letter === ans),
          `${q.id} answer ${ans} missing from parsed options`,
        ).toBe(true);
      }

      const expectedMulti = q.type.toUpperCase().includes('SELECT') || parsed.correctAnswers.length > 1;
      expect(parsed.isMultiSelect, `${q.id} isMultiSelect`).toBe(expectedMulti);

      expect(parsed.stemHtml, `${q.id} stemHtml inline style`).not.toMatch(/\bstyle\s*=/i);
      expect(parsed.explanationHtml, `${q.id} explanationHtml inline style`).not.toMatch(/\bstyle\s*=/i);

      if (q.source) {
        expect(parsed.referenceUrl, `${q.id} referenceUrl`).toMatch(/^https?:\/\//);
      }
    }
  }, 15_000);

  it('memoizes repeated parseCardHtml calls for the same cardHTML', () => {
    const first = parseCardHtml(questions[0].cardHTML, questions[0].type);
    const second = parseCardHtml(questions[0].cardHTML, questions[0].type);
    expect(second).toBe(first);
  });

  it('extracts multi-select answers and options accurately', () => {
    const multiCardHtml = `
      <div class="exam-card" id="sample-multi" style="color: #fff;">
        <div><strong>SAMPLE.</strong> Select two Cloud Storage classes for archival data.</div>
        <div>
          <label class="option-label"><input type="checkbox" name="qm" value="A" onclick="checkMulti(this, 'qm', 'BC')"><strong>A.</strong> Standard</label>
          <label class="option-label"><input type="checkbox" name="qm" value="B" onclick="checkMulti(this, 'qm', 'BC')"><strong>B.</strong> Coldline</label>
          <label class="option-label"><input type="checkbox" name="qm" value="C" onclick="checkMulti(this, 'qm', 'BC')"><strong>C.</strong> Archive</label>
          <label class="option-label"><input type="checkbox" name="qm" value="D" onclick="checkMulti(this, 'qm', 'BC')"><strong>D.</strong> Regional</label>
        </div>
        <details class="solution-details">
          <summary class="solution-summary">Show solution</summary>
          <div class="solution-content">
            <div class="answer-badge">
              <strong>Correct Answer</strong>
              <div>B, C</div>
            </div>
            <div>Coldline and Archive target infrequent and long-term archival workloads.</div>
          </div>
        </details>
      </div>
    `;
    const parsed = parseCardHtml(multiCardHtml, 'MULTIPLE SELECT');
    expect(parsed.isMultiSelect).toBe(true);
    expect(parsed.correctAnswers).toEqual(['B', 'C']);
    expect(parsed.options).toHaveLength(4);
  });

  it('formats inline numbered steps into .option-steps and .explanation-steps without inline styles', () => {
    const numberedHtml = `
      <div class="exam-card" id="sample-numbered" style="background: #1a1b26;">
        <div><strong>SAMPLE.</strong> Which workflow sets up scheduled feature ingestion?</div>
        <div>
          <label class="option-label"><input type="radio" name="qn" value="A" onclick="checkMcq(this, 'qn', 'A')"><strong>A.</strong> 1. Create a BigQuery table. 2. Register the source in Feature Store. 3. Run batch sync.</label>
          <label class="option-label"><input type="radio" name="qn" value="B" onclick="checkMcq(this, 'qn', 'A')"><strong>B.</strong> 1. Export CSV to local disk. 2. Upload manually each hour. 3. Restart the endpoint.</label>
          <label class="option-label"><input type="radio" name="qn" value="C" onclick="checkMcq(this, 'qn', 'A')"><strong>C.</strong> 1. Enable Cloud Vision. 2. Deploy Cloud Run. 3. Configure Pub/Sub.</label>
          <label class="option-label"><input type="radio" name="qn" value="D" onclick="checkMcq(this, 'qn', 'A')"><strong>D.</strong> 1. Use Cloud Scheduler. 2. Trigger Dataflow. 3. Write to Bigtable.</label>
        </div>
        <details class="solution-details">
          <summary class="solution-summary">Show solution</summary>
          <div class="solution-content">
            <div class="answer-badge">
              <strong>Correct Answer</strong>
              <div>A</div>
            </div>
            <div>The correct answer is <strong>A. 1. Feature Store syncs directly from BigQuery. 2. Managed schedules avoid manual uploads.</strong></div>
          </div>
        </details>
      </div>
    `;
    const parsed = parseCardHtml(numberedHtml, 'MULTIPLE CHOICE');
    expect(parsed.options[0].html).toContain('class="option-steps"');
    expect(parsed.options[0].html.match(/class="option-step"/g)).toHaveLength(3);
    expect(parsed.options[0].html).not.toMatch(/\bstyle\s*=/i);
    expect(parsed.explanationHtml).toContain('class="option-steps explanation-steps"');
    expect(parsed.explanationHtml).not.toMatch(/\bstyle\s*=/i);
  });
});
