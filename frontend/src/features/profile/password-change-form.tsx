import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { isApiError } from '@/shared/api/api-error'
import { getProfileErrorMessage, mapPasswordField } from './errors'
import { buildPasswordPatch } from './payloads'
import { ProfileField } from './profile-field'
import {
  passwordChangeSchema,
  type PasswordChangeInput,
  type PasswordChangeValues,
} from './schemas'
import type { ProfileFeedback, ProfileFormProps } from './types'

const EMPTY_PASSWORD = {
  currentPassword: '',
  password: '',
  confirmPassword: '',
}

export function PasswordChangeForm({ busy, onSave }: ProfileFormProps) {
  const [feedback, setFeedback] = useState<ProfileFeedback>(null)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordChangeInput, unknown, PasswordChangeValues>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: EMPTY_PASSWORD,
  })

  const submit = async (values: PasswordChangeValues) => {
    setFeedback(null)
    try {
      const updated = await onSave(buildPasswordPatch(values))
      if (!updated) return
      reset(EMPTY_PASSWORD)
      setFeedback({ kind: 'success', message: 'Senha alterada com sucesso.' })
    } catch (error) {
      setFeedback({ kind: 'error', message: getProfileErrorMessage(error) })
      if (isApiError(error)) {
        for (const item of error.errors) {
          const field = mapPasswordField(item.field)
          if (field) setError(field, { type: 'server', message: item.message })
        }
        if (
          error.code === 'invalid_current_password' &&
          !error.errors.some(
            (item) => mapPasswordField(item.field) === 'currentPassword',
          )
        ) {
          setError('currentPassword', {
            type: 'server',
            message: getProfileErrorMessage(error),
          })
        }
      }
    }
  }

  return (
    <Card>
      <CardHeader>
        <h3 id="profile-password-title" className="text-lg font-semibold">
          Trocar senha
        </h3>
      </CardHeader>
      <CardContent>
        <form
          aria-labelledby="profile-password-title"
          aria-busy={busy}
          noValidate
          onSubmit={handleSubmit(submit)}
        >
          <fieldset disabled={busy || isSubmitting} className="space-y-4">
            <legend className="sr-only">Trocar senha</legend>
            {feedback && (
              <p
                role={feedback.kind === 'error' ? 'alert' : 'status'}
                className={
                  feedback.kind === 'error'
                    ? 'text-sm text-destructive'
                    : 'text-sm text-success'
                }
              >
                {feedback.message}
              </p>
            )}
            <ProfileField
              id="profile-current-password"
              label="Senha atual"
              type="password"
              autoComplete="current-password"
              error={errors.currentPassword?.message}
              {...register('currentPassword', {
                onChange: () => setFeedback(null),
              })}
            />
            <ProfileField
              id="profile-new-password"
              label="Nova senha"
              type="password"
              autoComplete="new-password"
              error={errors.password?.message}
              {...register('password', { onChange: () => setFeedback(null) })}
            />
            <ProfileField
              id="profile-confirm-password"
              label="Confirmar nova senha"
              type="password"
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword', {
                onChange: () => setFeedback(null),
              })}
            />
            <Button type="submit" disabled={busy || isSubmitting}>
              {isSubmitting ? 'Alterando senha…' : 'Alterar senha'}
            </Button>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  )
}
