import { useMutation } from '@tanstack/react-query'
import { httpClient } from '@/shared/api/http-client'
import type { AuthUser, UserType } from './types'

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  token: string
  user: AuthUser
}

export interface RegisterRequest {
  name: string
  document: string
  email: string
  password: string
  type: UserType
}

export function loginUser(payload: LoginRequest): Promise<LoginResponse> {
  return httpClient.post<LoginResponse>('/auth/login', payload, { auth: false })
}

export function registerUser(payload: RegisterRequest): Promise<AuthUser> {
  return httpClient.post<AuthUser>('/users', payload, { auth: false })
}

export function useLoginMutation() {
  return useMutation({
    mutationFn: loginUser,
  })
}

export function useRegisterMutation() {
  return useMutation({
    mutationFn: registerUser,
  })
}
