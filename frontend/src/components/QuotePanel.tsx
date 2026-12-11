import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { postQuote } from '../api';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

// body is the counter as JSON, or null when the drawing is not valid yet.
export function QuotePanel({ body }: { body: string | null }) {
  const debounced = useDebounced(body, 250);
  const { data: quote, error, isFetching } = useQuery({
    queryKey: ['quote', debounced],
    queryFn: () => postQuote(JSON.parse(debounced!)),
    enabled: debounced !== null,
    placeholderData: keepPreviousData,
  });

  if (body === null) return <section className="card"><h2>Price</h2><p className="muted">Fix the sizes to see a price.</p></section>;
  if (error) return <section className="card"><h2>Price</h2><p className="errors">{error.message}</p></section>;
  if (!quote) return <section className="card"><h2>Price</h2><p className="muted">Calculating…</p></section>;

  return (
    <section className={`card quote ${isFetching ? 'is-stale' : ''}`} aria-live="polite">
      <h2>Price</h2>
      <table>
        <tbody>
          {quote.lines.map((line) => (
            <tr key={line.label}>
              <td>{line.label}<div className="muted small">{line.quantity} {line.unit} × {money.format(line.rate)}</div></td>
              <td className="num">{money.format(line.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th>Total</th><th className="num total">{money.format(quote.total)}</th></tr>
        </tfoot>
      </table>
      <p className="muted small">{quote.areaSqFt} sq ft billed. About {quote.seams} seam{quote.seams === 1 ? '' : 's'}, included in the price.</p>
      {quote.warnings.map((w) => <p key={w} className="warning">{w}</p>)}
    </section>
  );
}
