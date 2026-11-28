import { useRef, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useAuth } from '@/features/auth/auth-context'
import { formatDocumentMask } from '@/lib/document'
import { useUpdateProfileMutation } from './api'
import { PasswordChangeForm } from './password-change-form'
import { PersonalDetailsForm } from './personal-details-form'
import { ProfileField } from './profile-field'
import type { ProfilePatch } from './schemas'

export function ProfilePage() {
  const { user } = useAuth()
  const mutation = useUpdateProfileMutation()
  const [busy, setBusy] = useState(false)
  const savingRef = useRef(false)

  const save = async (patch: ProfilePatch) => {
    if (savingRef.current) return null
    savingRef.current = true
    setBusy(true)
    try {
      return await mutation.mutateAsync(patch)
    } finally {
      savingRef.current = false
      setBusy(false)
      mutation.reset()
    }
  }

  if (!user) return <p role="status">Carregando perfil…</p>

  return (
    <section
      aria-labelledby="profile-title"
      className="mx-auto grid max-w-xl gap-4"
    >
      <h2 id="profile-title" className="text-xl font-semibold">
        Perfil
      </h2>
      <Card>
        <CardHeader>
          <h3 className="text-lg font-semibold">Dados da conta</h3>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <ProfileField
            id="profile-document"
            label={user.type === 'merchant' ? 'CNPJ' : 'CPF'}
            value={formatDocumentMask(user.document, user.type)}
            readOnly
          />
          <ProfileField
            id="profile-type"
            label="Tipo de conta"
            value={user.type === 'merchant' ? 'Lojista' : 'Comum'}
            readOnly
          />
        </CardContent>
      </Card>
      <PersonalDetailsForm
        key={`details-${user.id}`}
        user={user}
        busy={busy}
        onSave={save}
      />
      <PasswordChangeForm
        key={`password-${user.id}`}
        busy={busy}
        onSave={save}
      />
    </section>
  )
}
