import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App.js';

const html = renderToStaticMarkup(<App />);

describe('top bar', () => {
  it('renders the Collinson Group logo alongside the app title', () => {
    const topbar = html.slice(html.indexOf('<header class="topbar">'), html.indexOf('</header>'));
    expect(topbar).toContain('alt="Collinson Group"');
    expect(topbar).toContain('Activity Forecast');
  });

  it('serves the logo from a bundled asset, not a third-party CDN', () => {
    const src = /<img[^>]*class="topbar__logo"[^>]*src="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(src).not.toMatch(/^https?:/);
    expect(src).toMatch(/collinson-group-logo/);
  });

  it('sits above the two panes', () => {
    expect(html.indexOf('class="topbar"')).toBeLessThan(html.indexOf('class="layout"'));
  });
});

describe('two-pane layout', () => {
  it('wraps both panes in the layout grid', () => {
    expect(html).toContain('<div class="layout">');
  });

  it('nests the panes inside the shell that owns the viewport height', () => {
    expect(html).toContain('<div class="app-shell">');
    expect(html.indexOf('class="app-shell"')).toBeLessThan(html.indexOf('class="layout"'));
  });

  it('puts search in the left sidebar and results in the right content pane', () => {
    expect(html).toContain('<aside class="sidebar">');
    expect(html).toContain('<main class="content">');
    expect(html.indexOf('class="sidebar"')).toBeLessThan(html.indexOf('class="content"'));
  });

  it('keeps the search form inside the sidebar', () => {
    const sidebar = html.slice(html.indexOf('<aside class="sidebar">'), html.indexOf('</aside>'));
    expect(sidebar).toContain('role="search"');
    expect(sidebar).toContain('id="location-query"');
  });

  it('shows the empty state in the results pane before any search', () => {
    const content = html.slice(html.indexOf('<main class="content">'));
    expect(content).toContain('Start with a place');
  });
});

describe('accessibility basics', () => {
  it('labels the search input', () => {
    expect(html).toContain('<label class="search__label" for="location-query">');
  });

  it('exposes a polite live region for search and loading feedback', () => {
    expect(html).toMatch(/role="status" aria-live="polite"/);
  });

  it('uses a single top-level heading', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
  });
});
