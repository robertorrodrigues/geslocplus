export type PasswordRequirement = {
  label: string
  met: boolean
}

export function getPasswordRequirements(password: string): PasswordRequirement[] {
  return [
    { label: "Mínimo de 12 caracteres", met: password.length >= 12 },
    { label: "Uma letra maiúscula", met: /[A-Z]/.test(password) },
    { label: "Uma letra minúscula", met: /[a-z]/.test(password) },
    { label: "Um número", met: /\d/.test(password) },
    { label: "Um caractere especial", met: /[^A-Za-z0-9\s]/.test(password) },
  ]
}

export function isStrongPassword(password: string): boolean {
  return getPasswordRequirements(password).every((requirement) => requirement.met)
}
