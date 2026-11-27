// Meta (Facebook/Instagram) Pixel helpers.
// The pixel itself is loaded in index.html; these are safe no-ops if it isn't.

type PixelWindow = Window & { fbq?: (...args: unknown[]) => void };

export function trackMeta(event: string, params: Record<string, unknown> = {}, eventId?: string): void {
  try {
    const fbq = (window as PixelWindow).fbq;
    if (typeof fbq !== 'function') return;
    if (eventId) fbq('track', event, params, { eventID: eventId });
    else fbq('track', event, params);
  } catch (err) {
    console.warn('Meta pixel event failed (non-critical):', err);
  }
}
