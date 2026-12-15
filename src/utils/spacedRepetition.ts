export interface ReviewData {
  repetition: number;
  interval: number;
  easiness: number;
  nextReviewDate: string; // ISO string
  bookmarked?: boolean;
}

export function calculateSM2(
  quality: number, // 0-5
  repetition: number,
  interval: number,
  easiness: number
): ReviewData {
  // SM-2 algorithm
  let nextEasiness = easiness + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (nextEasiness < 1.3) nextEasiness = 1.3;
  
  let nextRepetition = repetition;
  let nextInterval: number;

  if (quality < 3) {
    nextRepetition = 0;
    nextInterval = 1;
  } else {
    if (repetition === 0) {
      nextInterval = 1;
    } else if (repetition === 1) {
      nextInterval = 6;
    } else {
      nextInterval = Math.round(interval * nextEasiness);
    }
    nextRepetition += 1;
  }

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + nextInterval);

  return {
    repetition: nextRepetition,
    interval: nextInterval,
    easiness: nextEasiness,
    nextReviewDate: nextDate.toISOString(),
  };
}

export function getStoredProgress(): Record<string, ReviewData> {
  const stored = localStorage.getItem('gcp_pmle_quiz_progress');
  if (!stored) return {};
  try {
    const parsed = JSON.parse(stored) as Record<string, ReviewData & { needsObsidianReview?: unknown; contentSnapshot?: unknown }>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    let migrated = false;
    const out: Record<string, ReviewData> = {};
    for (const [id, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry !== 'object') continue;
      const clean: ReviewData = {
        repetition: entry.repetition,
        interval: entry.interval,
        easiness: entry.easiness,
        nextReviewDate: entry.nextReviewDate,
      };
      if (entry.bookmarked === true || entry.needsObsidianReview === true) {
        clean.bookmarked = true;
      }
      if ('needsObsidianReview' in entry || 'contentSnapshot' in entry) {
        migrated = true;
      }
      out[id] = clean;
    }
    if (migrated) {
      try {
        localStorage.setItem('gcp_pmle_quiz_progress', JSON.stringify(out));
      } catch {
        // Storage write unavailable, return migrated copy anyway.
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveProgress(progress: Record<string, ReviewData>) {
  localStorage.setItem('gcp_pmle_quiz_progress', JSON.stringify(progress));
  window.dispatchEvent(new CustomEvent('gcp_pmle_progress_updated', { detail: progress }));
}

export function isSachyaQuestion(q: { cardHTML: string; source?: string }): boolean {
  const txt = q.cardHTML.toLowerCase();
  const acronymsMatch = /\b(rag|llm|llms|lora|peft|rlhf|scann|vllm)\b/.test(txt);
  const termsMatch =
    txt.includes('gemini') ||
    txt.includes('model garden') ||
    txt.includes('grounding') ||
    txt.includes('vector search') ||
    txt.includes('model armor') ||
    txt.includes('distillation') ||
    txt.includes('agent studio') ||
    txt.includes('agent search') ||
    txt.includes('vertex ai search') ||
    txt.includes('gen ai eval') ||
    txt.includes('genai evaluation') ||
    txt.includes('imagen') ||
    txt.includes('veo') ||
    txt.includes('embedding') ||
    txt.includes('prompt') ||
    txt.includes('generative') ||
    txt.includes('foundation model') ||
    txt.includes('llm-as-a-judge') ||
    txt.includes('gemma') ||
    txt.includes('deepseek');
  // High-precision June 2026 GenAI terms. Each one names a generative AI capability that no
  // classic Agent Platform (AutoML, Pipelines, Feature Store, Model Monitoring) question uses.
  const june2026TermsMatch =
    txt.includes('context cach') ||
    txt.includes('trajectory eval') ||
    txt.includes('ai.generate_text') ||
    txt.includes('models as a service') ||
    /\bmaas\b/.test(txt) ||
    /\bchirp\b/.test(txt);
  // Note: 'agent platform' is deliberately excluded. After the June 2026 rename almost every
  // question mentions Agent Platform, which made this GenAI filter match ~78% of the bank.
  return acronymsMatch || termsMatch || june2026TermsMatch;
}
