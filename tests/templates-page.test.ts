// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { TemplatesPage } from '@/features/templates/templates-page';
import { TEMPLATE_LIST } from '@/lib/templates/registry';

afterEach(() => cleanup());

const renderPage = () =>
  render(createElement(MemoryRouter, null, createElement(TemplatesPage)));

const startButtons = () => screen.getAllByRole('button', { name: 'Use this template' });

describe('template gallery categories', () => {
  it('lists every template by default', () => {
    renderPage();
    expect(startButtons()).toHaveLength(TEMPLATE_LIST.length);
    expect(screen.getByText(new RegExp(`All ${TEMPLATE_LIST.length} templates`))).toBeTruthy();
  });

  it('filters to the templates of the chosen category', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Minimal & Technical/ }));
    const expected = TEMPLATE_LIST.filter((t) => t.category === 'Minimal & Technical').length;
    expect(expected).toBe(32);
    expect(startButtons()).toHaveLength(expected);
    expect(screen.queryByText(/Onyx/)).toBeTruthy();
    expect(screen.queryByText(/Academic Serif/)).toBeNull();
  });

  it('switches back to every template with the All filter', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Corporate & Classic/ }));
    expect(startButtons()).toHaveLength(35);
    fireEvent.click(screen.getByRole('button', { name: /All templates/ }));
    expect(startButtons()).toHaveLength(TEMPLATE_LIST.length);
  });
});
