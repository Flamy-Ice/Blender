export const numericKey = /^[0-9.,+-]$|^Backspace$/

export function numericInput(input: string, key: string) {
  const next = key === 'Backspace' ? input.slice(0, -1) : input + key
  return /^[+-]?\d*(?:[.,]\d*)?$/.test(next) ? next : input
}

const metersPerUnit = { mm: 0.001, cm: 0.01, dm: 0.1, m: 1, km: 1000 } as const

export function parseLength(input: string) {
  const text = input.trim().replace(',', '.')
  const withUnit = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(mm|cm|dm|m|km)$/i.exec(text)
  if (!withUnit) return Number(text)
  const unit = withUnit[2].toLowerCase() as keyof typeof metersPerUnit
  return Number(withUnit[1]) * metersPerUnit[unit]
}
