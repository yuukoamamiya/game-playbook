/**
 * Escape `<` inside serialized JSON-LD so strings containing `</script>` cannot
 * close the inline `<script type="application/ld+json">` element early.
 */
export function escapeJsonLd(json: string): string {
  return json.replace(/</g, '\\u003c');
}

export function serializeJsonLd(data: unknown): string {
  return escapeJsonLd(JSON.stringify(data));
}
