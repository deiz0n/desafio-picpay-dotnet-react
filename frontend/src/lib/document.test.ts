import { describe, expect, it } from 'vitest'
import { isDigitsOnly, isValidCnpj, isValidCpf } from './document.ts'

describe('document', () => {
  it('reconhece quando a string contém apenas dígitos ASCII', () => {
    expect(isDigitsOnly('52998224725')).toBe(true)
    expect(isDigitsOnly('')).toBe(false)
    expect(isDigitsOnly('529.982.247-25')).toBe(false)
    expect(isDigitsOnly('1234567890a')).toBe(false)
    expect(isDigitsOnly(' 52998224725 ')).toBe(false)
  })

  it('valida CPF válido e rejeita tamanho errado, dígitos não numéricos, dígitos repetidos ou verificadores inválidos', () => {
    expect(isValidCpf('52998224725')).toBe(true)
    expect(isValidCpf('11144477735')).toBe(true)
    expect(isValidCpf('12345678909')).toBe(true)

    expect(isValidCpf('')).toBe(false)
    expect(isValidCpf('5299822472')).toBe(false)
    expect(isValidCpf('529982247250')).toBe(false)
    expect(isValidCpf('529.982.247-25')).toBe(false)
    expect(isValidCpf('11111111111')).toBe(false)
    expect(isValidCpf('00000000000')).toBe(false)
    expect(isValidCpf('52998224715')).toBe(false)
    expect(isValidCpf('52998224724')).toBe(false)
  })

  it('valida CNPJ válido e rejeita tamanho errado, dígitos não numéricos, dígitos repetidos ou verificadores inválidos', () => {
    expect(isValidCnpj('11222333000181')).toBe(true)
    expect(isValidCnpj('11444777000161')).toBe(true)

    expect(isValidCnpj('')).toBe(false)
    expect(isValidCnpj('1122233300018')).toBe(false)
    expect(isValidCnpj('112223330001810')).toBe(false)
    expect(isValidCnpj('11.222.333/0001-81')).toBe(false)
    expect(isValidCnpj('11111111111111')).toBe(false)
    expect(isValidCnpj('00000000000000')).toBe(false)
    expect(isValidCnpj('11222333000191')).toBe(false)
    expect(isValidCnpj('11222333000182')).toBe(false)
  })
})
