import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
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
import { isApiError } from '@/shared/api/api-error'
import { useLoginMutation } from './api'
import { useAuth } from './auth-context'
import {
  loginSchema,
  type LoginFormInput,
  type LoginFormValues,
} from './schemas'

export interface LoginLocationState {
  from?: string
  registeredEmail?: string
  showWelcomeBonus?: boolean
}

function resolveSafeRedirect(from?: string): string {
  if (from && from.startsWith('/') && !from.startsWith('//')) {
    return from
  }
  return '/'
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state as LoginLocationState | null) ?? null

  const { setSession } = useAuth()
  const loginMutation = useLoginMutation()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormInput, unknown, LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: locationState?.registeredEmail ?? '',
      password: '',
    },
  })

  const isBusy = isSubmitting || loginMutation.isPending

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null)
    try {
      const response = await loginMutation.mutateAsync(values)
      setSession(response.token, response.user)

      if (locationState?.showWelcomeBonus) {
        navigate('/', { replace: true, state: { showWelcomeBonus: true } })
      } else {
        navigate(resolveSafeRedirect(locationState?.from), { replace: true })
      }
    } catch (err) {
      if (
        isApiError(err) &&
        (err.code === 'invalid_credentials' || err.status === 401)
      ) {
        setServerError('E-mail ou senha incorretos.')
      } else if (isApiError(err)) {
        setServerError(err.detail)
      } else {
        setServerError('Não foi possível entrar agora. Tente novamente.')
      }
    }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      {locationState?.registeredEmail ? (
        <p
          role="status"
          className="mb-4 rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground"
        >
          Conta criada com sucesso! Entre para continuar.
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-xl font-semibold">Entrar</h2>
          </CardTitle>
          <CardDescription>
            Acesse sua conta DuduPay com e-mail e senha.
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

            <div className="space-y-1.5">
              <Label htmlFor="login-email">E-mail</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? 'login-email-error' : undefined
                }
                {...register('email')}
              />
              {errors.email ? (
                <p id="login-email-error" className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Senha</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? 'login-password-error' : undefined
                }
                {...register('password')}
              />
              {errors.password ? (
                <p
                  id="login-password-error"
                  className="text-xs text-destructive"
                >
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={isBusy}>
              {isBusy ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        </CardContent>

        <CardFooter className="justify-center text-sm text-muted-foreground">
          <span>Ainda não tem conta?&nbsp;</span>
          <Link
            to="/cadastro"
            className="font-medium text-brand underline-offset-4 hover:underline"
          >
            Criar conta
          </Link>
        </CardFooter>
      </Card>
    </div>
  )
}
