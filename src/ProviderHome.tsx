import { useEffect, useState } from "react"
import { api, type AppUser } from "./api"
import TaskMessages from "./TaskMessages"

type TaskStatus =
  | "iniciar"
  | "em_andamento"
  | "final_ok"
  | "final_prb"
  | "cancelada"

type ProviderTask = {
  id: string
  name: string
  observation: string | null
  provider_observation: string | null
  property_name: string
  start_at: string | null
  end_at: string | null
  status: TaskStatus
  provider_started: boolean
  images: { id: string; created_at: string }[]
  checklists: {
    id: string
    title: string
    items: {
      id: string
      title: string
      description: string | null
      rule: string | null
      done: boolean
    }[]
  }[]
}

type ProviderNotification = {
  id: string
  title: string
  message: string
  created_at: string
  read_at: string | null
}

const taskStatuses: { value: TaskStatus; label: string }[] = [
  { value: "iniciar", label: "Iniciar" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "final_ok", label: "Finalizada · OK" },
  { value: "final_prb", label: "Finalizada · com problema" },
  { value: "cancelada", label: "Cancelada" },
]

const statusLabel = (status: TaskStatus) =>
  taskStatuses.find((item) => item.value === status)?.label ?? status

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Não informado"

const readImageDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result)
      else reject(new Error("Não foi possível carregar a imagem."))
    }
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."))
    reader.readAsDataURL(file)
  })

export default function ProviderHome({
  user,
  onLogout,
}: {
  user: AppUser
  onLogout: () => void
}) {
  const [tasks, setTasks] = useState<ProviderTask[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<ProviderNotification[]>([])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [notificationsError, setNotificationsError] = useState("")
  const [updatingNotificationId, setUpdatingNotificationId] = useState("")
  const [savedMessage, setSavedMessage] = useState("")
  const [error, setError] = useState("")
  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null
  const unreadNotificationCount = notifications.filter(
    (notification) => !notification.read_at,
  ).length

  async function loadTasks() {
    setError("")
    try {
      const result = await api<{ tasks: ProviderTask[] }>("/provider/tasks")
      setTasks(result.tasks)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível carregar suas tarefas.",
      )
    } finally {
      setLoading(false)
    }
  }

  async function loadNotifications() {
    setNotificationsLoading(true)
    setNotificationsError("")
    try {
      const result = await api<{ notifications: ProviderNotification[] }>(
        "/provider/notifications",
      )
      setNotifications(result.notifications)
    } catch (reason) {
      setNotificationsError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível carregar suas notificações.",
      )
    } finally {
      setNotificationsLoading(false)
    }
  }

  useEffect(() => {
    void loadTasks()
    void loadNotifications()
  }, [])

  async function markNotificationRead(notificationId: string) {
    setUpdatingNotificationId(notificationId)
    setNotificationsError("")
    try {
      const result = await api<{
        notification: { id: string; read_at: string }
      }>(`/provider/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: "PATCH",
      })
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === notificationId
            ? { ...notification, read_at: result.notification.read_at }
            : notification,
        ),
      )
    } catch (reason) {
      setNotificationsError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível atualizar a notificação.",
      )
    } finally {
      setUpdatingNotificationId("")
    }
  }

  async function updateStatus(taskId: string, status: TaskStatus) {
    setUpdating(true)
    setError("")
    try {
      await api(`/provider/tasks/${encodeURIComponent(taskId)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      })
      setTasks((current) =>
        current.map((task) =>
          task.id === taskId
            ? {
                ...task,
                status,
                provider_started: task.provider_started || status !== "iniciar",
              }
            : task,
        ),
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível atualizar o status.",
      )
    } finally {
      setUpdating(false)
    }
  }

  async function updateChecklistItem(
    taskId: string,
    itemId: string,
    completed: boolean,
  ) {
    setUpdating(true)
    setError("")
    try {
      await api(
        `/provider/tasks/${encodeURIComponent(taskId)}/checklist-items/${encodeURIComponent(itemId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ completed }),
        },
      )
      setTasks((current) =>
        current.map((task) =>
          task.id !== taskId
            ? task
            : {
                ...task,
                status: "em_andamento",
                provider_started: true,
                checklists: task.checklists.map((checklist) => ({
                  ...checklist,
                  items: checklist.items.map((item) =>
                    item.id === itemId ? { ...item, done: completed } : item,
                  ),
                })),
              },
        ),
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível atualizar o checklist.",
      )
    } finally {
      setUpdating(false)
    }
  }

  async function uploadImage(taskId: string, file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Selecione uma imagem JPEG, PNG ou WebP.")
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 5 MB.")
      return
    }

    setUploadingImage(true)
    setError("")
    setSavedMessage("")
    try {
      const imageDataUrl = await readImageDataUrl(file)
      const result = await api<{
        image: { id: string; created_at: string }
      }>(`/provider/tasks/${encodeURIComponent(taskId)}/images`, {
        method: "POST",
        body: JSON.stringify({ imageDataUrl }),
      })
      setTasks((current) =>
        current.map((task) =>
          task.id === taskId
            ? { ...task, images: [result.image, ...task.images] }
            : task,
        ),
      )
      setSavedMessage("Imagem adicionada à tarefa.")
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível enviar a imagem.",
      )
    } finally {
      setUploadingImage(false)
    }
  }

  function openTask(task: ProviderTask) {
    setSelectedTaskId(task.id)
    setSavedMessage("")
    setError("")
  }

  function backToProperties() {
    setSelectedTaskId(null)
    setSavedMessage("")
    setError("")
  }

  return (
    <main className="min-h-dvh bg-[#e8e9e4] text-[#172321]">
      <div className="mx-auto min-h-dvh max-w-[760px] bg-[#f8f7f2] px-5 pb-12 pt-6 shadow-[0_0_60px_rgba(22,35,33,.12)] sm:px-8">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold tracking-[.14em] text-[#34705d]">
              STAYWISE · PRESTADOR
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-[-.04em]">
              {selectedTask ? "Checklist da tarefa" : "Imóveis para trabalhar"}
            </h1>
            <p className="mt-1 text-sm font-semibold text-[#78817c]">
              Olá, {user.fullName}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            {selectedTask && (
              <button
                type="button"
                onClick={backToProperties}
                className="rounded-xl border border-[#dfe2db] bg-white px-4 py-2.5 text-xs font-extrabold text-[#34705d]"
              >
                Voltar
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                aria-label={`Notificações${
                  unreadNotificationCount
                    ? `, ${unreadNotificationCount} não lidas`
                    : ""
                }`}
                aria-expanded={notificationsOpen}
                onClick={() => {
                  const willOpen = !notificationsOpen
                  setNotificationsOpen(willOpen)
                  if (willOpen) void loadNotifications()
                }}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#dfe2db] bg-white text-[#34705d] transition hover:bg-[#f1f5f1]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-5 w-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
                  />
                </svg>
                {unreadNotificationCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d7624c] px-1 text-[9px] font-extrabold text-white"
                  >
                    {unreadNotificationCount > 9
                      ? "9+"
                      : unreadNotificationCount}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <section
                  aria-label="Notificações recebidas"
                  className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-[20px] border border-[#e1e4dc] bg-white shadow-[0_16px_40px_rgba(22,35,33,.18)]"
                >
                  <header className="flex items-center justify-between border-b border-[#eceee9] px-4 py-3">
                    <h2 className="text-sm font-extrabold text-[#20352f]">
                      Notificações
                    </h2>
                    <button
                      type="button"
                      aria-label="Fechar notificações"
                      onClick={() => setNotificationsOpen(false)}
                      className="rounded-lg px-2 py-1 text-xs font-extrabold text-[#78817c] hover:bg-[#f5f6f2]"
                    >
                      Fechar
                    </button>
                  </header>
                  {notificationsError && (
                    <div
                      role="alert"
                      className="border-b border-[#f1c8bd] bg-[#fff1ec] px-4 py-3 text-xs font-semibold text-[#a84734]"
                    >
                      <p>{notificationsError}</p>
                      <button
                        type="button"
                        onClick={() => void loadNotifications()}
                        className="mt-1 font-extrabold underline"
                      >
                        Tentar novamente
                      </button>
                    </div>
                  )}
                  {notificationsLoading ? (
                    <p className="px-4 py-6 text-center text-xs font-semibold text-[#89938d]">
                      Carregando notificações...
                    </p>
                  ) : notifications.length ? (
                    <div className="max-h-[min(60vh,26rem)] overflow-y-auto">
                      {notifications.map((notification) => (
                        <article
                          key={notification.id}
                          className={`border-b border-[#eef0ea] px-4 py-3 last:border-b-0 ${
                            notification.read_at ? "bg-white" : "bg-[#f5f9f5]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="break-words text-xs font-extrabold text-[#25342e]">
                                {notification.title}
                              </h3>
                              <p className="mt-1 break-words text-xs leading-5 text-[#65726c]">
                                {notification.message}
                              </p>
                              <p className="mt-2 text-[10px] font-semibold text-[#89938d]">
                                {formatDate(notification.created_at)}
                              </p>
                            </div>
                            {!notification.read_at && (
                              <button
                                type="button"
                                aria-label={`Marcar como lida: ${notification.title}`}
                                onClick={() =>
                                  void markNotificationRead(notification.id)
                                }
                                disabled={
                                  updatingNotificationId === notification.id
                                }
                                className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-extrabold text-[#34705d] hover:bg-[#eaf2eb] disabled:opacity-50"
                              >
                                {updatingNotificationId === notification.id
                                  ? "Salvando..."
                                  : "Lida"}
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="px-4 py-7 text-center text-xs font-semibold text-[#89938d]">
                      Você ainda não recebeu notificações.
                    </p>
                  )}
                </section>
              )}
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl border border-[#dfe2db] bg-white px-4 py-2.5 text-xs font-extrabold text-[#34705d]"
            >
              Sair
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border border-[#f1c8bd] bg-[#fff1ec] p-4 text-sm font-bold text-[#a84734]"
          >
            {error}
            <button
              type="button"
              onClick={() => void loadTasks()}
              className="ml-2 underline"
            >
              Tentar novamente
            </button>
          </div>
        )}
        {loading ? (
          <p className="text-sm font-semibold text-[#78817c]">
            Carregando tarefas...
          </p>
        ) : !tasks.length ? (
          <div className="rounded-[24px] border border-[#e5e3dc] bg-white p-6 text-center">
            <p className="font-extrabold">Nenhuma tarefa atribuída</p>
            <p className="mt-2 text-sm font-medium text-[#78817c]">
              As tarefas atribuídas a você aparecerão aqui.
            </p>
          </div>
        ) : selectedTask ? (
          <article className="rounded-[24px] border border-[#e5e3dc] bg-white p-5 shadow-sm">
            <p className="text-sm font-bold text-[#34705d]">
              {selectedTask.property_name}
            </p>
            <h2 className="mt-1 text-xl font-extrabold">{selectedTask.name}</h2>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[#68736d]">
                Início: {formatDate(selectedTask.start_at)}
              </p>
              <label className="flex items-center gap-2 text-xs font-bold text-[#59645f]">
                Status
                <select
                  aria-label={`Status da tarefa ${selectedTask.name}`}
                  value={selectedTask.status}
                  disabled={updating}
                  onChange={(event) =>
                    void updateStatus(
                      selectedTask.id,
                      event.target.value as TaskStatus,
                    )
                  }
                  className="rounded-xl border border-[#dfe2db] bg-[#f8f7f2] px-3 py-2 text-xs font-extrabold text-[#34705d] disabled:opacity-60"
                >
                  {taskStatuses.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {selectedTask.observation && (
              <p className="mt-4 rounded-xl bg-[#f8f7f2] p-3 text-sm leading-relaxed text-[#59645f]">
                <span className="mb-1 block text-[10px] font-extrabold uppercase tracking-wide text-[#78817c]">
                  Orientação do administrador
                </span>
                {selectedTask.observation}
              </p>
            )}
            {selectedTask.status !== "iniciar" && (
              <TaskMessages
                taskId={selectedTask.id}
                endpoint="/provider/tasks"
                legacyObservation={selectedTask.provider_observation}
                defaultOpen
              />
            )}
            {(selectedTask.status !== "iniciar" || !!selectedTask.images.length) && (
              <section className="mt-5 border-t border-[#eeece6] pt-4">
                <h3 className="text-sm font-extrabold">
                  Imagens de evidência ({selectedTask.images.length}/10)
                </h3>
                {selectedTask.status !== "iniciar" && (
                  <label className="mt-3 inline-flex cursor-pointer items-center rounded-xl border border-[#dfe2db] bg-[#f8f7f2] px-4 py-2.5 text-xs font-extrabold text-[#34705d]">
                    {uploadingImage ? "Enviando..." : "Adicionar imagem"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage || selectedTask.images.length >= 10}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0]
                        event.currentTarget.value = ""
                        if (file) void uploadImage(selectedTask.id, file)
                      }}
                      className="sr-only"
                    />
                  </label>
                )}
                {!!selectedTask.images.length && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedTask.images.map((image, index) => (
                      <a
                        key={image.id}
                        href={`/api/provider/tasks/${encodeURIComponent(selectedTask.id)}/images/${encodeURIComponent(image.id)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block h-20 w-20 overflow-hidden rounded-xl border border-[#dfe2db]"
                      >
                        <img
                          src={`/api/provider/tasks/${encodeURIComponent(selectedTask.id)}/images/${encodeURIComponent(image.id)}`}
                          alt={`Evidência ${index + 1} da tarefa`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </section>
            )}
            {selectedTask.checklists.map((checklist) => (
              <section
                key={checklist.id}
                className="mt-5 border-t border-[#eeece6] pt-4"
              >
                <h3 className="text-sm font-extrabold">{checklist.title}</h3>
                <div className="mt-2 space-y-2">
                  {checklist.items.map((item) => (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-start gap-3 rounded-xl bg-[#f8f7f2] p-3"
                    >
                      <input
                        type="checkbox"
                        checked={item.done}
                        disabled={updating}
                        onChange={(event) =>
                          void updateChecklistItem(
                            selectedTask.id,
                            item.id,
                            event.target.checked,
                          )
                        }
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#173e37]"
                      />
                      <span className="min-w-0">
                        <span
                          className={`block text-sm font-bold ${
                            item.done
                              ? "text-[#8a928f] line-through"
                              : "text-[#384540]"
                          }`}
                        >
                          {item.title}
                        </span>
                        {(item.description || item.rule) && (
                          <span className="mt-1 block text-xs leading-relaxed text-[#78817c]">
                            {[item.description, item.rule]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                  {!checklist.items.length && (
                    <p className="text-xs text-[#78817c]">
                      Este checklist não contém itens.
                    </p>
                  )}
                </div>
              </section>
            ))}
            {!selectedTask.checklists.length && (
              <p className="mt-5 rounded-xl bg-[#f8f7f2] p-3 text-sm text-[#78817c]">
                Esta tarefa não possui checklists associados.
              </p>
            )}
          </article>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => openTask(task)}
                className="w-full rounded-[22px] border border-[#e5e3dc] bg-white p-5 text-left shadow-sm transition hover:border-[#9cb5ab]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-extrabold">{task.property_name}</p>
                    <p className="mt-1 text-sm font-bold text-[#59645f]">
                      {task.name}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#e7f0eb] px-3 py-1 text-[10px] font-extrabold text-[#34705d]">
                    {statusLabel(task.status)}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs font-semibold text-[#68736d]">
                  <span>Início: {formatDate(task.start_at)}</span>
                  <span className="font-extrabold text-[#34705d]">
                    Abrir checklist →
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
