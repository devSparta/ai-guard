import type { Document } from './documents.types'

export function filterDocuments(
  documents: Document[],
  search: string,
): Document[] {
  const query = search.trim().toLowerCase()

  return documents
    .filter((document) =>
      document.name.toLowerCase().includes(query),
    )
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime(),
    )
}

export function formatDocumentDate(
  value: string,
): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
