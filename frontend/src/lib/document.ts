const CPF_LENGTH = 11
const CNPJ_LENGTH = 14

const CNPJ_WEIGHTS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const
const CNPJ_WEIGHTS_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const

export function isDigitsOnly(value: string): boolean {
  if (value.length === 0) {
    return false
  }
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code < 48 || code > 57) {
      return false
    }
  }
  return true
}

function allSameCharacters(value: string): boolean {
  for (let i = 1; i < value.length; i++) {
    if (value[i] !== value[0]) {
      return false
    }
  }
  return true
}

function digitAt(value: string, index: number): number {
  return value.charCodeAt(index) - 48
}

function computeCpfDigit(cpf: string, count: number): number {
  let sum = 0
  for (let i = 0; i < count; i++) {
    sum += digitAt(cpf, i) * (count + 1 - i)
  }
  const remainder = (sum * 10) % 11
  return remainder === 10 ? 0 : remainder
}

function computeCnpjDigit(cnpj: string, weights: readonly number[]): number {
  let sum = 0
  for (let i = 0; i < weights.length; i++) {
    sum += digitAt(cnpj, i) * (weights[i] ?? 0)
  }
  const remainder = sum % 11
  return remainder < 2 ? 0 : 11 - remainder
}

export function isValidCpf(cpf: string): boolean {
  if (
    cpf.length !== CPF_LENGTH ||
    !isDigitsOnly(cpf) ||
    allSameCharacters(cpf)
  ) {
    return false
  }
  const digit1 = computeCpfDigit(cpf, 9)
  const digit2 = computeCpfDigit(cpf, 10)
  return digitAt(cpf, 9) === digit1 && digitAt(cpf, 10) === digit2
}

export function isValidCnpj(cnpj: string): boolean {
  if (
    cnpj.length !== CNPJ_LENGTH ||
    !isDigitsOnly(cnpj) ||
    allSameCharacters(cnpj)
  ) {
    return false
  }
  const digit1 = computeCnpjDigit(cnpj, CNPJ_WEIGHTS_1)
  const digit2 = computeCnpjDigit(cnpj, CNPJ_WEIGHTS_2)
  return digitAt(cnpj, 12) === digit1 && digitAt(cnpj, 13) === digit2
}

export function stripNonDigits(value: string): string {
  return value.replace(/\D/g, '')
}

export function formatDocumentMask(
  value: string,
  type: 'common' | 'merchant',
): string {
  const digits = stripNonDigits(value)

  if (type === 'common') {
    const d = digits.slice(0, CPF_LENGTH)
    if (d.length <= 3) return d
    if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
    if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
  }

  const d = digits.slice(0, CNPJ_LENGTH)
  if (d.length <= 2) return d
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length <= 12) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  }
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}
