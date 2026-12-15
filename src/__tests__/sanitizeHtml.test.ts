import { describe, it, expect } from 'vitest';
import { sanitizeQuestionHtml } from '../utils/sanitizeHtml';
import { parseCardHtml } from '../utils/parseCardHtml';

describe('sanitizeQuestionHtml', () => {
  it('removes dangerous tags, event handlers, inline styles, and data attributes', () => {
    const dirty =
      '<div class="stem" data-secret="x" style="color:red" onclick="alert(1)">' +
      '<p>Hello <strong>world</strong></p>' +
      '<script>alert("xss")</script>' +
      '<iframe src="https://evil.example"></iframe>' +
      '<img src="x" onerror="alert(2)" />' +
      '<svg onload="alert(3)"></svg>' +
      '</div>';

    const clean = sanitizeQuestionHtml(dirty);
    expect(clean).toContain('<div class="stem">');
    expect(clean).toContain('<p>Hello <strong>world</strong></p>');
    expect(clean).not.toMatch(/<script/i);
    expect(clean).not.toMatch(/<iframe/i);
    expect(clean).not.toMatch(/<img/i);
    expect(clean).not.toMatch(/<svg/i);
    expect(clean).not.toMatch(/onclick/i);
    expect(clean).not.toMatch(/onerror/i);
    expect(clean).not.toMatch(/onload/i);
    expect(clean).not.toMatch(/data-secret/i);
    expect(clean).not.toMatch(/\bstyle=/i);
  });

  it('allows safe formatting tags and forces target="_blank" rel="noopener noreferrer" on links', () => {
    const dirty =
      '<p>Use <a href="https://cloud.google.com/vertex-ai" target="_self" rel="opener">Vertex AI</a> ' +
      'with <code>RunInference</code> and <sup>1</sup>.</p>' +
      '<table><thead><tr><th>Col</th></tr></thead><tbody><tr><td>Val</td></tr></tbody></table>';

    const clean = sanitizeQuestionHtml(dirty);
    const doc = new DOMParser().parseFromString(clean, 'text/html');
    const anchor = doc.querySelector('a');
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('href')).toBe('https://cloud.google.com/vertex-ai');
    expect(anchor?.getAttribute('target')).toBe('_blank');
    expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(doc.querySelector('code')?.textContent).toBe('RunInference');
    expect(doc.querySelector('table td')?.textContent).toBe('Val');
  });

  it('strips javascript: and data: URIs from anchor hrefs', () => {
    const dirty =
      '<p><a href="javascript:alert(1)">Bad1</a> <a href="data:text/html,<script>alert(1)</script>">Bad2</a></p>';
    const clean = sanitizeQuestionHtml(dirty);
    expect(clean).not.toMatch(/javascript:/i);
    expect(clean).not.toMatch(/data:/i);
  });

  it('sanitizes stemHtml, option html, and explanationHtml inside parseCardHtml', () => {
    const maliciousCard = `
      <div class="exam-card">
        <div class="question-text">Pick one.<script>alert("stem")</script><img src="x" onerror="alert(1)"></div>
        <label class="option-label">
          <input type="radio" value="A" onclick="checkMcq(this,'q1','A')" />
          <strong>A.</strong> Option A <span onclick="alert(2)" data-x="1">safe</span>
        </label>
        <label class="option-label">
          <input type="radio" value="B" />
          <strong>B.</strong> Option B <a href="javascript:alert(3)">click</a>
        </label>
        <label class="option-label"><input type="radio" value="C" /><strong>C.</strong> Option C</label>
        <label class="option-label"><input type="radio" value="D" /><strong>D.</strong> Option D</label>
        <div class="solution-details">
          <div class="solution-content">
            Because <a href="https://cloud.google.com/ml">docs</a>.<iframe src="https://evil.test"></iframe>
          </div>
        </div>
      </div>
    `;

    const parsed = parseCardHtml(maliciousCard, 'MULTIPLE CHOICE');
    expect(parsed.stemHtml).toContain('Pick one.');
    expect(parsed.stemHtml).not.toMatch(/<script|<img|onerror/i);
    expect(parsed.options[0].html).not.toMatch(/onclick|data-x/i);
    expect(parsed.options[1].html).not.toMatch(/javascript:/i);
    expect(parsed.explanationHtml).not.toMatch(/<iframe/i);
    expect(parsed.explanationHtml).toContain('target="_blank"');
    expect(parsed.explanationHtml).toContain('rel="noopener noreferrer"');
  });
});
