import { describe, expect, it } from 'vitest'
import { personalDetailsSchema, passwordChangeSchema } from './schemas'
import { buildPersonalDetailsPatch, buildPasswordPatch } from './payloads'

const ORIGINAL = { name: 'Ana Souza', email: 'ana@dudupay.test' }
const NEW_PASSWORD = '  nova-chave-2026  '

describe('validações do perfil', () => {
  it('normaliza nome e e-mail sem exigir campos de senha', () => {
    expect(
      personalDetailsSchema.parse({
        name: '  Ana Paula  ',
        email: ' ANA.NOVA@DUDUPAY.TEST ',
      }),
    ).toEqual({ name: 'Ana Paula', email: 'ana.nova@dudupay.test' })
  })

  it.each([
    [{ name: ' ', email: ORIGINAL.email }, 'name'],
    [{ name: 'a'.repeat(101), email: ORIGINAL.email }, 'name'],
    [{ name: ORIGINAL.name, email: '' }, 'email'],
    [{ name: ORIGINAL.name, email: 'email-invalido' }, 'email'],
    [{ name: ORIGINAL.name, email: `${'a'.repeat(243)}@example.com` }, 'email'],
  ])('rejeita dados pessoais inválidos: %j (campo %s)', (input, field) => {
    const parsed = personalDetailsSchema.safeParse(input)
    expect(parsed.success).toBe(false)
    if (!parsed.success)
      expect(parsed.error.issues.map((item) => item.path[0])).toContain(field)
  })

  it('aceita os limites de 100 caracteres para nome e 254 para e-mail', () => {
    expect(
      personalDetailsSchema.safeParse({
        name: 'a'.repeat(100),
        email: `${'a'.repeat(242)}@example.com`,
      }).success,
    ).toBe(true)
  })

  it('valida a troca de senha independentemente de nome/e-mail e preserva espaços', () => {
    expect(
      passwordChangeSchema.parse({
        currentPassword: ' senha atual ',
        password: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      }),
    ).toEqual({
      currentPassword: ' senha atual ',
      password: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    })
  })

  it.each([
    [
      {
        currentPassword: '',
        password: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      },
      'currentPassword',
    ],
    [
      { currentPassword: 'atual', password: 'curta', confirmPassword: 'curta' },
      'password',
    ],
    [
      {
        currentPassword: 'atual',
        password: 'n'.repeat(101),
        confirmPassword: 'n'.repeat(101),
      },
      'password',
    ],
    [
      { currentPassword: 'atual', password: NEW_PASSWORD, confirmPassword: '' },
      'confirmPassword',
    ],
    [
      {
        currentPassword: 'atual',
        password: NEW_PASSWORD,
        confirmPassword: 'outra-chave',
      },
      'confirmPassword',
    ],
  ])('rejeita troca de senha inválida: %j (campo %s)', (input, field) => {
    const parsed = passwordChangeSchema.safeParse(input)
    expect(parsed.success).toBe(false)
    if (!parsed.success)
      expect(parsed.error.issues.map((item) => item.path[0])).toContain(field)
  })

  it.each([8, 100])('aceita nova senha com %i caracteres', (length) => {
    expect(
      passwordChangeSchema.safeParse({
        currentPassword: 'atual',
        password: 'n'.repeat(length),
        confirmPassword: 'n'.repeat(length),
      }).success,
    ).toBe(true)
  })
})

describe('PATCH parcial do perfil', () => {
  it('envia somente o nome ou e-mail alterado, depois da normalização', () => {
    expect(
      buildPersonalDetailsPatch(
        { name: ' Ana Paula ', email: ' ANA@DUDUPAY.TEST ' },
        ORIGINAL,
      ),
    ).toEqual({ name: 'Ana Paula' })
    expect(
      buildPersonalDetailsPatch(
        { name: ORIGINAL.name, email: ' NOVO@DUDUPAY.TEST ' },
        ORIGINAL,
      ),
    ).toEqual({ email: 'novo@dudupay.test' })
  })

  it('retorna null sem alterações efetivas e não envia campos somente leitura', () => {
    expect(
      buildPersonalDetailsPatch(
        { name: ' Ana Souza ', email: ' ANA@DUDUPAY.TEST ' },
        ORIGINAL,
      ),
    ).toBeNull()
    const input = {
      name: 'Ana Nova',
      email: 'nova@dudupay.test',
      document: '11144477735',
      type: 'merchant',
      password: NEW_PASSWORD,
    }
    expect(buildPersonalDetailsPatch(input, ORIGINAL)).toEqual({
      name: 'Ana Nova',
      email: 'nova@dudupay.test',
    })
  })

  it('monta troca de senha com senha atual e nova, sem confirmação nem dados pessoais', () => {
    const input = {
      currentPassword: ' atual ',
      password: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
      name: 'Não enviar',
      document: '11144477735',
    }
    expect(buildPasswordPatch(input)).toEqual({
      currentPassword: ' atual ',
      password: NEW_PASSWORD,
    })
  })
})
