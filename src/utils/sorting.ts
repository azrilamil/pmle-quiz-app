export interface SortKey {
  domainNum: number;
  cardNum: number;
}

export function getQuestionSortKey(q: { domain: string; id: string; originalId: string }): SortKey {
  // Extract domain number
  // Domain string format: "Question Bank - Domain X (..."
  let domainNum = 999;
  const domainMatch = q.domain.match(/Section\s+(\d+)/i);
  if (domainMatch) {
    domainNum = parseInt(domainMatch[1], 10);
  } else {
    // Fallback: check for Domain/Set matching
    const fallbackMatch = q.domain.match(/(?:Domain|Set)\s+(\d+)/i);
    if (fallbackMatch) {
      domainNum = parseInt(fallbackMatch[1], 10);
    }
  }

  // Extract card number from id or originalId
  // format: "exam-card-Y" or similar
  let cardNum = 99999;
  const idMatch = (q.originalId || q.id).match(/(\d+)/);
  if (idMatch) {
    cardNum = parseInt(idMatch[1], 10);
  }

  return { domainNum, cardNum };
}

export function sortQuestionsSequentially<T extends { domain: string; id: string; originalId: string }>(questions: T[]): T[] {
  return [...questions].sort((a, b) => {
    const keyA = getQuestionSortKey(a);
    const keyB = getQuestionSortKey(b);
    if (keyA.domainNum !== keyB.domainNum) {
      return keyA.domainNum - keyB.domainNum;
    }
    return keyA.cardNum - keyB.cardNum;
  });
}
