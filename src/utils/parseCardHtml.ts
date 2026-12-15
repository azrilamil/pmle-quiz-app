import { sanitizeQuestionHtml } from './sanitizeHtml';

export interface ParsedOption {
  letter: string;
  html: string;
  text: string;
}

export interface ParsedCard {
  stemHtml: string;
  stemText: string;
  options: ParsedOption[];
  correctAnswers: string[];
  isMultiSelect: boolean;
  explanationHtml: string;
  referenceUrl: string | null;
}

const MAX_CACHE_SIZE = 2000;
const parsedCache = new Map<string, ParsedCard>();
let sharedInertDoc: Document | null = null;

function getInertDocument(): Document {
  if (!sharedInertDoc && typeof document !== 'undefined' && document.implementation) {
    sharedInertDoc = document.implementation.createHTMLDocument('');
  }
  if (sharedInertDoc) return sharedInertDoc;
  return new DOMParser().parseFromString('', 'text/html');
}

function normalizeText(raw: string | null | undefined): string {
  return (raw || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripInlineAttributes(root: Element): void {
  const elements = [root, ...Array.from(root.querySelectorAll('*'))];
  for (const el of elements) {
    el.removeAttribute('style');
    el.removeAttribute('onclick');
    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
  }
}

function trimEdgeBreaks(html: string): string {
  return html
    .replace(/^(?:\s|<br\s*\/?>)+/i, '')
    .replace(/(?:\s|<br\s*\/?>)+$/i, '')
    .trim();
}

function removeTrailingReferenceBlock(container: Element): void {
  const strongs = Array.from(container.querySelectorAll('strong'));
  for (const strong of strongs) {
    const label = normalizeText(strong.textContent).toLowerCase();
    if (!label.startsWith('authoritative reference')) continue;

    // Remove everything from strong onward inside its parent when it sits at the tail of the explanation.
    let node: ChildNode | null = strong;
    const toRemove: ChildNode[] = [];
    while (node) {
      toRemove.push(node);
      node = node.nextSibling;
    }
    // Also remove preceding <br> or whitespace nodes directly before the reference label.
    let prev: ChildNode | null = strong.previousSibling;
    while (prev) {
      if (
        (prev.nodeType === 3 && !(prev.textContent || '').trim()) ||
        (prev.nodeType === 1 && (prev as Element).tagName === 'BR')
      ) {
        toRemove.push(prev);
        prev = prev.previousSibling;
      } else {
        break;
      }
    }
    for (const target of toRemove) {
      target.parentNode?.removeChild(target);
    }
    break;
  }
}

export interface NumberedStep {
  num: string;
  body: string;
}

/**
 * Split inline sequential numbered steps ("1. ... 2. ...") into step items.
 * Handles missing space after "1." (e.g. "1.Use" in exam-card-491) and skips
 * non-sequential mid-sentence numbers (e.g. "path count of 5. 2. Deploy" in exam-card-343).
 */
export function splitSequentialNumberedSteps(rawHtml: string): NumberedStep[] | null {
  const trimmed = rawHtml.trim();
  const startMatch = trimmed.match(/^1\.(?!\d)\s*/);
  if (!startMatch) return null;

  const contentStart = startMatch[0].length;
  if (contentStart >= trimmed.length) return null;

  const masked = trimmed.replace(/<[^>]*>/g, (tag) => " ".repeat(tag.length));
  const boundaries: { markerStart: number; bodyStart: number; num: string }[] = [];
  const candidateRe = /(\d+)\.(?!\d)\s+/g;
  candidateRe.lastIndex = contentStart;

  let expectedStep = 2;
  let match: RegExpExecArray | null;
  while ((match = candidateRe.exec(masked)) !== null) {
    if (match.index === 0 || !/\s/.test(masked[match.index - 1])) continue;
    const numVal = Number(match[1]);
    if (numVal === expectedStep) {
      boundaries.push({
        markerStart: match.index,
        bodyStart: match.index + match[0].length,
        num: `${expectedStep}.`,
      });
      expectedStep += 1;
    }
  }

  if (boundaries.length === 0) return null;

  const steps: NumberedStep[] = [
    {
      num: "1.",
      body: trimmed.slice(contentStart, boundaries[0].markerStart).trim(),
    },
  ];
  for (let i = 0; i < boundaries.length; i += 1) {
    const endIdx = i + 1 < boundaries.length ? boundaries[i + 1].markerStart : trimmed.length;
    steps.push({
      num: boundaries[i].num,
      body: trimmed.slice(boundaries[i].bodyStart, endIdx).trim(),
    });
  }
  return steps.every((s) => s.body.length > 0) ? steps : null;
}

function renderNumberedStepsHtml(steps: NumberedStep[], extraClass = ""): string {
  const cls = extraClass ? `option-steps ${extraClass}` : "option-steps";
  const items = steps
    .map(
      (s) =>
        `<span class="option-step"><span class="option-step-num">${s.num}</span> <span class="option-step-text">${s.body}</span></span>`,
    )
    .join(" ");
  return `<span class="${cls}">${items}</span>`;
}

function formatExplanationSteps(explNode: Element, doc: Document): void {
  const firstNode = explNode.firstChild;
  if (!firstNode || firstNode.nodeType !== 3) return;
  if (!/^\s*The correct answers?\s+(?:is|are)\s*$/i.test(firstNode.textContent || "")) return;

  let nextEl: ChildNode | null = firstNode.nextSibling;
  while (nextEl && nextEl.nodeType === 3 && !(nextEl.textContent || "").trim()) {
    nextEl = nextEl.nextSibling;
  }
  if (!nextEl || nextEl.nodeType !== 1 || (nextEl as Element).tagName !== "STRONG") return;

  const strong = nextEl as Element;
  const strongMatch = strong.innerHTML.trim().match(/^([A-F])\.\s*(1\..+)$/s);
  if (!strongMatch) return;

  const steps = splitSequentialNumberedSteps(strongMatch[2]);
  if (!steps) return;

  strong.textContent = `${strongMatch[1]}.`;

  let cursor: ChildNode | null = strong.nextSibling;
  if (cursor && cursor.nodeType === 3) {
    const afterDot = (cursor.textContent || "").replace(/^\s*\./, "");
    if (!afterDot.trim()) {
      const toDrop = cursor;
      cursor = cursor.nextSibling;
      toDrop.parentNode?.removeChild(toDrop);
    } else {
      cursor.textContent = afterDot.replace(/^\s+/, "");
    }
  }

  while (
    cursor &&
    ((cursor.nodeType === 1 && (cursor as Element).tagName === "BR") ||
      (cursor.nodeType === 3 && !(cursor.textContent || "").trim()))
  ) {
    const toDrop = cursor;
    cursor = cursor.nextSibling;
    toDrop.parentNode?.removeChild(toDrop);
  }
  if (cursor && cursor.nodeType === 3) {
    cursor.textContent = (cursor.textContent || "").replace(/^\s+/, "");
  }

  const holder = doc.createElement("span");
  holder.innerHTML = renderNumberedStepsHtml(steps, "explanation-steps");
  const stepsEl = holder.firstChild;
  if (stepsEl) {
    explNode.insertBefore(stepsEl, strong.nextSibling);
  }
}

function extractExplanation(
  root: Element,
  doc: Document,
): { explanationHtml: string; referenceUrl: string | null } {
  const solutionContent =
    root.querySelector('.solution-content') ||
    root.querySelector('.solution-details');

  if (!solutionContent) {
    return { explanationHtml: '', referenceUrl: null };
  }

  // Extract reference URL before removing the trailing reference footer.
  const anchors = Array.from(solutionContent.querySelectorAll('a[href]'));
  const rawHref = anchors.length > 0 ? anchors[anchors.length - 1].getAttribute('href') : null;
  const referenceUrl = rawHref && rawHref.trim() ? rawHref.trim() : null;

  // Remove the summary toggle and answer badge (rendered natively by React).
  solutionContent.querySelectorAll('summary, .answer-badge').forEach((el) => el.remove());

  // Locate the inner explanation container if wrapped in "Explanation & Reference:"
  let explNode: Element = solutionContent;
  const divs = Array.from(solutionContent.children).filter((c) => c.tagName === 'DIV');
  if (divs.length === 1) {
    const wrapper = divs[0];
    const firstStrong = wrapper.querySelector('strong');
    const firstStrongText = normalizeText(firstStrong?.textContent).toLowerCase();
    const innerDivs = Array.from(wrapper.children).filter((c) => c.tagName === 'DIV');
    if (firstStrongText.startsWith('explanation') && innerDivs.length === 1) {
      explNode = innerDivs[0];
    } else if (firstStrongText.startsWith('explanation')) {
      firstStrong?.remove();
      explNode = wrapper;
    } else {
      explNode = wrapper;
    }
  }

  removeTrailingReferenceBlock(explNode);
  formatExplanationSteps(explNode, doc);
  const explanationHtml = trimEdgeBreaks(explNode.innerHTML);

  return { explanationHtml, referenceUrl };
}

function parseWithDom(cardHTML: string, typeHint?: string): ParsedCard {
  const doc = getInertDocument();
  const wrapper = doc.createElement('div');
  wrapper.innerHTML = cardHTML;
  const root = wrapper.querySelector('.exam-card') || wrapper;

  // Read metadata needed from input/badge before stripping onclick/style attributes.
  const labelNodes = Array.from(root.querySelectorAll('label.option-label'));
  const fallbackLabels =
    labelNodes.length > 0
      ? labelNodes
      : Array.from(root.querySelectorAll('label')).filter((l) =>
          Boolean(l.querySelector('input[type="radio"], input[type="checkbox"]')),
        );

  let detectedFromOnclick: string[] = [];
  let hasCheckbox = false;
  let hasMultiHandler = false;

  const optionMeta = fallbackLabels.map((label, idx) => {
    const input = label.querySelector('input[type="radio"], input[type="checkbox"]') as HTMLInputElement | null;
    if (input?.getAttribute('type')?.toLowerCase() === 'checkbox') {
      hasCheckbox = true;
    }
    const onclick = input?.getAttribute('onclick') || '';
    const handlerMatch = onclick.match(
      /(checkMcq|checkMulti)\s*\([^,]+,\s*['"][^'"]*['"]\s*,\s*['"]([A-F]+)['"]\s*\)/i,
    );
    if (handlerMatch) {
      if (handlerMatch[1].toLowerCase() === 'checkmulti') {
        hasMultiHandler = true;
      }
      if (detectedFromOnclick.length === 0) {
        detectedFromOnclick = Array.from(new Set(handlerMatch[2].toUpperCase().split('')));
      }
    }
    const letterAttr = (input?.getAttribute('value') || '').trim().toUpperCase();
    const fallbackLetter = 'ABCDEF'[idx] || String.fromCharCode(65 + idx);
    return { label, letterAttr, fallbackLetter };
  });

  // Fallback for correct answers from .answer-badge if onclick was absent
  let correctAnswers = detectedFromOnclick;
  if (correctAnswers.length === 0) {
    const badgeVal = root.querySelector('.answer-badge div')?.textContent || '';
    const letters = badgeVal.toUpperCase().match(/[A-F]/g);
    if (letters) {
      correctAnswers = Array.from(new Set(letters));
    }
  }

  // Strip inline styles/onclick once across the disposable DOM tree.
  stripInlineAttributes(root);

  // Stem extraction: look for .question-text first, otherwise first non-option, non-solution child block.
  let stemEl = root.querySelector('.question-text');
  if (!stemEl) {
    for (const child of Array.from(root.children)) {
      if (
        !child.classList.contains('solution-details') &&
        !child.querySelector('.option-label') &&
        !child.querySelector('input[type="radio"], input[type="checkbox"]')
      ) {
        stemEl = child;
        break;
      }
    }
  }

  const stemHtml = sanitizeQuestionHtml(stemEl ? stemEl.innerHTML.trim() : '');
  const stemText = stemEl ? normalizeText(stemEl.textContent) : '';

  const options: ParsedOption[] = optionMeta.map(({ label, letterAttr, fallbackLetter }) => {
    label.querySelectorAll('input').forEach((inp) => inp.remove());

    const firstStrong = label.querySelector('strong');
    let strongLetter = '';
    if (firstStrong) {
      const strongText = normalizeText(firstStrong.textContent);
      const letterMatch = strongText.match(/^([A-F])\.?$/i);
      if (letterMatch) {
        strongLetter = letterMatch[1].toUpperCase();
        firstStrong.remove();
      }
    }

    let cleanedHtml = label.innerHTML.replace(/^(?:\s|&nbsp;|\u00a0)+/i, '').trim();
    let cleanedText = normalizeText(label.textContent);
    if (!strongLetter) {
      cleanedHtml = cleanedHtml.replace(/^[A-F]\.\s+/i, '').trim();
      cleanedText = cleanedText.replace(/^[A-F]\.\s+/i, '').trim();
    }

    const steps = splitSequentialNumberedSteps(cleanedHtml);
    if (steps) {
      cleanedHtml = renderNumberedStepsHtml(steps);
      label.innerHTML = cleanedHtml;
      cleanedText = normalizeText(label.textContent);
    }

    return {
      letter: letterAttr || strongLetter || fallbackLetter,
      html: sanitizeQuestionHtml(cleanedHtml),
      text: cleanedText,
    };
  });

  const isMultiSelect =
    hasCheckbox ||
    hasMultiHandler ||
    correctAnswers.length > 1 ||
    (typeHint || '').toUpperCase().includes('SELECT');

  const { explanationHtml: rawExplanationHtml, referenceUrl } = extractExplanation(root, doc);
  const explanationHtml = sanitizeQuestionHtml(rawExplanationHtml);

  return {
    stemHtml,
    stemText,
    options,
    correctAnswers,
    isMultiSelect,
    explanationHtml,
    referenceUrl,
  };
}

/**
 * Pure, memoized parser for question.cardHTML.
 * Strips Obsidian dark-mode inline style attributes so Light and Dark themes both stay readable.
 */
export function parseCardHtml(cardHTML: string, typeHint?: string): ParsedCard {
  const cacheKey = `${typeHint || ''}\0${cardHTML}`;
  const cached = parsedCache.get(cacheKey);
  if (cached) return cached;

  const parsed = parseWithDom(cardHTML, typeHint);
  if (parsedCache.size >= MAX_CACHE_SIZE) {
    parsedCache.clear();
  }
  parsedCache.set(cacheKey, parsed);
  return parsed;
}
