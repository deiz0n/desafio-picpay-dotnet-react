import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDocumentMask } from '@/lib/document'
import { cn } from '@/lib/utils'
import { isApiError } from '@/shared/api/api-error'
import { useRegisterMutation } from './api'
import {
  registerSchema,
  type RegisterFormInput,
  type RegisterFormValues,
} from './schemas'
import type { UserType } from './types'

type RegisterFieldName = keyof RegisterFormInput

function mapServerFieldToFormField(field: string): RegisterFieldName | null {
  switch (field) {
    case 'name':
    case 'nome':
      return 'name'
    case 'email':
      return 'email'
    case 'document':
    case 'documento':
      return 'document'
    case 'password':
    case 'senha':
      return 'password'
    case 'type':
    case 'tipo':
      return 'type'
    default:
      return null
  }
}

export function RegisterPage() {
  const navigate = useNavigate()
  const registerMutation = useRegisterMutation()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormInput, unknown, RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      type: 'common',
      name: '',
      document: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  })

  const selectedType = useWatch({ control, name: 'type' }) ?? 'common'
  const isMerchant = selectedType === 'merchant'
  const isBusy = isSubmitting || registerMutation.isPending

  const handleTypeChange = (
    nextType: UserType,
    onTypeChange: (value: UserType) => void,
  ) => {
    onTypeChange(nextType)
    const currentDoc = getValues('document')
    if (currentDoc) {
      setValue('document', formatDocumentMask(currentDoc, nextType), {
        shouldValidate: Boolean(errors.document),
      })
    }
  }

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null)
    try {
      const created = await registerMutation.mutateAsync({
        name: values.name,
        document: values.document,
        email: values.email,
        password: values.password,
        type: values.type,
      })

      navigate('/login', {
        replace: true,
        state: {
          registeredEmail: created.email,
          showWelcomeBonus: true,
        },
      })
    } catch (err) {
      if (isApiError(err)) {
        let mappedAnyField = false

        for (const fieldError of err.errors) {
          const targetField = mapServerFieldToFormField(fieldError.field)
          if (targetField) {
            setError(targetField, {
              type: 'server',
              message: fieldError.message,
            })
            mappedAnyField = true
          }
        }

        if (!mappedAnyField && err.code === 'email_taken') {
          setError('email', { type: 'server', message: err.detail })
          mappedAnyField = true
        } else if (!mappedAnyField && err.code === 'document_taken') {
          setError('document', { type: 'server', message: err.detail })
          mappedAnyField = true
        }

        if (!mappedAnyField) {
          setServerError(err.detail)
        }
      } else {
        setServerError(
          'Não foi possível criar sua conta agora. Tente novamente.',
        )
      }
    }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-xl font-semibold">Criar conta</h2>
          </CardTitle>
          <CardDescription>
            Abra sua conta DuduPay e comece com R$ 1.000,00 de saldo inicial.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form
            noValidate
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
          >
            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {serverError}
              </div>
            ) : null}

            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <fieldset
                  className="space-y-2"
                  aria-describedby={
                    errors.type ? 'register-type-error' : undefined
                  }
                >
                  <legend className="text-sm leading-none font-medium">
                    Tipo de conta
                  </legend>
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <label
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                        field.value === 'common'
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-input text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <input
                        type="radio"
                        name={field.name}
                        value="common"
                        className="accent-primary"
                        checked={field.value === 'common'}
                        onBlur={field.onBlur}
                        onChange={() =>
                          handleTypeChange('common', field.onChange)
                        }
                      />
                      <span>Comum (CPF)</span>
                    </label>

                    <label
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                        field.value === 'merchant'
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-input text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <input
                        type="radio"
                        name={field.name}
                        value="merchant"
                        className="accent-primary"
                        checked={field.value === 'merchant'}
                        onBlur={field.onBlur}
                        onChange={() =>
                          handleTypeChange('merchant', field.onChange)
                        }
                      />
                      <span>Lojista (CNPJ)</span>
                    </label>
                  </div>
                  {errors.type ? (
                    <p
                      id="register-type-error"
                      className="text-xs text-destructive"
                    >
                      {errors.type.message}
                    </p>
                  ) : null}
                </fieldset>
              )}
            />

            <div className="space-y-1.5">
              <Label htmlFor="register-name">Nome completo</Label>
              <Input
                id="register-name"
                type="text"
                autoComplete="name"
                placeholder={
                  isMerchant
                    ? 'Razão social ou nome fantasia'
                    : 'Seu nome completo'
                }
                aria-invalid={Boolean(errors.name)}
                aria-describedby={
                  errors.name ? 'register-name-error' : undefined
                }
                {...register('name')}
              />
              {errors.name ? (
                <p
                  id="register-name-error"
                  className="text-xs text-destructive"
                >
                  {errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-document">
                {isMerchant ? 'CNPJ' : 'CPF'}
              </Label>
              <Controller
                control={control}
                name="document"
                render={({ field }) => (
                  <Input
                    id="register-document"
                    type="text"
                    inputMode="numeric"
                    placeholder={
                      isMerchant ? '00.000.000/0000-00' : '000.000.000-00'
                    }
                    maxLength={isMerchant ? 18 : 14}
                    aria-invalid={Boolean(errors.document)}
                    aria-describedby={
                      errors.document ? 'register-document-error' : undefined
                    }
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) => {
                      field.onChange(
                        formatDocumentMask(event.target.value, selectedType),
                      )
                    }}
                  />
                )}
              />
              {errors.document ? (
                <p
                  id="register-document-error"
                  className="text-xs text-destructive"
                >
                  {errors.document.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-email">E-mail</Label>
              <Input
                id="register-email"
                type="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? 'register-email-error' : undefined
                }
                {...register('email')}
              />
              {errors.email ? (
                <p
                  id="register-email-error"
                  className="text-xs text-destructive"
                >
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-password">Senha</Label>
              <Input
                id="register-password"
                type="password"
                autoComplete="new-password"
                placeholder="Mínimo de 8 caracteres"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? 'register-password-error' : undefined
                }
                {...register('password')}
              />
              {errors.password ? (
                <p
                  id="register-password-error"
                  className="text-xs text-destructive"
                >
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-confirm-password">Confirmar senha</Label>
              <Input
                id="register-confirm-password"
                type="password"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={
                  errors.confirmPassword
                    ? 'register-confirm-password-error'
                    : undefined
                }
                {...register('confirmPassword')}
              />
              {errors.confirmPassword ? (
                <p
                  id="register-confirm-password-error"
                  className="text-xs text-destructive"
                >
                  {errors.confirmPassword.message}
                </p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={isBusy}>
              {isBusy ? 'Criando conta…' : 'Criar conta'}
            </Button>
          </form>
        </CardContent>

        <CardFooter className="justify-center text-sm text-muted-foreground">
          <span>Já tem uma conta?&nbsp;</span>
          <Link
            to="/login"
            className="font-medium text-brand underline-offset-4 hover:underline"
          >
            Entrar
          </Link>
        </CardFooter>
      </Card>
    </div>
  )
}
