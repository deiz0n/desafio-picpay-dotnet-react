import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema } from './schemas'

const VALID_CREDENTIAL = `${'a'.repeat(5)}${'1'.repeat(4)}`

describe('schemas de autenticação (login e cadastro)', () => {
  it('loginSchema valida e-mail e presença da senha e normaliza o e-mail', () => {
    const valid = loginSchema.safeParse({
      email: '  ANA@DUDUPAY.TEST  ',
      password: VALID_CREDENTIAL,
    })
    expect(valid.success).toBe(true)
    if (valid.success) {
      expect(valid.data.email).toBe('ana@dudupay.test')
    }

    const invalid = loginSchema.safeParse({
      email: 'email-invalido',
      password: '',
    })
    expect(invalid.success).toBe(false)
    if (!invalid.success) {
      const fields = invalid.error.issues.map((i) => i.path[0])
      expect(fields).toEqual(expect.arrayContaining(['email', 'password']))
    }
  })

  it('registerSchema aceita comum com CPF válido (com ou sem máscara) e normaliza documento para só dígitos', () => {
    const result = registerSchema.safeParse({
      type: 'common',
      name: '  Ana Souza  ',
      document: '529.982.247-25',
      email: '  ANA@DUDUPAY.TEST ',
      password: VALID_CREDENTIAL,
      confirmPassword: VALID_CREDENTIAL,
    })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.name).toBe('Ana Souza')
      expect(result.data.document).toBe('52998224725')
      expect(result.data.email).toBe('ana@dudupay.test')
    }
  })

  it('registerSchema aceita lojista com CNPJ válido e rejeita CPF em conta lojista ou confirmação divergente', () => {
    const validMerchant = registerSchema.safeParse({
      type: 'merchant',
      name: 'Padaria do Zé',
      document: '11.222.333/0001-81',
      email: 'padaria@dudupay.test',
      password: VALID_CREDENTIAL,
      confirmPassword: VALID_CREDENTIAL,
    })
    expect(validMerchant.success).toBe(true)
    if (validMerchant.success) {
      expect(validMerchant.data.document).toBe('11222333000181')
    }

    const wrongDocAndConfirm = registerSchema.safeParse({
      type: 'merchant',
      name: 'Padaria do Zé',
      document: '529.982.247-25',
      email: 'padaria@dudupay.test',
      password: VALID_CREDENTIAL,
      confirmPassword: `${VALID_CREDENTIAL}-outro`,
    })
    expect(wrongDocAndConfirm.success).toBe(false)
    if (!wrongDocAndConfirm.success) {
      const fields = wrongDocAndConfirm.error.issues.map((i) => i.path[0])
      expect(fields).toEqual(
        expect.arrayContaining(['document', 'confirmPassword']),
      )
    }

    const shortPassAndEmptyName = registerSchema.safeParse({
      type: 'common',
      name: '   ',
      document: '111.111.111-11',
      email: 'invalido',
      password: '123',
      confirmPassword: '123',
    })
    expect(shortPassAndEmptyName.success).toBe(false)
    if (!shortPassAndEmptyName.success) {
      const fields = shortPassAndEmptyName.error.issues.map((i) => i.path[0])
      expect(fields).toEqual(
        expect.arrayContaining(['name', 'document', 'email', 'password']),
      )
    }
  })
})
