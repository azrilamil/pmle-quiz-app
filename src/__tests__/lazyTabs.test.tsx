import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { stubDetailsFetch } from '../test/helpers';

vi.mock('convex/react', () => ({
  useQuery: () => undefined,
  useMutation: () => vi.fn(async () => ({ success: true })),
}));

import App from '../App';

describe('lazy-loaded tabs', () => {
  it('the Services tab loads on demand and lists services', async () => {
    stubDetailsFetch();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'GCP PMLE Prep' });
    const desktopNav = screen.getByLabelText('Desktop Navigation');
    fireEvent.click(within(desktopNav).getByText('Services'));
    expect(await screen.findByPlaceholderText(/Search all \d+ Google Cloud & Agent Platform offerings/)).toBeTruthy();
  });

  it('the Flashcards tab loads on demand', async () => {
    stubDetailsFetch();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'GCP PMLE Prep' });
    const desktopNav = screen.getByLabelText('Desktop Navigation');
    fireEvent.click(within(desktopNav).getByText('Flashcards'));
    expect(await screen.findByText(/cards in pool/i)).toBeTruthy();
  });

  it('the Framework tab loads on demand', async () => {
    stubDetailsFetch();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'GCP PMLE Prep' });
    const desktopNav = screen.getByLabelText('Desktop Navigation');
    fireEvent.click(within(desktopNav).getByText('Framework'));
    expect(await screen.findByText('PMLE Architecture & Decision Framework')).toBeTruthy();
  });
});
