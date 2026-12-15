import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import WafView from '../components/WafView';

describe('WafView', () => {
  it('renders the 6 June 2026 official exam sections and switches between them', () => {
    render(<WafView />);

    expect(screen.getByText('PMLE Architecture & Decision Framework')).toBeTruthy();

    // Default pillar is Section 1: Low-Code AI (13%)
    expect(screen.getByRole('heading', { level: 3, name: '1. Low-Code AI (13%)' })).toBeTruthy();
    expect(screen.getByText(/Architecting low-code AI solutions/i)).toBeTruthy();

    // Switch to Section 4: Serving & Scaling Models (20%)
    const servingBtn = screen.getByRole('button', { name: /4\. Serving & Scaling Models \(20%\)/i });
    fireEvent.click(servingBtn);
    expect(screen.getByRole('heading', { level: 3, name: '4. Serving & Scaling Models (20%)' })).toBeTruthy();
    expect(screen.getByText(/Serving and scaling models \(~20% exam weight/i)).toBeTruthy();

    // Switch to Section 6: Monitoring & AI Security (13%)
    const monitorBtn = screen.getByRole('button', { name: /6\. Monitoring & AI Security \(13%\)/i });
    fireEvent.click(monitorBtn);
    expect(screen.getByRole('heading', { level: 3, name: '6. Monitoring & AI Security (13%)' })).toBeTruthy();
    expect(screen.getByText(/Model Armor security/i)).toBeTruthy();
  });

  it('toggles individual recommendation accordions and Expand All / Collapse All', () => {
    render(<WafView />);

    const recButton = screen.getByRole('button', { name: /BigQuery ML & In-Warehouse GenAI/i });
    expect(recButton).toBeTruthy();
    expect(screen.queryByText(/apache_beam\.ml\.inference\.RunInference/i)).toBeNull();

    // Expand one item
    fireEvent.click(recButton);
    expect(screen.getByText(/apache_beam\.ml\.inference\.RunInference/i)).toBeTruthy();
    expect(screen.queryByText(/Coral Edge TPU/i)).toBeNull();

    // Expand All opens all remaining focus areas in the section
    fireEvent.click(screen.getByRole('button', { name: 'Expand All' }));
    expect(screen.getByText(/Coral Edge TPU/i)).toBeTruthy();
    expect(screen.getByText(/Document AI \(Invoice, Form, Layout Parser/i)).toBeTruthy();

    // Collapse All closes all focus areas in the section
    fireEvent.click(screen.getByRole('button', { name: 'Collapse All' }));
    expect(screen.queryByText(/Coral Edge TPU/i)).toBeNull();
    expect(screen.queryByText(/apache_beam\.ml\.inference\.RunInference/i)).toBeNull();
  });

  it('switches between The 6 Pillars, Core Principles, and all 3 Perspectives subtabs', () => {
    render(<WafView />);

    // Core Principles
    fireEvent.click(screen.getByRole('button', { name: 'Core Principles' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Eliminate Training-Serving Skew by Design' })).toBeTruthy();
    expect(screen.getByText(/BigQuery ML TRANSFORM clause/i)).toBeTruthy();

    // Perspectives (all 3 panels)
    fireEvent.click(screen.getByRole('button', { name: 'Perspectives' }));
    expect(screen.getByRole('heading', { level: 3, name: 'High-Yield Exam Diagnostic Lookup' })).toBeTruthy();
    expect(screen.getByText(/High Training Accuracy/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /GenAI & June 2026 Service Bridge/i }));
    expect(screen.getByRole('heading', { level: 3, name: 'GenAI & June 2026 Service Bridge' })).toBeTruthy();
    expect(screen.getByText(/DeepSeek-V3\.2/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Responsible AI, Fairness & Governance/i }));
    expect(screen.getByRole('heading', { level: 3, name: 'Responsible AI, Fairness & Governance' })).toBeTruthy();
    expect(screen.getByText(/Subgroup Fairness Metrics/i)).toBeTruthy();

    // Back to The 6 Pillars
    fireEvent.click(screen.getByRole('button', { name: 'The 6 Pillars' }));
    expect(screen.getByText('Focus Areas & Recommendations')).toBeTruthy();
  });
});
