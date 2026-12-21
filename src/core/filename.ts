export function validateFilename(input: string): string {
  const name = input.trim().replace(/(?:\.cfg)+$/i, '')
  if (
    !name.trim() ||
    /[. ]$/.test(name) ||
    name.length > 128 ||
    /[<>:"/\\|?*\p{Cc}]/u.test(name) ||
    /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name)
  ) {
    throw new Error('Enter a valid file name without paths or reserved characters.')
  }
  return `${name}.cfg`
}

// HTML number controls reject a leading plus and an empty fractional part.
export function numericDisplay(value: string) {
  return value.replace(/^\+/, '').replace(/\.(?=e|$)/i, '.0')
}
