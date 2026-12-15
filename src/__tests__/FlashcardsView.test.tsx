import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FlashcardsView from '../components/FlashcardsView';
import type { ReviewData } from '../utils/spacedRepetition';
import { stubDetailsFetch } from '../test/helpers';
import servicesRaw from '../data/services.json';

const TOTAL = (servicesRaw as unknown[]).length;

function Harness({ initial = {} as Record<string, ReviewData>, onUpdate }: { initial?: Record<string, ReviewData>; onUpdate?: (p: Record<string, ReviewData>) => void }) {
  const [progress, setProgress] = useState(initial);
  return (
    <FlashcardsView
      progress={progress}
      onUpdateProgress={(p) => {
        onUpdate?.(p);
        setProgress(p);
      }}
    />
  );
}

const queueText = (c: HTMLElement) => (c.textContent || '').match(/Queue: (\d+) of (\d+) cards in pool/);

describe('FlashcardsView', () => {
  beforeEach(() => {
    // Deterministic: shuffle comparator returns 0 (original order) and hint picks are stable.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  it('starts with every service due and shows a key point clue for the first card', async () => {
    const fetchMock = stubDetailsFetch();
    const { container } = render(<Harness />);
    expect(queueText(container)?.slice(1)).toEqual(['1', String(TOTAL)]);
    expect(await screen.findByText('"Key fact about bigquery-ml."')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/data/details/bigquery-ml.json');
  });

  it('falls back to the service description when the sheet fails to load', async () => {
    stubDetailsFetch(['bigquery-ml']);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Harness />);
    const desc = (servicesRaw as { id: string; description: string }[])[0].description;
    expect(await screen.findByText(`"${desc}"`)).toBeTruthy();
  });

  it('filters the pool by category', async () => {
    stubDetailsFetch();
    const { container } = render(<Harness />);
    const select = container.querySelectorAll('select')[0];
    fireEvent.change(select, { target: { value: 'Storage, Backup, and Disaster Recovery Catalog' } });
    expect(queueText(container)?.slice(1)).toEqual(['1', '11']);
  });

  it('rating a card saves SM-2 progress, unflips, and removes it from the due pool', async () => {
    stubDetailsFetch();
    const onUpdate = vi.fn();
    const { container } = render(<Harness onUpdate={onUpdate} />);
    await screen.findByText('"Key fact about bigquery-ml."');
    fireEvent.click(container.querySelector('.flashcard-inner')!);
    expect(container.querySelector('.flashcard-inner.flipped')).toBeTruthy();
    fireEvent.click(screen.getByText(/Easy/));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const saved = onUpdate.mock.calls[0][0] as Record<string, ReviewData>;
    expect(Object.keys(saved)).toEqual(['fc_bigquery-ml']);
    expect(saved['fc_bigquery-ml'].repetition).toBe(1);
    expect(queueText(container)?.slice(1)).toEqual(['1', String(TOTAL - 1)]);
    expect(container.querySelector('.flashcard-inner.flipped')).toBeNull();
    expect(await screen.findByText('"Key fact about vertex-ai-feature-store."')).toBeTruthy();
  });

  it('toggles the mobile filter bar without unmounting the selects', async () => {
    stubDetailsFetch();
    const { container } = render(<Harness />);
    const toggle = screen.getByRole('button', { name: /Filters & Mode/ });
    expect(toggle).toBeTruthy();
    const grid = container.querySelector('.flashcard-config-grid');
    expect(grid).toBeTruthy();
    expect(grid!.className).toContain('mobile-collapsed');
    const selectCount = container.querySelectorAll('select').length;
    expect(selectCount).toBeGreaterThan(0);
    fireEvent.click(toggle);
    expect(container.querySelector('.flashcard-config-grid')!.className).toContain('mobile-expanded');
    fireEvent.click(toggle);
    expect(container.querySelector('.flashcard-config-grid')!.className).toContain('mobile-collapsed');
    expect(container.querySelectorAll('select').length).toBe(selectCount);
    expect(container.querySelectorAll('input[type="checkbox"]').length).toBeGreaterThan(0);
  });

  it('skip and back move through the pool', async () => {
    stubDetailsFetch();
    const { container } = render(<Harness />);
    await screen.findByText('"Key fact about bigquery-ml."');
    fireEvent.click(screen.getByRole('button', { name: /^Skip$/ }));
    expect(queueText(container)?.[1]).toBe('2');
    expect(await screen.findByText('"Key fact about vertex-ai-feature-store."')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Back$/ }));
    expect(queueText(container)?.[1]).toBe('1');
    await waitFor(() => expect(screen.getByText('"Key fact about bigquery-ml."')).toBeTruthy());
  });
});
