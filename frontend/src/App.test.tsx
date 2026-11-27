import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('introduces the Qaryati knowledge platform', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('Qaryati');
    expect(markup).toContain('Palestinian Villages Knowledge Platform');
  });
});
