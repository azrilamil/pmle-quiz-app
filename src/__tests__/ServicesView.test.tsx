import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ServicesView from '../components/ServicesView';
import { stubDetailsFetch } from '../test/helpers';

describe('ServicesView', () => {
  it('opens a pre-selected service, loads its sheet and clears the pre-selection once', async () => {
    const fetchMock = stubDetailsFetch();
    const onClear = vi.fn();
    render(<ServicesView preSelectedServiceId="bigquery-ml" onClearPreSelected={onClear} />);
    expect(await screen.findByText('Key fact about bigquery-ml.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/data/details/bigquery-ml.json');
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Loading study sheet details...')).toBeNull();
  });

  it('shows a loading state, then the sheet, when a service is clicked', async () => {
    stubDetailsFetch();
    render(<ServicesView preSelectedServiceId={null} onClearPreSelected={() => {}} />);
    expect(screen.queryByText(/Loading study sheet details/)).toBeNull();
    fireEvent.click(screen.getAllByText('Cloud NAT')[0]);
    expect(screen.getByText(/Loading study sheet details/)).toBeTruthy();
    expect(await screen.findByText('Key fact about cloud-nat.')).toBeTruthy();
  });

  it('switching services never shows the previous sheet', async () => {
    stubDetailsFetch();
    render(<ServicesView preSelectedServiceId="cloud-nat" onClearPreSelected={() => {}} />);
    await screen.findByText('Key fact about cloud-nat.');
    fireEvent.click(screen.getAllByText('Cloud NAT')[0]);
    // Re-selecting is harmless; now pick another service.
    const input = screen.getByPlaceholderText(/Search all/);
    fireEvent.change(input, { target: { value: 'Model Armor' } });
    fireEvent.click(screen.getAllByText('Model Armor')[0]);
    expect(screen.queryByText('Key fact about cloud-nat.')).toBeNull();
    expect(await screen.findByText('Key fact about model-armor.')).toBeTruthy();
  });

  it('stops loading when the sheet fails to load', async () => {
    stubDetailsFetch(['cloud-nat']);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ServicesView preSelectedServiceId="cloud-nat" onClearPreSelected={() => {}} />);
    await waitFor(() => expect(screen.queryByText(/Loading study sheet details/)).toBeNull());
    expect(screen.queryByText('Key fact about cloud-nat.')).toBeNull();
  });

  it('shows a mobile back button and toggles the split layout state', async () => {
    stubDetailsFetch();
    const { container } = render(<ServicesView preSelectedServiceId="cloud-nat" onClearPreSelected={() => {}} />);
    await screen.findByText('Key fact about cloud-nat.');

    const layout = container.querySelector('.services-split-layout');
    expect(layout).toBeTruthy();
    expect(layout!.className).toContain('mobile-detail-open');
    expect(container.querySelector('.services-list-pane')).toBeTruthy();
    expect(container.querySelector('.services-detail-pane')).toBeTruthy();

    const back = screen.getByRole('button', { name: /All Services/ });
    expect(back).toBeTruthy();
    fireEvent.click(back);
    expect(container.querySelector('.services-split-layout')!.className).toContain('mobile-list-open');
  });

  it('opens the detail pane when a service is picked from the list', async () => {
    stubDetailsFetch();
    const { container } = render(<ServicesView preSelectedServiceId={null} onClearPreSelected={() => {}} />);
    expect(container.querySelector('.services-split-layout')!.className).toContain('mobile-list-open');
    fireEvent.click(screen.getAllByText('Cloud NAT')[0]);
    expect(container.querySelector('.services-split-layout')!.className).toContain('mobile-detail-open');
    // The list pane stays mounted so the search and list remain reachable.
    expect(container.querySelector('.services-list-pane')).toBeTruthy();
  });
});
