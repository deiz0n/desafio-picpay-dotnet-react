import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import type { AuthUser } from '@/features/auth/types'
import { isApiError } from '@/shared/api/api-error'
import { getProfileErrorMessage, mapPersonalDetailsField } from './errors'
import { buildPersonalDetailsPatch } from './payloads'
import { ProfileField } from './profile-field'
import {
  personalDetailsSchema,
  type PersonalDetailsInput,
  type PersonalDetailsValues,
} from './schemas'
import type { ProfileFeedback, ProfileFormProps } from './types'

export function PersonalDetailsForm({
  user,
  busy,
  onSave,
}: ProfileFormProps & { user: AuthUser }) {
  const [feedback, setFeedback] = useState<ProfileFeedback>(null)
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PersonalDetailsInput, unknown, PersonalDetailsValues>({
    resolver: zodResolver(personalDetailsSchema),
    defaultValues: { name: user.name, email: user.email },
  })
  const [name = '', email = ''] = useWatch({ control, name: ['name', 'email'] })
  const changed =
    name.trim() !== user.name || email.trim().toLowerCase() !== user.email

  const submit = async (values: PersonalDetailsValues) => {
    setFeedback(null)
    const patch = buildPersonalDetailsPatch(values, user)
    if (!patch) return
    try {
      const updated = await onSave(patch)
      if (!updated) return
      reset({ name: updated.name, email: updated.email })
      setFeedback({
        kind: 'success',
        message: 'Dados atualizados com sucesso.',
      })
    } catch (error) {
      setFeedback({ kind: 'error', message: getProfileErrorMessage(error) })
      if (isApiError(error)) {
        for (const item of error.errors) {
          const field = mapPersonalDetailsField(item.field)
          if (field) setError(field, { type: 'server', message: item.message })
        }
        if (
          error.code === 'email_taken' &&
          !error.errors.some((item) => item.field === 'email')
        ) {
          setError('email', {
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
        <h3 id="profile-details-title" className="text-lg font-semibold">
          Dados pessoais
        </h3>
      </CardHeader>
      <CardContent>
        <form
          aria-labelledby="profile-details-title"
          aria-busy={busy}
          noValidate
          onSubmit={handleSubmit(submit)}
        >
          <fieldset disabled={busy || isSubmitting} className="space-y-4">
            <legend className="sr-only">Dados pessoais</legend>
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
              id="profile-name"
              label="Nome completo"
              autoComplete="name"
              error={errors.name?.message}
              {...register('name', { onChange: () => setFeedback(null) })}
            />
            <ProfileField
              id="profile-email"
              label="E-mail"
              type="email"
              autoComplete="email"
              error={errors.email?.message}
              {...register('email', { onChange: () => setFeedback(null) })}
            />
            <Button type="submit" disabled={busy || isSubmitting || !changed}>
              {isSubmitting ? 'Salvando dados…' : 'Salvar dados'}
            </Button>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  )
}
