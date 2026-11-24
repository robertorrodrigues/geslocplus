export type PlanId = "mensal" | "semestral" | "anual"

export const MAX_PROPERTIES_PER_ACCOUNT = 3

export type Plan = {
  id: PlanId
  name: string
  price: number
  cadence: string
  description: string
  featured?: boolean
}

export const plans: Plan[] = [
  {
    id: "mensal",
    name: "Mensal",
    price: 20,
    cadence: "por mês",
    description: "Flexibilidade para começar",
  },
  {
    id: "semestral",
    name: "Semestral",
    price: 90,
    cadence: "a cada 6 meses",
    description: "Economize R$ 30 no período",
    featured: true,
  },
  {
    id: "anual",
    name: "Anual",
    price: 144,
    cadence: "por ano",
    description: "Economize R$ 96 no ano",
  },
]

export const formatPrice = (price: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2,
  }).format(price)
