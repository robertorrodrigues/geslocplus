import { useEffect, useState, type FormEvent } from "react"

import { api } from "./api"
import { formatPrice, PLAN_NAMES, type BillingCycle, type PlanId } from "./plans"

type Administrator = {
  id: string
  full_name: string
  email: string | null
  has_account: boolean
}

type Contract = {
  id: string
  administratorName: string
  administratorEmail: string
  planType: PlanId
  cycle: BillingCycle
  propertyLimit: number
  durationMonths: number
  totalAmount: number
  grossAmount: number
  creditAmount: number
  amountPaid: number | null
  paymentStatus: "pago" | "nao_pago"
  isLegacy: boolean
  createdAt: string
  paidAt: string | null
  startsAt: string | null
  expiresAt: string | null
  cancelledAt: string | null
  endedAt: string | null
}

const cycleLabels: Record<BillingCycle, string> = {
  mensal: "Mensal",
  semestral: "Semestral",
  anual: "Anual",
}

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("pt-BR")
    : "Ainda não definido"

export default function PlatformContracts() {
  const [administrators, setAdministrators] = useState<Administrator[]>([])
  const [contracts, setContracts] = useState<Contract[]>([])
  const [selectedAdministratorId, setSelectedAdministratorId] = useState("")
  const [cycle, setCycle] = useState<BillingCycle>("mensal")
  const [amountPaid, setAmountPaid] = useState("")
  const [startsAt, setStartsAt] = useState("")
  const [expiresAt, setExpiresAt] = useState("")
  const [loading, setLoading] = useState(true)
  const [savingLegacy, setSavingLegacy] = useState(false)
  const [confirmingId, setConfirmingId] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  async function loadData() {
    setLoading(true)
    setError("")
    try {
      const [administratorResult, contractResult] = await Promise.all([
        api<{ administrators: Administrator[] }>("/platform/administrators"),
        api<{ contracts: Contract[] }>("/platform/contracts"),
      ])
      const accountAdministrators =
        administratorResult.administrators.filter((item) => item.has_account)
      setAdministrators(accountAdministrators)
      setSelectedAdministratorId((current) =>
        accountAdministrators.some((item) => item.id === current)
          ? current
          : accountAdministrators[0]?.id || "",
      )
      setContracts(contractResult.contracts)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível carregar os contratos.",
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  async function registerLegacyContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedAdministratorId) return

    setError("")
    setNotice("")
    setSavingLegacy(true)
    try {
      await api(
        `/platform/administrators/${encodeURIComponent(selectedAdministratorId)}/contracts/legacy`,
        {
          method: "POST",
          body: JSON.stringify({
            cycle,
            amountPaid: Number(amountPaid),
            startsAt: new Date(startsAt).toISOString(),
            expiresAt: new Date(expiresAt).toISOString(),
          }),
        },
      )
      setNotice("Contrato existente registrado.")
      setAmountPaid("")
      setStartsAt("")
      setExpiresAt("")
      await loadData()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível registrar o contrato.",
      )
    } finally {
      setSavingLegacy(false)
    }
  }

  async function confirmPayment(contract: Contract) {
    setError("")
    setNotice("")
    setConfirmingId(contract.id)
    try {
      await api(
        `/platform/contracts/${encodeURIComponent(contract.id)}/confirm`,
        { method: "POST" },
      )
      setNotice(`Pagamento de ${contract.administratorName} confirmado.`)
      await loadData()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível confirmar o pagamento.",
      )
    } finally {
      setConfirmingId("")
    }
  }

  return (
    <section className="mt-4 rounded-[28px] border border-[#e1e4dc] bg-[#f8f7f2] p-5 shadow-[0_14px_38px_rgba(22,35,33,.06)] sm:p-8">
      <div className="max-w-[660px]">
        <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#d7624c]">
          Planos e pagamentos
        </p>
        <h2 className="mt-2 text-[30px] font-extrabold tracking-[-.05em] text-[#172321] sm:text-[36px]">
          Contratos
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#748079]">
          Confirme os pagamentos Pix e registre contratos vigentes de contas
          antigas para calcular créditos em migrações entre planos.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-5 rounded-2xl border border-[#f1c8bd] bg-[#fff1ec] px-4 py-3 text-xs font-bold text-[#a84734]"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-5 rounded-2xl border border-[#d7e8dd] bg-[#edf6f0] px-4 py-3 text-xs font-bold text-[#34705d]"
        >
          {notice}
        </p>
      )}

      <form
        onSubmit={registerLegacyContract}
        className="mt-7 space-y-4 rounded-[24px] border border-[#e3e5de] bg-white p-5 sm:p-6"
      >
        <div>
          <h3 className="text-base font-extrabold text-[#20352f]">
            Registrar plano atual de 3 imóveis
          </h3>
          <p className="mt-1 text-xs leading-5 text-[#748079]">
            Cadastre os dados do contrato pago para que o sistema calcule o
            crédito proporcional ao período restante.
          </p>
        </div>
        <label className="block">
          <span className="mb-2 block text-xs font-extrabold text-[#59645f]">
            Administrador
          </span>
          <select
            value={selectedAdministratorId}
            onChange={(event) => setSelectedAdministratorId(event.target.value)}
            required
            disabled={loading || administrators.length === 0}
            className="w-full rounded-2xl border border-[#dfe2db] bg-white px-4 py-3 text-sm font-bold text-[#23312d] outline-none focus:border-[#34705d] disabled:opacity-60"
          >
            <option value="">
              {loading ? "Carregando..." : "Selecione um administrador"}
            </option>
            {administrators.map((administrator) => (
              <option key={administrator.id} value={administrator.id}>
                {administrator.full_name}
                {administrator.email ? ` · ${administrator.email}` : ""}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-xs font-extrabold text-[#59645f]">
              Ciclo do contrato
            </span>
            <select
              value={cycle}
              onChange={(event) =>
                setCycle(event.target.value as BillingCycle)
              }
              className="w-full rounded-2xl border border-[#dfe2db] bg-white px-4 py-3 text-sm font-bold text-[#23312d] outline-none focus:border-[#34705d]"
            >
              {Object.entries(cycleLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-2 block text-xs font-extrabold text-[#59645f]">
              Valor pago (R$)
            </span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={amountPaid}
              onChange={(event) => setAmountPaid(event.target.value)}
              className="w-full rounded-2xl border border-[#dfe2db] bg-white px-4 py-3 text-sm font-bold text-[#23312d] outline-none focus:border-[#34705d]"
            />
          </label>
          <label className="block">
            <span className="mb-2 block text-xs font-extrabold text-[#59645f]">
              Início do período pago
            </span>
            <input
              type="datetime-local"
              required
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
              className="w-full rounded-2xl border border-[#dfe2db] bg-white px-4 py-3 text-sm font-bold text-[#23312d] outline-none focus:border-[#34705d]"
            />
          </label>
          <label className="block">
            <span className="mb-2 block text-xs font-extrabold text-[#59645f]">
              Vencimento atual
            </span>
            <input
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              className="w-full rounded-2xl border border-[#dfe2db] bg-white px-4 py-3 text-sm font-bold text-[#23312d] outline-none focus:border-[#34705d]"
            />
          </label>
        </div>
        {!administrators.length && !loading && (
          <p className="text-xs font-semibold text-[#89938d]">
            Nenhum administrador com conta de acesso disponível.
          </p>
        )}
        <button
          type="submit"
          disabled={loading || savingLegacy || !selectedAdministratorId}
          className="rounded-full bg-[#173e37] px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#24574c] disabled:cursor-wait disabled:opacity-60"
        >
          {savingLegacy ? "Registrando..." : "Registrar contrato legado"}
        </button>
      </form>

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-base font-extrabold text-[#20352f]">
            Contratos e pagamentos
          </h3>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="rounded-full border border-[#dfe2db] bg-white px-4 py-2 text-[10px] font-extrabold text-[#34705d] disabled:opacity-60"
          >
            Atualizar
          </button>
        </div>
        {loading ? (
          <p className="rounded-2xl bg-white p-4 text-xs font-semibold text-[#89938d]">
            Carregando contratos...
          </p>
        ) : contracts.length ? (
          <div className="space-y-3">
            {contracts.map((contract) => {
              const isPending =
                contract.paymentStatus === "nao_pago" && !contract.cancelledAt
              return (
                <article
                  key={contract.id}
                  className="rounded-[22px] border border-[#e3e5de] bg-white p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-[#20352f]">
                        {contract.administratorName}
                      </p>
                      <p className="mt-1 text-[10px] font-semibold text-[#7b8781]">
                        {contract.administratorEmail}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1.5 text-[10px] font-extrabold ${
                        isPending
                          ? "bg-[#fff4df] text-[#94620d]"
                          : contract.paymentStatus === "pago"
                            ? "bg-[#edf6f0] text-[#34705d]"
                            : "bg-[#f0eee7] text-[#77736b]"
                      }`}
                    >
                      {isPending
                        ? "Não pago"
                        : contract.paymentStatus === "pago"
                          ? contract.endedAt
                            ? "Substituído"
                            : contract.cancelledAt
                              ? "Cancelado · em vigência"
                              : "Pago"
                          : "Solicitação cancelada"}
                    </span>
                  </div>
                  <p className="mt-3 text-xs font-bold text-[#42504a]">
                    Plano {PLAN_NAMES[contract.planType]}{" "}
                    · {cycleLabels[contract.cycle]} · {contract.propertyLimit}{" "}
                    imóveis
                  </p>
                  <div className="mt-2 grid gap-1 text-[10px] font-semibold text-[#748079] sm:grid-cols-2">
                    <p>Total: {formatPrice(contract.totalAmount)}</p>
                    <p>Crédito: {formatPrice(contract.creditAmount)}</p>
                    <p>Vigência: {formatDate(contract.startsAt)}</p>
                    <p>Vencimento: {formatDate(contract.expiresAt)}</p>
                    {contract.isLegacy && <p>Contrato registrado manualmente</p>}
                  </div>
                  {isPending && (
                    <button
                      type="button"
                      onClick={() => void confirmPayment(contract)}
                      disabled={confirmingId === contract.id}
                      className="mt-4 rounded-full bg-[#ed765f] px-4 py-2.5 text-[10px] font-extrabold text-white disabled:cursor-wait disabled:opacity-60"
                    >
                      {confirmingId === contract.id
                        ? "Confirmando..."
                        : "Confirmar pagamento Pix"}
                    </button>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-[#d6dbd3] bg-white p-5 text-xs font-semibold text-[#89938d]">
            Ainda não há contratos registrados.
          </p>
        )}
      </div>
    </section>
  )
}
