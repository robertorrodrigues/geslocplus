import { useEffect, useState } from "react"
import QRCode from "qrcode"
import { api } from "./api"
import { createPixPayload } from "./pix"
import {
  formatPrice,
  getMonthlyPlanPrice,
  PLAN_NAMES,
  EXECUTIVE_PROPERTY_LIMIT,
  PRIME_ADDITIONAL_PROPERTY_MONTHLY_PRICE,
  PRIME_BASE_MONTHLY_PRICE,
  PROFESSIONAL_PROPERTY_LIMIT,
  plans,
  type BillingCycle,
  type PlanId,
} from "./plans"

type PixConfig = {
  configured: boolean
  key: string | null
  name: string | null
  city: string | null
}

type ContractType = PlanId

type ContractSummary = {
  id: string
  planType: ContractType
  cycle: BillingCycle
  propertyLimit: number
  durationMonths: number
  totalAmount: number
  grossAmount: number
  creditAmount: number
  amountPaid: number | null
  paymentStatus: "pago" | "nao_pago"
  createdAt: string
  startsAt: string | null
  expiresAt: string | null
  cancelledAt: string | null
}

type ContractState = {
  contract: ContractSummary | null
  pendingContract: ContractSummary | null
  trialEndsAt: string | null
}

type ContractQuote = {
  planType: ContractType
  cycle: BillingCycle
  propertyLimit: number
  durationMonths: number
  grossAmount: number
  creditAmount: number
  amountDue: number
}

type CreatedContract = ContractQuote & {
  id: string
  createdAt: string
  paymentStatus: "nao_pago"
}

const cycleLabels: Record<BillingCycle, string> = {
  mensal: "Mensal",
  semestral: "Semestral",
  anual: "Anual",
}

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("pt-BR") : "Ainda não definido"

export default function BillingPage({
  propertyCount,
  isDataReady,
  onBack,
}: {
  propertyCount: number
  isDataReady: boolean
  onBack: () => void
}) {
  const [planType, setPlanType] = useState<ContractType>(
    propertyCount > EXECUTIVE_PROPERTY_LIMIT
      ? "prime"
      : propertyCount > PROFESSIONAL_PROPERTY_LIMIT
        ? "executivo"
        : "profissional",
  )
  const [primePropertyLimit, setPrimePropertyLimit] = useState(
    Math.max(EXECUTIVE_PROPERTY_LIMIT + 1, propertyCount),
  )
  const cycle: BillingCycle = "mensal"
  const [pixConfig, setPixConfig] = useState<PixConfig | null>(null)
  const [contractState, setContractState] = useState<ContractState | null>(null)
  const [loadingConfig, setLoadingConfig] = useState(true)
  const [loadingContract, setLoadingContract] = useState(true)
  const [quote, setQuote] = useState<ContractQuote | null>(null)
  const [createdContract, setCreatedContract] =
    useState<CreatedContract | null>(null)
  const [qrCode, setQrCode] = useState("")
  const [pixPayload, setPixPayload] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [isQuoting, setIsQuoting] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [contractToCancel, setContractToCancel] =
    useState<ContractSummary | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)

  const propertyLimit =
    planType === "profissional"
      ? PROFESSIONAL_PROPERTY_LIMIT
      : planType === "executivo"
        ? EXECUTIVE_PROPERTY_LIMIT
        : primePropertyLimit
  const minimumPrimePropertyLimit = Math.max(
    EXECUTIVE_PROPERTY_LIMIT + 1,
    propertyCount,
  )
  const selectionIsValid =
    planType === "profissional"
      ? propertyCount <= PROFESSIONAL_PROPERTY_LIMIT
      : planType === "executivo"
        ? propertyCount <= EXECUTIVE_PROPERTY_LIMIT
        : Number.isInteger(primePropertyLimit) &&
          primePropertyLimit >= minimumPrimePropertyLimit

  async function refreshContractState() {
    const result = await api<ContractState>("/billing/contracts/current")
    setContractState(result)
  }

  useEffect(() => {
    let active = true
    api<PixConfig>("/billing/pix-config")
      .then((config) => {
        if (active) setPixConfig(config)
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Não foi possível carregar a configuração do Pix.",
          )
        }
      })
      .finally(() => {
        if (active) setLoadingConfig(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    api<ContractState>("/billing/contracts/current")
      .then((result) => {
        if (active) setContractState(result)
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Não foi possível carregar os dados do contrato.",
          )
        }
      })
      .finally(() => {
        if (active) setLoadingContract(false)
      })

    return () => {
      active = false
    }
  }, [])

  function clearSelection() {
    setQuote(null)
    setCreatedContract(null)
    setQrCode("")
    setPixPayload("")
    setCopied(false)
    setError("")
    setNotice("")
  }

  function choosePlanType(value: ContractType) {
    setPlanType(value)
    clearSelection()
  }

  async function confirmPlan() {
    if (!isDataReady || !selectionIsValid) return
    setError("")
    setNotice("")
    setIsQuoting(true)
    try {
      const result = await api<ContractQuote>("/billing/contracts/quote", {
        method: "POST",
        body: JSON.stringify({ planType, cycle, propertyLimit }),
      })
      setQuote(result)
      setCreatedContract(null)
      setQrCode("")
      setPixPayload("")
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível calcular o valor do plano.",
      )
    } finally {
      setIsQuoting(false)
    }
  }

  async function generatePayment() {
    setError("")
    setNotice("")
    setQrCode("")
    setPixPayload("")
    setCopied(false)

    if (
      !pixConfig?.configured ||
      !pixConfig.key ||
      !pixConfig.name ||
      !pixConfig.city ||
      !quote
    ) {
      setError(
        "Confirme o plano e verifique a configuração do Pix antes de continuar.",
      )
      return
    }

    setIsGenerating(true)
    try {
      let paymentContract = createdContract
      if (!paymentContract) {
        const result = await api<{ contract: CreatedContract }>(
          "/billing/contracts",
          {
            method: "POST",
            body: JSON.stringify({ planType, cycle, propertyLimit }),
          },
        )
        paymentContract = result.contract
        setCreatedContract(paymentContract)
        await refreshContractState()
      }

      if (paymentContract.amountDue <= 0) {
        setNotice(
          "O crédito cobre o valor do novo contrato. A ativação aguarda confirmação da administração da plataforma.",
        )
        return
      }

      const payload = createPixPayload({
        key: pixConfig.key,
        amountInCents: Math.round(paymentContract.amountDue * 100),
        receiverName: pixConfig.name,
        city: pixConfig.city,
      })
      const image = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 256,
      })
      setPixPayload(payload)
      setQrCode(image)
      await refreshContractState()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível gerar o QR Code Pix.",
      )
    } finally {
      setIsGenerating(false)
    }
  }

  async function copyPixPayload() {
    try {
      await navigator.clipboard.writeText(pixPayload)
      setCopied(true)
      setError("")
    } catch {
      setError("Não foi possível copiar. Selecione e copie o código Pix.")
    }
  }

  async function cancelContract() {
    if (!contractToCancel) return
    setError("")
    setIsCancelling(true)
    try {
      await api(
        `/billing/contracts/${encodeURIComponent(contractToCancel.id)}/cancel`,
        { method: "POST" },
      )
      setNotice(
        "Contrato cancelado. O acesso permanece até o fim do período pago.",
      )
      setContractToCancel(null)
      await refreshContractState()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível cancelar o contrato.",
      )
    } finally {
      setIsCancelling(false)
    }
  }

  const contract = contractState?.contract
  const pendingContract = contractState?.pendingContract
  const currentTrialEndsAt = contractState?.trialEndsAt

  return (
    <section className="space-y-5 px-5 pb-10">
      <button
        type="button"
        onClick={onBack}
        className="rounded-full border border-[#dfe2db] bg-white px-4 py-2 text-xs font-extrabold text-[#34705d]"
      >
        Voltar para início
      </button>

      <div>
        <h2 className="text-xl font-extrabold text-[#173e37]">
          Planos e contrato
        </h2>
        <p className="mt-1 text-xs font-semibold text-[#64706a]">
          Pagamento por Pix. A ativação ocorre após confirmação manual.
        </p>
      </div>

      {loadingContract ? (
        <p className="rounded-2xl bg-white p-4 text-xs font-semibold text-[#64706a]">
          Carregando contrato...
        </p>
      ) : contract ? (
        <div className="rounded-2xl border border-[#dce7df] bg-white p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#7b8781]">
            Contrato atual
          </p>
          <p className="mt-1 text-sm font-extrabold text-[#173e37]">
            Plano {PLAN_NAMES[contract.planType]} ·{" "}
            {cycleLabels[contract.cycle]} · {contract.propertyLimit} imóveis
          </p>
          <p className="mt-1 text-xs font-semibold text-[#64706a]">
            {contract.cancelledAt
              ? `Cancelado; acesso até ${formatDate(contract.expiresAt)}`
              : `Pago · vence em ${formatDate(contract.expiresAt)}`}
          </p>
          {!contract.cancelledAt && (
            <button
              type="button"
              onClick={() => setContractToCancel(contract)}
              className="mt-3 rounded-full border border-[#f0d7d0] px-4 py-2 text-[10px] font-extrabold text-[#a84734]"
            >
              Cancelar contrato
            </button>
          )}
        </div>
      ) : currentTrialEndsAt ? (
        <div className="rounded-2xl border border-[#dce7df] bg-white p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#7b8781]">
            Plano Teste · 10 dias
          </p>
          <p className="mt-1 text-sm font-extrabold text-[#173e37]">
            Vencimento do teste: {formatDate(currentTrialEndsAt)}
          </p>
        </div>
      ) : null}

      {pendingContract && (
        <div className="rounded-2xl border border-[#f0dfb8] bg-[#fff9eb] p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#94620d]">
            Pagamento pendente
          </p>
          <p className="mt-1 text-sm font-extrabold text-[#57420e]">
            Plano {PLAN_NAMES[pendingContract.planType]}{" "}
            · {cycleLabels[pendingContract.cycle]} ·{" "}
            {formatPrice(pendingContract.totalAmount)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#806b35]">
            O plano será ativado após confirmação do Pix pela administração.
          </p>
          <button
            type="button"
            onClick={() => setContractToCancel(pendingContract)}
            className="mt-3 rounded-full border border-[#e4d7b4] px-4 py-2 text-[10px] font-extrabold text-[#806b35]"
          >
            Cancelar solicitação
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {plans.map((plan) => {
          const isDisabled =
            (plan.id === "profissional" &&
              propertyCount > PROFESSIONAL_PROPERTY_LIMIT) ||
            (plan.id === "executivo" &&
              propertyCount > EXECUTIVE_PROPERTY_LIMIT)
          return (
            <button
              key={plan.id}
              type="button"
              aria-pressed={planType === plan.id}
              disabled={isDisabled}
              onClick={() => choosePlanType(plan.id)}
              className={`rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                planType === plan.id
                  ? "border-[#173e37] bg-[#e7f0eb]"
                  : "border-[#e5e3dc] bg-white"
              }`}
            >
              <p className="text-sm font-extrabold text-[#20352f]">
                {plan.name}
              </p>
              <p className="mt-1 text-[10px] font-semibold text-[#64706a]">
                {plan.propertyLimit}
              </p>
              <p className="mt-2 text-xs font-extrabold text-[#173e37]">
                {plan.id === "prime"
                  ? `${formatPrice(plan.price)} + R$ 4,00 por imóvel adicional/mês`
                  : `${formatPrice(plan.price)}/mês`}
              </p>
            </button>
          )
        })}
      </div>

      {planType === "prime" && (
        <label className="block rounded-2xl border border-[#e5e3dc] bg-white p-4">
          <span className="text-xs font-extrabold text-[#59645f]">
            Quantidade de imóveis a gerenciar
          </span>
          <input
            type="number"
            min={minimumPrimePropertyLimit}
            step="1"
            value={primePropertyLimit}
            onChange={(event) => {
              const nextValue = Number(event.target.value)
              setPrimePropertyLimit(nextValue)
              clearSelection()
            }}
            className="mt-2 w-full rounded-xl border border-[#dfe2db] px-4 py-3 text-sm font-bold outline-none focus:border-[#34705d]"
          />
          <span className="mt-2 block text-[10px] font-semibold text-[#7b8781]">
            Mínimo: {minimumPrimePropertyLimit} imóveis. Cada imóvel acima de 6
            custa R$ 4,00/mês.
          </span>
        </label>
      )}

      {planType !== "prime" &&
        propertyCount >
          (planType === "profissional"
            ? PROFESSIONAL_PROPERTY_LIMIT
            : EXECUTIVE_PROPERTY_LIMIT) && (
        <p className="rounded-xl bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]">
          A quantidade de imóveis da sua conta ultrapassa o limite deste plano.
          Escolha o próximo nível para continuar.
        </p>
      )}

      {selectionIsValid && (
        <>
          <div className="rounded-2xl border border-[#dce7df] bg-white p-4">
            <p className="text-sm font-extrabold text-[#20352f]">
              {PLAN_NAMES[planType]} · cobrança mensal
            </p>
            <p className="mt-1 text-xs font-semibold text-[#64706a]">
              {propertyLimit} imóveis
              {planType === "prime" &&
                ` · ${formatPrice(PRIME_BASE_MONTHLY_PRICE)} + ${propertyLimit - EXECUTIVE_PROPERTY_LIMIT} × ${formatPrice(PRIME_ADDITIONAL_PROPERTY_MONTHLY_PRICE)}`}
            </p>
            <p className="mt-2 text-lg font-extrabold text-[#173e37]">
              {formatPrice(getMonthlyPlanPrice(planType, propertyLimit))}/mês
            </p>
          </div>

          {!isDataReady && (
            <p className="text-xs font-semibold text-[#64706a]">
              Aguarde o carregamento dos dados da conta.
            </p>
          )}
          {loadingConfig && (
            <p className="text-xs font-semibold text-[#64706a]">
              Carregando configuração do Pix...
            </p>
          )}
          {!loadingConfig && pixConfig && !pixConfig.configured && (
            <p
              role="alert"
              className="rounded-2xl border border-[#f1c8bd] bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
            >
              Configure PIX_RECEIVER_KEY, PIX_RECEIVER_NAME e PIX_RECEIVER_CITY
              no ambiente do servidor para receber pagamentos.
            </p>
          )}

          <button
            type="button"
            onClick={() => void confirmPlan()}
            disabled={!isDataReady || isQuoting || isGenerating}
            className="w-full rounded-xl border border-[#dfe2db] bg-white px-4 py-3 text-xs font-extrabold text-[#34705d] disabled:cursor-wait disabled:opacity-60"
          >
            {isQuoting ? "Calculando..." : "Confirmar plano"}
          </button>
        </>
      )}

      {quote && (
        <div className="rounded-2xl border border-[#dce7df] bg-white p-4">
          <p className="text-sm font-extrabold text-[#173e37]">
            Resumo do contrato
          </p>
          <div className="mt-3 space-y-2 text-xs font-semibold text-[#64706a]">
            <div className="flex justify-between gap-3">
              <span>
                {quote.propertyLimit} imóveis · {cycleLabels[quote.cycle]} (
                {quote.durationMonths}{" "}
                {quote.durationMonths === 1 ? "mês" : "meses"})
              </span>
              <span>{formatPrice(quote.grossAmount)}</span>
            </div>
            {quote.creditAmount > 0 && (
              <div className="flex justify-between gap-3 text-[#34705d]">
                <span>Crédito proporcional do contrato atual</span>
                <span>- {formatPrice(quote.creditAmount)}</span>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-[#eceee9] pt-2 text-sm font-extrabold text-[#173e37]">
              <span>Total a pagar</span>
              <span>{formatPrice(quote.amountDue)}</span>
            </div>
          </div>
          <p className="mt-3 text-[10px] font-semibold leading-relaxed text-[#7b8781]">
            O período de vigência começa após a confirmação manual do pagamento.
          </p>
          <button
            type="button"
            onClick={() => void generatePayment()}
            disabled={
              loadingConfig ||
              isGenerating ||
              !pixConfig?.configured ||
              !isDataReady
            }
            className="primary-button mt-4 disabled:cursor-wait disabled:opacity-50"
          >
            {isGenerating
              ? "Gerando Pix..."
              : `Gerar Pix de ${formatPrice(quote.amountDue)}`}
          </button>
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-[#d7e8dd] bg-[#edf6f0] p-3 text-xs font-bold text-[#34705d]"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
        >
          {error}
        </p>
      )}

      {qrCode && createdContract && (
        <div className="rounded-2xl border border-[#e5e3dc] bg-white p-4 text-center">
          <p className="text-sm font-extrabold text-[#173e37]">
            Plano {PLAN_NAMES[createdContract.planType]}{" "}
            · {createdContract.propertyLimit} imóveis ·{" "}
            {formatPrice(createdContract.amountDue)}
          </p>
          <img
            src={qrCode}
            alt={`QR Code Pix de ${formatPrice(createdContract.amountDue)} para ${pixConfig?.name}`}
            className="mx-auto mt-3 h-64 w-64 max-w-full"
          />
          <p className="mt-2 text-xs font-bold text-[#64706a]">
            Escaneie o QR Code no app do seu banco
          </p>
          <label className="mt-4 block text-left">
            <span className="field-label">Pix copia e cola</span>
            <textarea
              readOnly
              value={pixPayload}
              rows={4}
              className="w-full resize-none rounded-xl border border-[#dfe2db] bg-[#f8f7f2] p-3 text-[10px] font-semibold text-[#35423f]"
            />
          </label>
          <button
            type="button"
            onClick={() => void copyPixPayload()}
            className="mt-3 w-full rounded-xl bg-[#e7f0eb] px-4 py-3 text-xs font-extrabold text-[#34705d]"
          >
            {copied ? "Código copiado" : "Copiar Pix copia e cola"}
          </button>
          <p className="mt-4 rounded-xl bg-[#f7f5ee] p-3 text-left text-[10px] font-semibold leading-relaxed text-[#64706a]">
            O pagamento ficará como não pago até a confirmação pela
            administração da plataforma.
          </p>
        </div>
      )}

      {contractToCancel && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#172321]/55 p-5 backdrop-blur-sm"
          onClick={() => {
            if (!isCancelling) setContractToCancel(null)
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancel-contract-title"
            className="w-full max-w-[360px] rounded-[28px] border border-white/70 bg-[#fbfaf7] p-6 shadow-[0_24px_70px_rgba(15,35,30,.3)]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="cancel-contract-title"
              className="text-xl font-extrabold text-[#173e37]"
            >
              Cancelar contrato?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#59645f]">
              O contrato não será renovado. O acesso permanece até{" "}
              {formatDate(contractToCancel.expiresAt)}.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                autoFocus
                disabled={isCancelling}
                onClick={() => setContractToCancel(null)}
                className="rounded-xl border border-[#dfe2db] bg-white px-4 py-3 text-xs font-extrabold text-[#59645f] disabled:opacity-60"
              >
                Manter contrato
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => void cancelContract()}
                className="rounded-xl bg-[#a84734] px-4 py-3 text-xs font-extrabold text-white disabled:cursor-wait disabled:opacity-60"
              >
                {isCancelling ? "Cancelando..." : "Confirmar cancelamento"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
