/**
 * Escapa caracteres con significado especial en HTML para poder interpolar
 * texto introducido por el usuario (nombres de proyecto, elementos, etc.)
 * dentro de plantillas HTML / Word sin riesgo de inyección (XSS).
 */
const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;'
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPES[ch]);
}
