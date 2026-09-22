/**
 * The sides packwiz understands, with the wording the UI uses for them.
 *
 * Shared so the add-by-URL form and the file settings dialog cannot drift
 * apart. The main process validates the value again before writing it.
 */
export const SIDE_CHOICES = [
  { value: 'both', label: 'Client and server' },
  { value: 'client', label: 'Client only' },
  { value: 'server', label: 'Server only' }
]

export const isSide = (value) => SIDE_CHOICES.some((s) => s.value === value)
