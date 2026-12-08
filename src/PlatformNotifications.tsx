import { useEffect, useState, type FormEvent } from "react"

import { api } from "./api"

const channels = [
  { value: "email", label: "E-mail" },

  { value: "whatsapp", label: "WhatsApp" },

  { value: "sms", label: "SMS" },

  { value: "system", label: "Sistema" },
] as const

const statuses = [
  { value: "active", label: "Ativa" },

  { value: "inactive", label: "Inativa" },

  { value: "blocked", label: "Bloqueada" },
] as const

const eventLabels = {
  task_created: "Ao criar uma tarefa",
} as const

type Channel = typeof channels[number]["value"]

type NotificationStatus = typeof statuses[number]["value"]

type NotificationEvent = keyof typeof eventLabels

type NotificationRule = {
  id: string

  name: string

  sender: "administrator" | "system"

  recipient: "task_executor" | "property_administrator"

  channels: Channel[]

  text: string

  event: NotificationEvent

  status: NotificationStatus
}

type NotificationForm = Omit<NotificationRule, "id">

const emptyForm: NotificationForm = {
  name: "",

  sender: "administrator",

  recipient: "task_executor",

  channels: ["system"],

  text: "Tem uma nova tarefa para você - {{property}} - {{task}} - {{createdAt}}",

  event: "task_created",

  status: "active",
}

const statusStyles: Record<NotificationStatus, string> = {
  active: "bg-[#edf6f0] text-[#34705d]",

  inactive: "bg-[#f0eee7] text-[#77736b]",

  blocked: "bg-[#fff1ec] text-[#a84734]",
}

export default function PlatformNotifications() {
  const [rules, setRules] = useState<NotificationRule[]>([])

  const [form, setForm] = useState<NotificationForm>(emptyForm)

  const [editingId, setEditingId] = useState("")

  const [loading, setLoading] = useState(true)

  const [saving, setSaving] = useState(false)

  const [error, setError] = useState("")

  const [notice, setNotice] = useState("")

  async function loadRules() {
    setLoading(true)

    setError("")

    try {
      const result = await api<{ notifications: NotificationRule[] }>(
        "/platform/notifications",
      )

      setRules(result.notifications)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível carregar as notificações.",
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadRules()
  }, [])

  function startNewRule() {
    setEditingId("")

    setForm({ ...emptyForm, channels: [...emptyForm.channels] })

    setError("")

    setNotice("")
  }

  function editRule(rule: NotificationRule) {
    const { id, ...values } = rule

    setEditingId(id)

    setForm({ ...values, channels: [...values.channels] })

    setError("")

    setNotice("")
  }

  function toggleChannel(channel: Channel) {
    setForm((current) => ({
      ...current,

      channels: current.channels.includes(channel)
        ? current.channels.filter((item) => item !== channel)
        : [...current.channels, channel],
    }))
  }

  async function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setError("")

    setNotice("")

    if (!form.channels.length) {
      setError("Selecione ao menos um meio de envio.")

      return
    }

    setSaving(true)

    try {
      const path = editingId
        ? `/platform/notifications/${encodeURIComponent(editingId)}`
        : "/platform/notifications"

      await api(path, {
        method: editingId ? "PATCH" : "POST",

        body: JSON.stringify(form),
      })

      await loadRules()

      setEditingId("")

      setForm({ ...emptyForm, channels: [...emptyForm.channels] })

      setNotice(
        editingId
          ? "Configuração de notificação atualizada."
          : "Configuração de notificação criada.",
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível salvar a configuração.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="mt-4 rounded-[28px] border border-[#e1e4dc] bg-[#f8f7f2] p-5 shadow-[0_14px_38px_rgba(22,35,33,.06)] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[660px]">
          <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#d7624c]">
            Comunicação da plataforma
          </p>
          <h2 className="mt-2 text-[30px] font-extrabold tracking-[-.05em] text-[#172321] sm:text-[36px]">
            Notificações
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#748079]">
            Configure o evento, os destinatários, os canais e o texto das
            notificações da plataforma.
          </p>
        </div>
        <button
          type="button"
          onClick={startNewRule}
          className="rounded-full bg-[#173e37] px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#24574c]"
        >
          Nova notificação
        </button>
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

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[.9fr_1.1fr]">
        <section className="rounded-[24px] border border-[#e3e5de] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-extrabold text-[#20352f]">
              Regras cadastradas
            </h3>
            <span className="rounded-full bg-[#edf4ef] px-3 py-1.5 text-[10px] font-extrabold text-[#34705d]">
              {rules.length}
            </span>
          </div>
          {loading ? (
            <p className="mt-5 text-xs font-semibold text-[#89938d]">
              Carregando configurações...
            </p>
          ) : rules.length ? (
            <div className="mt-4 space-y-3">
              {rules.map((rule) => (
                <article
                  key={rule.id}
                  className={`rounded-[18px] border p-4 ${
                    editingId === rule.id
                      ? "border-[#34705d] bg-[#f7faf7]"
                      : "border-[#e5e8e1] bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="break-words text-sm font-extrabold text-[#25342e]">
                        {rule.name}
                      </h4>
                      <p className="mt-1 text-[10px] font-semibold text-[#7b8781]">
                        {eventLabels[rule.event]}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-[9px] font-extrabold ${statusStyles[rule.status]}`}
                    >
                      {statuses.find((item) => item.value === rule.status)
                        ?.label || rule.status}
                    </span>
                  </div>
                  <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#65726c]">
                    {rule.text}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-bold text-[#87918b]">
                      {rule.channels

                        .map(
                          (channel) =>
                            channels.find((item) => item.value === channel)
                              ?.label || channel,
                        )

                        .join(" · ")}
                    </p>
                    <button
                      type="button"
                      onClick={() => editRule(rule)}
                      className="text-[10px] font-extrabold text-[#34705d] underline"
                    >
                      Editar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-5 rounded-2xl border border-dashed border-[#d6dbd3] px-4 py-7 text-center text-xs font-semibold text-[#89938d]">
              Nenhuma regra cadastrada. Crie uma notificação para começar.
            </p>
          )}
          {error && !rules.length && !loading && (
            <button
              type="button"
              onClick={() => void loadRules()}
              className="mt-3 text-xs font-extrabold text-[#34705d] underline"
            >
              Tentar novamente
            </button>
          )}
        </section>

        <form
          onSubmit={saveRule}
          className="space-y-4 rounded-[24px] border border-[#e3e5de] bg-white p-5 sm:p-6"
        >
          <div>
            <h3 className="text-base font-extrabold text-[#20352f]">
              {editingId ? "Editar notificação" : "Criar notificação"}
            </h3>
            <p className="mt-1 text-xs leading-5 text-[#748079]">
              Defina os dados usados para identificar e compor o aviso.
            </p>
          </div>

          <FormInput
            id="notification-name"
            label="Nome da notificação"
            value={form.name}
            onChange={(name) => setForm((current) => ({ ...current, name }))}
            placeholder="Ex.: Nova tarefa"
            required
            maxLength={120}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormSelect
              id="notification-sender"
              label="Emissor"
              value={form.sender}
              onChange={(sender) =>
                setForm((current) => ({
                  ...current,

                  sender: sender as NotificationForm["sender"],
                }))
              }
              options={[
                { value: "administrator", label: "Administrador" },

                { value: "system", label: "Sistema" },
              ]}
            />
            <FormSelect
              id="notification-recipient"
              label="Notificado"
              value={form.recipient}
              onChange={(recipient) =>
                setForm((current) => ({
                  ...current,

                  recipient: recipient as NotificationForm["recipient"],
                }))
              }
              options={[
                { value: "task_executor", label: "Executor da tarefa" },

                {
                  value: "property_administrator",

                  label: "Administrador do imóvel",
                },
              ]}
            />
          </div>

          <fieldset>
            <legend className="mb-2 block text-xs font-extrabold text-[#59645f]">
              Meio de envio
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {channels.map((channel) => (
                <label
                  key={channel.value}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e5e8e1] px-3 py-2.5 text-xs font-bold text-[#42504a]"
                >
                  <input
                    type="checkbox"
                    checked={form.channels.includes(channel.value)}
                    onChange={() => toggleChannel(channel.value)}
                    className="h-4 w-4 accent-[#173e37]"
                  />
                  {channel.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="notification-text"
              className="mb-2 block text-xs font-extrabold text-[#59645f]"
            >
              Texto da notificação
            </label>
            <textarea
              id="notification-text"
              required
              maxLength={2000}
              rows={4}
              value={form.text}
              onChange={(event) =>
                setForm((current) => ({ ...current, text: event.target.value }))
              }
              className="w-full resize-y rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold text-[#172321] outline-none transition focus:border-[#34705d] focus:ring-2 focus:ring-[#34705d]/10"
            />
            <p className="mt-2 text-[10px] leading-5 text-[#89938d]">
              Campos disponíveis: <code>{"{{property}}"}</code> imóvel,{" "}
              <code>{"{{task}}"}</code> título da tarefa e{" "}
              <code>{"{{createdAt}}"}</code> data de criação.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormSelect
              id="notification-event"
              label="Regra"
              value={form.event}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,

                  event: event as NotificationEvent,
                }))
              }
              options={Object.entries(eventLabels).map(([value, label]) => ({
                value,

                label,
              }))}
            />
            <FormSelect
              id="notification-status"
              label="Status"
              value={form.status}
              onChange={(status) =>
                setForm((current) => ({
                  ...current,

                  status: status as NotificationStatus,
                }))
              }
              options={statuses.map(({ value, label }) => ({ value, label }))}
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            {editingId && (
              <button
                type="button"
                onClick={startNewRule}
                disabled={saving}
                className="rounded-full border border-[#dfe2db] px-5 py-3 text-xs font-extrabold text-[#59645f] transition hover:bg-[#f5f6f2] disabled:opacity-60"
              >
                Cancelar edição
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#ed765f] px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#df6954] disabled:cursor-wait disabled:opacity-60"
            >
              {saving
                ? "Salvando..."
                : editingId
                  ? "Salvar alterações"
                  : "Criar notificação"}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}

function FormInput({
  id,

  label,

  value,

  onChange,

  placeholder,

  required = false,

  maxLength,
}: {
  id: string

  label: string

  value: string

  onChange: (value: string) => void

  placeholder?: string

  required?: boolean

  maxLength: number
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-2 block text-xs font-extrabold text-[#59645f]">
        {label}
      </span>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
        className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold text-[#172321] outline-none transition placeholder:text-[#a8adaa] focus:border-[#34705d] focus:ring-2 focus:ring-[#34705d]/10"
      />
    </label>
  )
}

function FormSelect({
  id,

  label,

  value,

  onChange,

  options,
}: {
  id: string

  label: string

  value: string

  onChange: (value: string) => void

  options: { value: string; label: string }[]
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-2 block text-xs font-extrabold text-[#59645f]">
        {label}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-2xl border border-[#dfe2db] bg-white px-4 py-3.5 text-sm font-bold text-[#23312d] outline-none transition focus:border-[#34705d] focus:ring-2 focus:ring-[#34705d]/10"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
