import type { ReviewData } from './spacedRepetition';

export interface FlashcardService {
  id: string;
  name: string;
  category: string;
  description: string;
}

/** Unseen, or the SM-2 review date has passed. */
export function isFlashcardDue(progress: Record<string, ReviewData>, serviceId: string, now: number): boolean {
  const cardProgress = progress[`fc_${serviceId}`];
  return !cardProgress || new Date(cardProgress.nextReviewDate).getTime() <= now;
}

/**
 * Build the flashcard queue for a category, optionally only due cards, in shuffled order.
 * Pure: time and randomness are passed in.
 */
export function buildFlashcardPool<T extends FlashcardService>(
  services: T[],
  category: string,
  dueOnly: boolean,
  progress: Record<string, ReviewData>,
  now: number,
  random: () => number = Math.random,
): T[] {
  const pool = services.filter(s => {
    if (category !== 'all' && s.category !== category) return false;
    return dueOnly ? isFlashcardDue(progress, s.id, now) : true;
  });
  // Shuffle the pool to ensure varied learning order
  return [...pool].sort(() => random() - 0.5);
}

export function countDueFlashcards(services: FlashcardService[], progress: Record<string, ReviewData>, now: number): number {
  return services.filter(s => isFlashcardDue(progress, s.id, now)).length;
}

// Mask the service name in hint text. Names such as "Agent Development Kit (ADK)"
// are masked as the full name, the base name, and the parenthetical acronym/alias, longest first.
export function maskServiceName(text: string, name: string): string {
  const variants = new Set<string>([name]);
  const m = name.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (m) {
    const base = m[1].trim();
    const alias = m[2].trim();
    if (base.length > 3) variants.add(base);
    if (alias && !/^(deprecated|closed to new customers)$/i.test(alias)) {
      if (alias.length > 3 || /^[A-Z0-9]{2,3}$/.test(alias)) {
        variants.add(alias);
      }
    }
  }
  let out = text;
  [...variants].sort((x, y) => y.length - x.length).forEach(v => {
    const escaped = v.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const isShortAcronym = v.length <= 3 && /^[A-Z0-9]+$/.test(v);
    const pattern = isShortAcronym ? new RegExp(`\\b${escaped}\\b`, 'g') : new RegExp(escaped, 'gi');
    out = out.replace(pattern, '[This Service]');
  });
  return out;
}

// Helper to detect copy-pasted category-level or generic boilerplate texts
export function isBoilerplateText(text: string): boolean {
  const boilerplateSubstrings = [
    "construct a secure architectural pattern involving",
    "build automated CI/CD configurations",
    "Encourages standard interface structures",
    "automated platform scaling and resource balancing",
    "Enables resource segregation, logical naming conventions",
    "Integrates with VPC routing and private service access",
    "using standard IAM roles",
    "Supports audit logging to record administrative actions",
    "Secures operational payloads using encryption at rest",
    "duplicating service state across multiple zones to sustain",
    "Enforces API quotas and rate limits programmatically",
    "Provides service recovery tools, regular status logs, and high-availability SLAs",
    "Billed based on resource metrics",
    "Cloud Monitoring and Cloud Logging to enable real-time alerting",
    "Enables command line administration through the gcloud CLI",
    "serving as a key component of the",
    "integrate cognitive capabilities into business workflows with minimal",
    "Supports foundation model deployment, tuning, and prompt engineering",
    "Uses pre-trained endpoints or custom pipelines for computer vision",
    "spanning multiple Google Cloud regions privately",
    "Guarantees highly available hybrid connectivity to on-premises",
    "Balances user traffic dynamically at Google Cloud's edge",
    "PMLE exam relevance: low"
  ];

  return boilerplateSubstrings.some(sub => text.includes(sub));
}

export type HintType = 'description' | 'keypoint' | 'scenario';

/** Choose an active recall clue for a card, with the service name masked. Randomness is passed in. */
export function pickHint(
  service: FlashcardService,
  details: { keyPoints?: string[]; scenarios?: { scenario: string }[] },
  random: () => number = Math.random,
): { type: HintType; content: string } {
  // Filter out boilerplate key points and scenarios to guarantee high-yield specific questions
  const uniqueKeyPoints = (details.keyPoints || []).filter((pt, index) => {
    // Always retain the first keypoint, as it contains the service's primary custom definition/overview
    if (index === 0) return true;
    return !isBoilerplateText(pt);
  });

  const uniqueScenarios = (details.scenarios || []).filter(sc => !isBoilerplateText(sc.scenario));

  const modesAvailable: HintType[] = ['description'];
  
  if (uniqueKeyPoints.length > 0) {
    modesAvailable.push('keypoint');
  }
  if (uniqueScenarios.length > 0) {
    modesAvailable.push('scenario');
  }

  // Determine hint type randomly
  const chosenType = modesAvailable[Math.floor(random() * modesAvailable.length)];

  if (chosenType === 'description') {
    // Clean up description if it reveals the name directly
    const desc = maskServiceName(service.description, service.name);
    return { type: chosenType, content: desc };
  } else if (chosenType === 'keypoint') {
    // Remove or mask service name if present
    const pt = maskServiceName(uniqueKeyPoints[Math.floor(random() * uniqueKeyPoints.length)], service.name);
    return { type: chosenType, content: pt };
  } else if (chosenType === 'scenario') {
    const sc = uniqueScenarios[Math.floor(random() * uniqueScenarios.length)];
    const text = maskServiceName(sc.scenario, service.name);
    return { type: chosenType, content: text };
  }
  return { type: 'description', content: maskServiceName(service.description, service.name) };
}
