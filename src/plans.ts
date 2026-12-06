export type PlanId = "profissional" | "executivo" | "prime"
export type BillingCycle = "mensal" | "semestral" | "anual"

export const PROFESSIONAL_PROPERTY_LIMIT = 3
export const EXECUTIVE_PROPERTY_LIMIT = 6
export const PROFESSIONAL_MONTHLY_PRICE = 22
export const EXECUTIVE_MONTHLY_PRICE = 32
export const PRIME_BASE_MONTHLY_PRICE = 32
export const PRIME_ADDITIONAL_PROPERTY_MONTHLY_PRICE = 4

export type Plan = {
  id: PlanId
  name: string
  price: number
  cadence: string
  description: string
  propertyLimit: string
  features: string[]
  featured?: boolean
}

export const plans: Plan[] = [
  {
    id: "profissional",
    name: "Plano Profissional",
    price: PROFESSIONAL_MONTHLY_PRICE,
    cadence: "por mês",
    description:
      "Ideal para proprietários que administram até 3 imóveis e desejam organizar locações, contratos, despesas e recebimentos em um único lugar.",
    propertyLimit: "Até 3 imóveis",
    features: [
      "Cadastro de até 3 imóveis",
      "Controle de contratos e locatários",
      "Gestão financeira básica",
      "Armazenamento de documentos",
      "Alertas de vencimentos",
    ],
  },
  {
    id: "executivo",
    name: "Plano Executivo",
    price: EXECUTIVE_MONTHLY_PRICE,
    cadence: "por mês",
    description:
      "Perfeito para investidores e administradores que possuem até 6 imóveis e precisam de mais controle sobre sua operação.",
    propertyLimit: "Até 6 imóveis",
    features: [
      "Cadastro de até 6 imóveis",
      "Todos os recursos do Plano Profissional",
      "Relatórios financeiros consolidados",
      "Controle avançado de receitas e despesas",
      "Acompanhamento de rentabilidade por imóvel",
    ],
    featured: true,
  },
  {
    id: "prime",
    name: "Plano Prime",
    price: PRIME_BASE_MONTHLY_PRICE,
    cadence: "+ R$ 4,00 por imóvel adicional/mês",
    description:
      "Desenvolvido para quem possui uma carteira maior de imóveis e busca escalabilidade, automação e visão completa do patrimônio.",
    propertyLimit: "Mais de 6 imóveis",
    features: [
      "Mais de 6 imóveis cadastrados",
      "Gestão ilimitada do portfólio imobiliário",
      "Todos os recursos do Plano Executivo",
      "Controle centralizado de contratos e locações",
      "Módulo financeiro avançado",
      "Integração com pagamentos e repasses de comissões",
      "7 imóveis: R$ 36,00/mês · 10: R$ 48,00/mês",
      "15 imóveis: R$ 68,00/mês · 20: R$ 88,00/mês",
      "Quanto maior a carteira, menor o custo por imóvel administrado.",
    ],
  },
]

export const PLAN_NAMES: Record<PlanId, string> = {
  profissional: "Profissional",
  executivo: "Executivo",
  prime: "Prime",
}

export const formatPrice = (price: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2,
  }).format(price)

export const getMonthlyPlanPrice = (
  planId: PlanId,
  propertyLimit: number,
) => {
  if (planId === "profissional") return PROFESSIONAL_MONTHLY_PRICE
  if (planId === "executivo") return EXECUTIVE_MONTHLY_PRICE
  return (
    PRIME_BASE_MONTHLY_PRICE +
    Math.max(0, propertyLimit - EXECUTIVE_PROPERTY_LIMIT) *
      PRIME_ADDITIONAL_PROPERTY_MONTHLY_PRICE
  )
}
