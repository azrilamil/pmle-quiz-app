import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import WafView from '../components/WafView';

describe('WafView', () => {
  it('renders default pillar and switches between pillars', () => {
    render(<WafView />);

    // Hero title
    expect(screen.getByText('PMLE Architecture & Decision Framework')).toBeTruthy();

    // Default pillar is Low-Code & Effort Staircase
    expect(screen.getByRole('heading', { level: 3, name: '1. Low-Code & Effort Staircase' })).toBeTruthy();
    expect(screen.getByText(/Architecting low-code AI solutions using Pre-trained APIs/i)).toBeTruthy();

    // Switch to another pillar: 2. GenAI, RAG & Model Garden
    const genAiPillarBtn = screen.getByRole('button', { name: /2\. GenAI, RAG & Model Garden/i });
    fireEvent.click(genAiPillarBtn);

    expect(screen.getByRole('heading', { level: 3, name: '2. GenAI, RAG & Model Garden' })).toBeTruthy();
    expect(screen.getByText(/Building production Generative AI systems using Gemini/i)).toBeTruthy();
  });

  it('toggles recommendation accordion items to expand and collapse', () => {
    render(<WafView />);

    // Find the first recommendation area toggle button
    const recButton = screen.getByRole('button', { name: /Pre-Trained APIs vs\. Document AI Processors/i });
    expect(recButton).toBeTruthy();

    // Recommendation list is not visible initially
    expect(screen.queryByText(/Use Cloud Vision API for general image labeling/i)).toBeNull();

    // Click to expand
    fireEvent.click(recButton);
    expect(screen.getByText(/Use Cloud Vision API for general image labeling/i)).toBeTruthy();

    // Click again to collapse
    fireEvent.click(recButton);
    expect(screen.queryByText(/Use Cloud Vision API for general image labeling/i)).toBeNull();
  });

  it('switches between The 6 Pillars, Core Principles, and Perspectives subtabs', () => {
    render(<WafView />);

    // Switch to Core Principles
    const principlesTabBtn = screen.getByRole('button', { name: 'Core Principles' });
    fireEvent.click(principlesTabBtn);

    expect(screen.getByRole('heading', { level: 3, name: 'Eliminate Training-Serving Skew by Design' })).toBeTruthy();
    expect(screen.getByText(/Embed SQL feature transformations inside the BigQuery ML TRANSFORM clause/i)).toBeTruthy();

    // Switch to Perspectives
    const perspectivesTabBtn = screen.getByRole('button', { name: 'Perspectives' });
    fireEvent.click(perspectivesTabBtn);

    expect(screen.getByRole('heading', { level: 3, name: 'High-Yield Exam Diagnostic Lookup' })).toBeTruthy();
    expect(screen.getByText(/High Training Accuracy/i)).toBeTruthy();

    // Click another perspective in Perspectives subtab
    const responsibleAiBtn = screen.getByRole('button', { name: /Responsible AI, Fairness & Lineage/i });
    fireEvent.click(responsibleAiBtn);

    expect(screen.getByRole('heading', { level: 3, name: 'Responsible AI, Fairness & Lineage' })).toBeTruthy();
    expect(screen.getByText(/Subgroup Slicing/i)).toBeTruthy();

    // Switch back to The 6 Pillars
    const pillarsTabBtn = screen.getByRole('button', { name: 'The 6 Pillars' });
    fireEvent.click(pillarsTabBtn);

    expect(screen.getByText('Focus Areas & Recommendations')).toBeTruthy();
  });
});
