export const passwordPolicyMessage =
  "A senha deve ter no mínimo 12 caracteres, incluindo letra maiúscula, letra minúscula, número e caractere especial."

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 12 &&
    password.length <= 128 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9\s]/.test(password)
  )
}
