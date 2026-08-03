import { describe, expect, it } from 'vitest';
import { GRAPHQL_PATH, resolveGraphqlEndpoint } from './client.js';

describe('resolveGraphqlEndpoint', () => {
  it('produces an absolute URL that new URL() can parse without a base', () => {
    const endpoint = resolveGraphqlEndpoint('http://localhost:5173');
    expect(endpoint).toBe('http://localhost:5173/graphql');
    expect(() => new URL(endpoint)).not.toThrow();
  });

  it('stays on the calling origin so the dev proxy and same-origin deploys both work', () => {
    expect(resolveGraphqlEndpoint('https://forecast.example.com')).toBe(
      'https://forecast.example.com/graphql',
    );
    expect(resolveGraphqlEndpoint('http://192.168.1.20:4173')).toBe(
      'http://192.168.1.20:4173/graphql',
    );
  });

  it('never returns the bare relative path that caused the original failure', () => {
    const endpoint = resolveGraphqlEndpoint('http://localhost:5173');
    expect(endpoint).not.toBe(GRAPHQL_PATH);
    expect(endpoint.startsWith('http')).toBe(true);
  });
});
