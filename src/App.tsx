import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react"
import QRCode from "qrcode"
import { api, ApiError, initials, type AppUser } from "./api"
import BillingPage from "./BillingPage"
import Login from "./Login"
import PlatformAdminHome from "./PlatformAdminHome"
import PasswordChange from "./PasswordChange"
import ProviderHome from "./ProviderHome"
import { createPixPayload } from "./pix"
import TaskMessages from "./TaskMessages"

type IconName = "home" | "building" | "check" | "users" | "bell" | "chevron" | "arrow" | "calendar" | "clock" | "pin" | "more" | "plus" | "search" | "filter" | "bed" | "sparkle" | "tool" | "key" | "wallet" | "briefcase" | "close" | "userPlus" | "clipboard"

const paths: Record<IconName, React.ReactNode> = {
  home: (
    <>
      <path d="m3 11 9-8 9 8" />
      <path d="M5 10v10h14V10M9 20v-6h6v6" />
    </>
  ),
  building: (
    <>
      <path d="M4 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M16 8h3a1 1 0 0 1 1 1v12M8 7h4M8 11h4M8 15h4M3 21h18" />
    </>
  ),
  check: (
    <>
      <path d="M20 6 9 17l-5-5" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </>
  ),
  chevron: <path d="m9 18 6-6-6-6" />,
  arrow: (
    <>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  filter: (
    <>
      <path d="M4 6h16M7 12h10M10 18h4" />
    </>
  ),
  bed: (
    <>
      <path d="M3 18v-7h18v7M3 15h18M6 11V7h5a3 3 0 0 1 3 3v1M3 20v-2M21 20v-2" />
    </>
  ),
  sparkle: (
    <>
      <path d="m12 3 1.3 4.2L17 9l-3.7 1.8L12 15l-1.3-4.2L7 9l3.7-1.8L12 3ZM5 15l.7 2.3L8 18l-2.3.7L5 21l-.7-2.3L2 18l2.3-.7L5 15ZM19 13l.6 1.4L21 15l-1.4.6L19 17l-.6-1.4L17 15l1.4-.6L19 13Z" />
    </>
  ),
  tool: (
    <>
      <path d="M14.7 6.3a4 4 0 0 0-5-5L12 3.6 9.6 6 7.3 3.7a4 4 0 0 0 5 5L20 16.4a2 2 0 0 1-2.8 2.8L9.5 11.5" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M15 8l2 2M18 5l2 2" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 5h14a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12" />
      <path d="M20 11h-5a2 2 0 0 0 0 4h5" />
    </>
  ),
  briefcase: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12M18 6 6 18" />
    </>
  ),
  userPlus: (
    <>
      <path d="M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8" cy="7" r="4" />
      <path d="M19 8v6M16 11h6" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V2h6v2M9 9h6M9 13h6M9 17h4" />
    </>
  ),
}

function Icon({
  name,
  size = 20,
  className = "",
}: {
  name: IconName
  size?: number
  className?: string
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

type Property = {
  id: string
  name: string
  address: string
  postalCode: string
  city: string
  state: string
  location: string
  status: string
  image: string
  imageUrl: string | null
  equipmentCount: number
  owners: { id: string; name: string }[]
}

type Task = {
  id: string
  icon: IconName
  title: string
  place: string
  time: string
  tone: string
  done: boolean
  category: string
}

type OperationTaskStatus =
  | "iniciar"
  | "em_andamento"
  | "final_ok"
  | "final_prb"
  | "cancelada"

type OperationChecklistItem = {
  id: string
  title: string
  description: string | null
  rule: string | null
  done: boolean
}

type OperationChecklist = {
  id: string
  source_checklist_id: string
  title: string
  items: OperationChecklistItem[]
}

type OperationTaskImage = {
  id: string
  created_at: string
}

type OperationTask = {
  id: string
  name: string
  observation: string
  provider_observation: string | null
  property_id: string
  property_name: string
  start_at: string | null
  end_at: string | null
  status: OperationTaskStatus
  provider_started: boolean
  executor_type: "administrator" | "provider"
  executor_id: string
  executor_name: string
  checklists: OperationChecklist[]
  images: OperationTaskImage[]
}

type Person = {
  id: string
  name: string
  initials: string
  role: string
  email: string
  phone: string
  address: string
  city: string
  state: string
  cpfCnpj: string
  pixCode: string
  color: string
  kind: "administrator" | "proxy" | "provider"
  isArchived: boolean
  hasPlatformUser: boolean
}

type Dashboard = {
  properties: number
  propertyLimit: number
  pendingTasks: number
  completedTasks: number
}

type PropertyResponse = {
  id: string
  name: string | null
  address: string | null
  postal_code: string | null
  city: string | null
  state: string | null
  image_url: string | null
  equipment_count: number
  owners: { id: string; name: string }[]
}

type EquipmentPhoto = {
  id: string
  url: string
}

type EquipmentRecord = {
  id: string
  name: string
  description: string
  observation: string
  photos: EquipmentPhoto[]
}

type PersonResponse = {
  id: string
  full_name: string
  kind: Person["kind"]
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  cpf_cnpj: string | null
  pix_code: string | null
  is_archived: boolean
  has_platform_user: boolean
}

type TaskResponse = {
  id: string
  title: string
  category: string
  due_at: string | null
  property_name: string
  done: boolean
}

type OperationTaskPayload = {
  name: string
  observation: string
  propertyId: string
  startAt: string | null
  endAt: string | null
  executorType: "administrator" | "provider"
  executorId: string
  checklistIds: string[]
}

type ChecklistTemplateItem = {
  id: string
  title: string
  description: string | null
  rule: string | null
}

type ChecklistTemplate = {
  id: string
  title: string
  description: string | null
  items: ChecklistTemplateItem[]
}

type PersonalChecklist = {
  id: string
  title: string
  status: string
  source_template_id: string | null
  items: ChecklistTemplateItem[]
}

const emptyDashboard: Dashboard = {
  properties: 0,
  propertyLimit: 3,
  pendingTasks: 0,
  completedTasks: 0,
}

const fallbackImage =
  "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=80"

const taskAppearance: Record<string, { icon: IconName; tone: string }> = {
  check_in: { icon: "key", tone: "purple" },
  check_out: { icon: "bed", tone: "orange" },
  cleaning: { icon: "sparkle", tone: "green" },
  inspection: { icon: "clipboard", tone: "green" },
  maintenance: { icon: "tool", tone: "orange" },
  other: { icon: "check", tone: "green" },
}

const operationTaskStatuses: {
  value: OperationTaskStatus
  label: string
}[] = [
  { value: "iniciar", label: "Iniciar" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "final_ok", label: "Finalizada · OK" },
  { value: "final_prb", label: "Finalizada · com problema" },
  { value: "cancelada", label: "Cancelada" },
]

const isTaskCompleted = (status: OperationTaskStatus) =>
  status === "final_ok" || status === "final_prb"

const isTaskPending = (status: OperationTaskStatus) =>
  status !== "final_ok" && status !== "final_prb" && status !== "cancelada"

const formatTaskSchedule = (startAt: string | null, endAt: string | null) => {
  const format = (value: string) =>
    new Date(value).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    })
  if (startAt && endAt) return `${format(startAt)} – ${format(endAt)}`
  if (startAt) return `Início: ${format(startAt)}`
  if (endAt) return `Fim: ${format(endAt)}`
  return "Sem data definida"
}

const formatTaskTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Sem horário"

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

type Tab = "home" | "properties" | "operation" | "people" | "billing"

export default function App() {
  const [tab, setTab] = useState<Tab>("home")
  const [user, setUser] = useState<AppUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMessage, setAuthMessage] = useState("")
  const [properties, setProperties] = useState<Property[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [operationTasks, setOperationTasks] = useState<OperationTask[]>([])
  const [checklists, setChecklists] = useState<PersonalChecklist[]>([])
  const [checklistTemplates, setChecklistTemplates] = useState<
    ChecklistTemplate[]
  >([])
  const [people, setPeople] = useState<Person[]>([])
  const [dashboard, setDashboard] = useState(emptyDashboard)
  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState("")
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(
    null,
  )
  const [editingProperty, setEditingProperty] = useState<Property | null>(null)
  const [editingPerson, setEditingPerson] = useState<Person | null>(null)
  const [taskEditorOpen, setTaskEditorOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<OperationTask | null>(null)
  const [equipmentProperty, setEquipmentProperty] = useState<Property | null>(
    null,
  )
  const [showAdd, setShowAdd] = useState(false)
  const [notice, setNotice] = useState("")
  const [personFilter, setPersonFilter] = useState("Todos")
  const [operationFilter, setOperationFilter] = useState("Tarefas")
  const [focusedOperationTaskId, setFocusedOperationTaskId] = useState<
    string | null
  >(null)
  const [activationCredentials, setActivationCredentials] = useState<{
    fullName: string
    email: string
    temporaryPassword: string
  } | null>(null)

  useEffect(() => {
    api<{ user: AppUser | null }>("/auth/me")
      .then(({ user: sessionUser }) => {
        if (sessionUser) setUser(sessionUser)
      })
      .catch((error: unknown) => {
        setAuthMessage(
          error instanceof ApiError && error.status !== 401
            ? error.message
            : "Não foi possível conectar à API. Verifique se o servidor está em execução.",
        )
      })
      .finally(() => setAuthLoading(false))
  }, [])

  async function loadAppData() {
    setDataLoading(true)
    setDataError("")
    try {
      const [
        propertyResult,
        peopleResult,
        taskResult,
        operationTaskResult,
        checklistResult,
        summary,
      ] = await Promise.all([
        api<{ properties: PropertyResponse[] }>("/properties"),
        api<{ people: PersonResponse[] }>("/people"),
        api<{ tasks: TaskResponse[] }>("/tasks"),
        api<{ tasks: OperationTask[] }>("/operation/tasks"),
        api<{
          checklists: PersonalChecklist[]
          templates: ChecklistTemplate[]
        }>("/checklists"),
        api<Dashboard>("/dashboard"),
      ])
      setProperties(
        propertyResult.properties.map((item) => {
          return {
            id: item.id,
            name: item.name || "",
            address: item.address || "",
            postalCode: item.postal_code || "",
            city: item.city || "",
            state: item.state || "",
            location:
              [item.city, item.state].filter(Boolean).join(", ") ||
              item.address ||
              "",
            status: "Cadastrado",
            image: item.image_url || fallbackImage,
            imageUrl: item.image_url,
            equipmentCount: Number(item.equipment_count || 0),
            owners: item.owners,
          }
        }),
      )
      setPeople(
        peopleResult.people.map((item) => {
          const roles: Record<Person["kind"], string> = {
            administrator: "Administrador",
            proxy: "Preposto",
            provider: "Prestador de serviços",
          }
          return {
            id: item.id,
            name: item.full_name,
            initials: initials(item.full_name),
            role: roles[(item.kind as Person["kind"])],
            email: item.email || "",
            phone: item.phone || "",
            address: item.address || "",
            city: item.city || "",
            state: item.state || "",
            cpfCnpj: item.cpf_cnpj || "",
            pixCode: item.pix_code || "",
            color:
              item.kind === "administrator"
                ? "coral"
                : item.kind === "proxy"
                  ? "green"
                  : "purple",
            kind: item.kind,
            isArchived: item.is_archived,
            hasPlatformUser: item.has_platform_user,
          }
        }),
      )
      setOperationTasks(operationTaskResult.tasks)
      setTasks([
        ...operationTaskResult.tasks
          .filter((item) => item.status !== "cancelada")
          .map((item) => ({
            id: `operation:${item.id}`,
            icon: "clipboard" as IconName,
            title: item.name,
            place: item.property_name,
            time: formatTaskSchedule(item.start_at, item.end_at),
            tone: taskAppearance.inspection.tone,
            done: isTaskCompleted(item.status),
            category: "operation",
          })),
        ...taskResult.tasks.map((item) => ({
          id: item.id,
          icon: taskAppearance[item.category]?.icon || "check",
          title: item.title,
          place: item.property_name,
          time: formatTaskTime(item.due_at),
          tone: taskAppearance[item.category]?.tone || "green",
          done: item.done,
          category: item.category,
        })),
      ])
      setChecklists(checklistResult.checklists)
      setChecklistTemplates(checklistResult.templates)
      setDashboard({
        properties: Number(summary.properties),
        propertyLimit: Number(summary.propertyLimit),
        pendingTasks: Number(summary.pendingTasks),
        completedTasks: Number(summary.completedTasks),
      })
    } catch (error) {
      setDataError(
        error instanceof Error ? error.message : "Falha ao carregar os dados.",
      )
    } finally {
      setDataLoading(false)
    }
  }

  useEffect(() => {
    if (user?.role === "administrator") void loadAppData()
  }, [user])

  async function toggleTask(id: string) {
    if (id.startsWith("operation:")) {
      const task = operationTasks.find(
        (item) => item.id === id.slice("operation:".length),
      )
      if (!task) return
      const status = isTaskCompleted(task.status) ? "iniciar" : "final_ok"
      await updateOperationTaskStatus(task.id, status)
      return
    }

    const task = tasks.find((item) => item.id === id)
    if (!task) return
    try {
      await api(`/tasks/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: !task.done }),
      })
      setTasks((current) =>
        current.map((item) =>
          item.id === id ? { ...item, done: !item.done } : item,
        ),
      )
    } catch (error) {
      flash(
        error instanceof Error
          ? error.message
          : "Não foi possível atualizar a tarefa.",
      )
    }
  }

  async function updateOperationTaskStatus(
    id: string,
    status: OperationTaskStatus,
  ) {
    const task = operationTasks.find((item) => item.id === id)
    if (!task || task.status === status) return

    try {
      await api(`/operation/tasks/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      })
      setOperationTasks((current) =>
        current.map((item) => (item.id === id ? { ...item, status } : item)),
      )
      setTasks((current) => {
        const remaining = current.filter(
          (item) => item.id !== `operation:${id}`,
        )
        return status === "cancelada"
          ? remaining
          : [
              {
                id: `operation:${id}`,
                icon: "clipboard",
                title: task.name,
                place: task.property_name,
                time: formatTaskSchedule(task.start_at, task.end_at),
                tone: taskAppearance.inspection.tone,
                done: isTaskCompleted(status),
                category: "operation",
              },
              ...remaining,
            ]
      })
      setDashboard((current) => ({
        ...current,
        pendingTasks: Math.max(
          0,
          current.pendingTasks -
            Number(isTaskPending(task.status)) +
            Number(isTaskPending(status)),
        ),
        completedTasks: Math.max(
          0,
          current.completedTasks -
            Number(isTaskCompleted(task.status)) +
            Number(isTaskCompleted(status)),
        ),
      }))
    } catch (error) {
      flash(
        error instanceof Error
          ? error.message
          : "Não foi possível atualizar o status da tarefa.",
      )
    }
  }

  async function saveOperationTask(data: OperationTaskPayload) {
    const id = editingTask?.id
    await api(`/operation/tasks${id ? `/${encodeURIComponent(id)}` : ""}`, {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify(data),
    })
    setTaskEditorOpen(false)
    setEditingTask(null)
    flash(id ? "Tarefa atualizada." : "Tarefa criada.")
    await loadAppData()
  }

  async function deleteOperationTask(id: string) {
    await api(`/operation/tasks/${encodeURIComponent(id)}`, {
      method: "DELETE",
    })
    flash("Tarefa excluída.")
    await loadAppData()
  }

  async function toggleOperationChecklistItem(
    taskId: string,
    itemId: string,
    completed: boolean,
  ) {
    await api(
      `/operation/tasks/${encodeURIComponent(taskId)}/checklist-items/${encodeURIComponent(itemId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ completed }),
      },
    )
    setOperationTasks((current) =>
      current.map((task) =>
        task.id !== taskId
          ? task
          : {
              ...task,
              checklists: task.checklists.map((checklist) => ({
                ...checklist,
                items: checklist.items.map((item) =>
                  item.id === itemId ? { ...item, done: completed } : item,
                ),
              })),
            },
      ),
    )
  }

  async function saveRecord(data: Record<string, unknown>, recordId?: string) {
    const isPropertyRecord = tab === "properties" || Boolean(editingProperty)
    const path = isPropertyRecord
      ? `/properties${recordId ? `/${encodeURIComponent(recordId)}` : ""}`
      : tab === "operation"
        ? "/checklists"
        : `/people${recordId ? `/${encodeURIComponent(recordId)}` : ""}`
    await api(path, {
      method: recordId ? "PATCH" : "POST",
      body: JSON.stringify(data),
    })
    setShowAdd(false)
    setEditingProperty(null)
    setEditingPerson(null)
    flash(
      isPropertyRecord && recordId
        ? "Imóvel atualizado com sucesso."
        : tab === "people" && recordId
          ? "Pessoa atualizada com sucesso."
          : "Cadastro salvo com sucesso.",
    )
    await loadAppData()
  }

  async function archiveProperty(property: Property) {
    await api(`/properties/${encodeURIComponent(property.id)}`, {
      method: "DELETE",
    })
    setSelectedProperty(null)
    flash("Imóvel excluído. Os dados relacionados foram mantidos.")
    await loadAppData()
  }

  async function setPersonArchived(person: Person, archived: boolean) {
    const action = archived ? "arquivar" : "reativar"
    if (
      archived &&
      !window.confirm(`Arquivar "${person.name}"? O histórico será mantido.`)
    ) {
      return
    }

    try {
      await api(`/people/${encodeURIComponent(person.id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ archived }),
      })
      flash(archived ? "Pessoa arquivada." : "Pessoa reativada.")
      await loadAppData()
    } catch (error) {
      flash(
        error instanceof Error
          ? error.message
          : `Não foi possível ${action} a pessoa.`,
      )
    }
  }

  async function activateProviderAccount(person: Person) {
    try {
      const credentials = await api<{
        fullName: string
        email: string
        temporaryPassword: string
      }>(`/people/${encodeURIComponent(person.id)}/activate-user`, {
        method: "POST",
      })
      setActivationCredentials(credentials)
      await loadAppData()
    } catch (error) {
      flash(
        error instanceof Error
          ? error.message
          : "Não foi possível ativar o usuário do prestador.",
      )
    }
  }

  async function addChecklistTemplate(templateId: string) {
    await api(`/checklists/${encodeURIComponent(templateId)}/subscribe`, {
      method: "POST",
    })
    flash("Checklist adicionado à sua lista.")
    await loadAppData()
  }

  async function updateChecklist(
    id: string,
    data: { title: string; items: string[] },
  ) {
    await api(`/checklists/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    })
    flash("Checklist atualizado.")
    await loadAppData()
  }

  async function deleteChecklist(id: string) {
    await api(`/checklists/${encodeURIComponent(id)}`, { method: "DELETE" })
    flash("Checklist removido da sua lista.")
    await loadAppData()
  }

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" })
      setUser(null)
      setProperties([])
      setPeople([])
      setTasks([])
      setOperationTasks([])
      setChecklists([])
      setChecklistTemplates([])
      setDashboard(emptyDashboard)
      setEditingPerson(null)
      setActivationCredentials(null)
      setTaskEditorOpen(false)
      setEditingTask(null)
    } catch (error) {
      flash(error instanceof Error ? error.message : "Não foi possível sair.")
    }
  }

  function flash(message: string) {
    setNotice(message)
    window.setTimeout(() => setNotice(""), 2400)
  }

  const heading = useMemo(
    () =>
      ({
        home: "",
        properties: "Meus imóveis",
        operation: "Operação",
        people: "Pessoas",
        billing: "Pagamento",
      })[tab],
    [tab],
  )

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#e8e9e4] text-sm font-bold text-[#48645d]">
        Carregando...
      </div>
    )
  }
  if (!user) {
    return (
      <Login
        onLogin={(signedInUser) => {
          setAuthMessage("")
          setUser(signedInUser)
        }}
        message={authMessage}
      />
    )
  }
  if (user.mustChangePassword) {
    return (
      <PasswordChange
        user={user}
        onChanged={setUser}
        onLogout={() => void logout()}
      />
    )
  }
  if (user.role === "platform_admin") {
    return <PlatformAdminHome user={user} onLogout={() => void logout()} />
  }
  if (user.role === "provider") {
    return <ProviderHome user={user} onLogout={() => void logout()} />
  }

  return (
    <div className="min-h-dvh bg-[#e8e9e4] text-[#172321]">
      <main className="relative mx-auto min-h-dvh w-full max-w-[460px] overflow-hidden bg-[#f8f7f2] shadow-[0_0_60px_rgba(22,35,33,.12)]">
        {notice && (
          <div className="fixed left-1/2 top-5 z-[80] -translate-x-1/2 rounded-full bg-[#172f2b] px-5 py-3 text-sm font-bold text-white shadow-xl animate-toast">
            {notice}
          </div>
        )}

        {tab === "home" ? (
          <HomeHeader
            userName={user.fullName}
            onBell={() => flash("Você está em dia por aqui.")}
            onLogout={logout}
          />
        ) : (
          <PageHeader
            title={heading}
            onBell={() => flash("Nenhuma nova notificação.")}
            onLogout={logout}
          />
        )}

        <div className="pb-28">
          {dataError && (
            <div
              className="mx-5 mb-4 rounded-2xl border border-[#f1c8bd] bg-[#fff1ec] p-4 text-xs font-bold text-[#a84734]"
              role="alert"
            >
              {dataError}
              <button
                onClick={() => void loadAppData()}
                className="ml-2 underline"
              >
                Tentar novamente
              </button>
            </div>
          )}
          {dataLoading && (
            <p className="mx-5 mb-3 text-xs font-bold text-[#8a928f]">
              Atualizando informações...
            </p>
          )}
          {tab === "home" && (
            <HomeScreen
              tasks={tasks}
              operationTasks={operationTasks}
              properties={properties}
              dashboard={dashboard}
              trialEndsAt={user.trialEndsAt}
              onOpenOperationTask={(id) => {
                setFocusedOperationTaskId(id)
                setOperationFilter("Tarefas")
                setTab("operation")
              }}
              onProperty={setSelectedProperty}
              onManageEquipment={setEquipmentProperty}
              onSeeOperation={() => setTab("operation")}
              onSeeProperties={() => setTab("properties")}
              onOpenBilling={() => setTab("billing")}
            />
          )}
          {tab === "billing" && (
            <BillingPage
              propertyCount={dashboard.properties}
              isDataReady={!dataLoading && !dataError}
              onBack={() => setTab("home")}
            />
          )}
          {tab === "properties" && (
            <PropertiesScreen
              properties={properties}
              dashboard={dashboard}
              isDataReady={!dataLoading && !dataError}
              onSelect={setSelectedProperty}
              onManageEquipment={setEquipmentProperty}
              onAdd={() => setShowAdd(true)}
            />
          )}
          {tab === "operation" && (
            <OperationScreen
              tasks={operationTasks}
              checklistTasks={tasks.filter((task) =>
                task.id.startsWith("checklist:"),
              )}
              checklists={checklists}
              templates={checklistTemplates}
              filter={operationFilter}
              setFilter={setOperationFilter}
              focusTaskId={focusedOperationTaskId}
              onTaskFocused={() => setFocusedOperationTaskId(null)}
              onToggleTask={toggleTask}
              onAddChecklist={() => setShowAdd(true)}
              onAddTask={() => {
                setEditingTask(null)
                setTaskEditorOpen(true)
              }}
              onEditTask={(task) => {
                setEditingTask(task)
                setTaskEditorOpen(true)
              }}
              onTaskStatus={(id, status) =>
                void updateOperationTaskStatus(id, status)
              }
              onToggleChecklistItem={toggleOperationChecklistItem}
              onDeleteTask={deleteOperationTask}
              onAddTemplate={addChecklistTemplate}
              onUpdateChecklist={updateChecklist}
              onDeleteChecklist={deleteChecklist}
            />
          )}
          {tab === "people" && (
            <PeopleScreen
              filter={personFilter}
              setFilter={setPersonFilter}
              people={people}
              onAdd={() => {
                setEditingPerson(null)
                setShowAdd(true)
              }}
              onEdit={(person) => {
                setEditingPerson(person)
                setShowAdd(false)
              }}
              onArchive={(person) => void setPersonArchived(person, true)}
              onReactivate={(person) => void setPersonArchived(person, false)}
              onActivate={(person) => void activateProviderAccount(person)}
            />
          )}
        </div>

        {tab !== "billing" && (
          <BottomNav active={tab} setActive={setTab} />
        )}
        {selectedProperty && (
          <PropertyDetail
            property={selectedProperty}
            onClose={() => setSelectedProperty(null)}
            onManageEquipment={() => setEquipmentProperty(selectedProperty)}
            onEdit={() => {
              setEditingProperty(selectedProperty)
              setSelectedProperty(null)
            }}
            onDelete={() => archiveProperty(selectedProperty)}
          />
        )}
        {(showAdd || editingProperty || editingPerson) && (
          <AddSheet
            context={editingProperty ? "properties" : tab}
            people={people}
            initialProperty={editingProperty || undefined}
            initialPerson={editingPerson || undefined}
            onManageEquipment={setEquipmentProperty}
            onClose={() => {
              setShowAdd(false)
              setEditingProperty(null)
              setEditingPerson(null)
            }}
            onSave={saveRecord}
          />
        )}
        {taskEditorOpen && (
          <TaskEditorSheet
            task={editingTask}
            properties={properties}
            people={people}
            checklists={checklists}
            onClose={() => {
              setTaskEditorOpen(false)
              setEditingTask(null)
            }}
            onSave={saveOperationTask}
          />
        )}
        {equipmentProperty && (
          <EquipmentPage
            key={equipmentProperty.id}
            property={equipmentProperty}
            onBack={(equipmentCount) => {
              const propertyId = equipmentProperty.id
              setProperties((current) =>
                current.map((property) =>
                  property.id === propertyId
                    ? { ...property, equipmentCount }
                    : property,
                ),
              )
              setEditingProperty((current) =>
                current?.id === propertyId
                  ? { ...current, equipmentCount }
                  : current,
              )
              setSelectedProperty((current) =>
                current?.id === propertyId
                  ? { ...current, equipmentCount }
                  : current,
              )
              setEquipmentProperty(null)
            }}
          />
        )}
        {activationCredentials && (
          <ProviderActivationModal
            credentials={activationCredentials}
            onClose={() => setActivationCredentials(null)}
          />
        )}
      </main>
    </div>
  )
}

function HomeHeader({
  userName,
  onBell,
  onLogout,
}: {
  userName: string
  onBell: () => void
  onLogout: () => void
}) {
  const userInitials = initials(userName)
  return (
    <header className="px-5 pb-5 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="avatar bg-[#ed765f] text-white">{userInitials}</div>
          <div>
            <p className="text-xs font-semibold text-[#7c8581]">Bom dia,</p>
            <h1 className="text-[19px] font-extrabold tracking-[-.03em]">
              {userName}
            </h1>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onBell}
            className="icon-button"
            aria-label="Notificações"
          >
            <Icon name="bell" size={21} />
          </button>
          <button
            onClick={onLogout}
            className="rounded-xl border border-[#e4e3dc] bg-white px-3 text-[10px] font-extrabold text-[#59645f]"
          >
            Sair
          </button>
        </div>
      </div>
    </header>
  )
}

function PageHeader({
  title,
  onBell,
  onLogout,
}: {
  title: string
  onBell: () => void
  onLogout: () => void
}) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between bg-[#f8f7f2]/95 px-5 pb-4 pt-7 backdrop-blur-md">
      <div>
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[.18em] text-[#8e9692]">
          Staywise
        </p>
        <h1 className="text-[27px] font-extrabold tracking-[-.05em]">
          {title}
        </h1>
      </div>
      <div className="flex gap-2">
        <button
          onClick={onBell}
          className="icon-button"
          aria-label="Notificações"
        >
          <Icon name="bell" size={21} />
        </button>
        <button
          onClick={onLogout}
          className="rounded-xl border border-[#e4e3dc] bg-white px-3 text-[10px] font-extrabold text-[#59645f]"
        >
          Sair
        </button>
      </div>
    </header>
  )
}

function HomeScreen({
  tasks,
  operationTasks,
  properties,
  dashboard,
  trialEndsAt,
  onOpenOperationTask,
  onProperty,
  onManageEquipment,
  onSeeOperation,
  onSeeProperties,
  onOpenBilling,
}: {
  tasks: Task[]
  operationTasks: OperationTask[]
  properties: Property[]
  dashboard: Dashboard
  trialEndsAt?: string | null
  onOpenOperationTask: (id: string) => void
  onProperty: (property: Property) => void
  onManageEquipment: (property: Property) => void
  onSeeOperation: () => void
  onSeeProperties: () => void
  onOpenBilling: () => void
}) {
  const [currentTime, setCurrentTime] = useState(Date.now())
  const activeOperationTasksById = new Map<string, OperationTask>(
    operationTasks
      .filter((task) => isTaskPending(task.status))
      .map((task) => [`operation:${task.id}`, task] as const),
  )
  const homeTasks = tasks.filter(
    (task) =>
      task.category === "operation" && activeOperationTasksById.has(task.id),
  )
  const completed = tasks.filter(
    (task) => task.category === "operation" && task.done,
  ).length
  const trialEndsAtTime = trialEndsAt ? Date.parse(trialEndsAt) : Number.NaN
  const trialDaysRemaining = Number.isFinite(trialEndsAtTime)
    ? Math.max(0, Math.ceil((trialEndsAtTime - currentTime) / 86_400_000))
    : null
  const trialMessage =
    trialDaysRemaining === null
      ? "Não foi possível determinar o período de teste."
      : trialDaysRemaining > 0
        ? `Faltam ${trialDaysRemaining} ${
            trialDaysRemaining === 1 ? "dia" : "dias"
          } de teste`
        : "Seu período de teste terminou"

  useEffect(() => {
    const interval = window.setInterval(
      () => setCurrentTime(Date.now()),
      60_000,
    )
    return () => window.clearInterval(interval)
  }, [])

  return (
    <>
      <section className="mx-5 overflow-hidden rounded-[28px] bg-[#173e37] p-5 text-white shadow-[0_18px_40px_rgba(20,58,51,.2)]">
        <div className="mb-7 flex items-start justify-between">
          <div>
            <p className="mb-1 text-xs font-semibold text-white/65">
              Visão geral ·{" "}
              {new Date().toLocaleDateString("pt-BR", { month: "long" })}
            </p>
            <h2 className="text-[28px] font-extrabold tracking-[-.05em]">
              Tudo sob controle
            </h2>
          </div>
          <span className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold">
            {dashboard.properties} imóveis
          </span>
        </div>
        <div className="grid grid-cols-2 divide-x divide-white/15">
          <Metric
            value={String(dashboard.pendingTasks)}
            label="Tarefas pendentes"
          />
          <Metric
            value={String(dashboard.completedTasks)}
            label="Tarefas concluídas"
          />
        </div>
      </section>

      <section className="mx-5 mt-5 flex items-center justify-between gap-3 rounded-[22px] border border-[#dce7df] bg-white p-4">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#7b8781]">
            Plano Teste · 10 dias
          </p>
          <p className="mt-1 text-sm font-extrabold text-[#173e37]">
            {trialMessage}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenBilling}
          className="shrink-0 rounded-xl bg-[#ed765f] px-3 py-2.5 text-[10px] font-extrabold text-white"
        >
          Escolher plano
        </button>
      </section>

      <section className="px-5 pt-7">
        <SectionTitle
          title="Próximas ações"
          action="Ver operação"
          onAction={onSeeOperation}
        />
        <div className="mt-3 space-y-2.5">
          {homeTasks.map((task) => {
            const operationTask = activeOperationTasksById.get(task.id)
            if (!operationTask) return null
            return (
              <TaskRow
                key={task.id}
                task={task}
                status={operationTask.status}
                onClick={() => onOpenOperationTask(operationTask.id)}
              />
            )
          })}
          {!homeTasks.length && (
            <p className="rounded-2xl border border-[#ebe9e1] bg-white p-4 text-xs font-semibold text-[#89918d]">
              Nenhuma tarefa para iniciar ou em andamento.
            </p>
          )}
        </div>
        {completed > 0 && (
          <p className="mt-3 text-center text-xs font-semibold text-[#64706c]">
            {completed}{" "}
            {completed === 1 ? "tarefa concluída" : "tarefas concluídas"} hoje
          </p>
        )}
      </section>

      <section className="pt-8">
        <div className="px-5">
          <SectionTitle
            title="Seus imóveis"
            action="Ver todos"
            onAction={onSeeProperties}
          />
        </div>
        <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-5 pb-3 pt-3">
          {properties.map((property) => (
            <PropertyCard
              key={property.id}
              property={property}
              onClick={() => onProperty(property)}
              onManageEquipment={() => onManageEquipment(property)}
            />
          ))}
        </div>
      </section>
    </>
  )
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="px-3 first:pl-0 last:pr-0">
      <p className="text-[18px] font-extrabold tracking-[-.03em]">{value}</p>
      <p className="mt-1 text-[10px] font-semibold text-white/55">{label}</p>
    </div>
  )
}

function SectionTitle({
  title,
  action,
  onAction,
}: {
  title: string
  action?: string
  onAction?: () => void
}) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-[19px] font-extrabold tracking-[-.035em]">{title}</h2>
      {action && (
        <button
          onClick={onAction}
          className="flex items-center gap-1 text-xs font-bold text-[#d7624c]"
        >
          {action}
          <Icon name="arrow" size={14} />
        </button>
      )}
    </div>
  )
}

function TaskRow({
  task,
  status,
  onClick,
}: {
  task: Task
  status: OperationTaskStatus
  onClick: () => void
}) {
  const tone: Record<string, string> = {
    orange: "bg-[#fdf0e6] text-[#dc704e]",
    green: "bg-[#e4f1e9] text-[#34705d]",
    purple: "bg-[#eee9f8] text-[#685b91]",
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full items-center gap-3.5 rounded-[20px] border bg-white p-3 text-left transition-all active:scale-[.98] ${
        task.done ? "border-[#d9e7df] opacity-60" : "border-[#ebe9e1]"
      }`}
    >
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] ${tone[task.tone]}`}
      >
        <Icon name={task.done ? "check" : task.icon} size={20} />
      </div>
      <div className="min-w-0 flex-1">
        <p
          className={`truncate text-[13px] font-extrabold ${
            task.done ? "line-through" : ""
          }`}
        >
          {task.title}
        </p>
        <p className="mt-1 truncate text-[11px] font-semibold text-[#8a928f]">
          {task.place} · {task.time}
        </p>
      </div>
      <span
        aria-label={`Status: ${status === "iniciar" ? "Iniciar" : "Em andamento"}`}
        className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-extrabold ${
          status === "iniciar"
            ? "border-[#dc704e] bg-[#fdf0e6] text-[#dc704e]"
            : "border-[#34705d] bg-[#e4f1e9] text-[#34705d]"
        }`}
      >
        {status === "iniciar" ? "I" : "E"}
      </span>
    </button>
  )
}

function PropertyCard({
  property,
  onClick,
  onManageEquipment,
}: {
  property: Property
  onClick: () => void
  onManageEquipment: () => void
}) {
  return (
    <article
      className="w-[285px] shrink-0 snap-start overflow-hidden rounded-[24px] border border-[#e6e4db] bg-white text-left shadow-[0_8px_24px_rgba(25,39,35,.06)]"
    >
      <button type="button" onClick={onClick} className="w-full text-left">
        <div className="relative h-36 overflow-hidden">
          <img
            src={property.image}
            alt={`Interior de ${property.name}`}
            className="h-full w-full object-cover transition duration-500 hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-extrabold text-[#193b35] backdrop-blur">
            {property.status}
          </span>
        </div>
        <div className="p-4">
          <h3 className="font-extrabold tracking-[-.02em]">{property.name}</h3>
          <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#8b928f]">
            <Icon name="pin" size={12} />
            {property.location}
          </p>
          {property.owners.length > 0 && (
            <p className="mt-2 truncate text-[10px] font-bold text-[#63706b]">
              Administradores:{" "}
              {property.owners.map((owner) => owner.name).join(", ")}
            </p>
          )}
        </div>
      </button>
      <div className="border-t border-[#eeece5] px-4 py-3">
        <EquipmentManagementButton
          property={property}
          onClick={onManageEquipment}
        />
      </div>
    </article>
  )
}

function EquipmentManagementButton({
  property,
  onClick,
}: {
  property: Property
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Gerenciar equipamentos de ${property.name}: ${property.equipmentCount} cadastrados`}
      className="flex w-full items-center justify-between rounded-xl bg-[#e7f0eb] px-3 py-2.5 text-left text-[11px] font-extrabold text-[#34705d]"
    >
      <span>Gerenciar Equipamentos</span>
      <span
        aria-hidden="true"
        className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1.5 text-[10px]"
      >
        {property.equipmentCount}
      </span>
    </button>
  )
}

function PropertiesScreen({
  properties,
  dashboard,
  isDataReady,
  onSelect,
  onManageEquipment,
  onAdd,
}: {
  properties: Property[]
  dashboard: Dashboard
  isDataReady: boolean
  onSelect: (property: Property) => void
  onManageEquipment: (property: Property) => void
  onAdd: () => void
}) {
  const propertyLimitReached =
    dashboard.properties >= dashboard.propertyLimit

  return (
    <section className="px-5">
      <div className="mb-6 flex gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-2xl border border-[#e2e1da] bg-white px-4 py-3 text-[#8e9692]">
          <Icon name="search" size={18} />
          <span className="text-sm font-semibold">Buscar imóvel</span>
        </div>
        <button className="icon-button" aria-label="Filtrar">
          <Icon name="filter" size={19} />
        </button>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3">
        <MiniStat
          value={`${dashboard.properties}/${dashboard.propertyLimit}`}
          label="Imóveis cadastrados"
        />
        <MiniStat
          value={String(dashboard.pendingTasks)}
          label="Tarefas pendentes"
        />
      </div>
      <div className="space-y-4">
        {properties.map((property) => (
          <article
            key={property.id}
            className="w-full overflow-hidden rounded-[25px] border border-[#e5e3db] bg-white text-left shadow-[0_8px_25px_rgba(22,35,33,.05)]"
          >
            <button
              type="button"
              onClick={() => onSelect(property)}
              className="flex w-full text-left"
            >
              <img
                src={property.image}
                alt=""
                className="h-[142px] w-[124px] object-cover"
              />
              <div className="min-w-0 flex-1 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-extrabold tracking-[-.02em]">
                    {property.name}
                  </h3>
                  <Icon name="more" size={17} className="text-[#89918e]" />
                </div>
                <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#8a928f]">
                  <Icon name="pin" size={11} />
                  {property.location}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <span className="rounded-full bg-[#e4f1e9] px-2.5 py-1 text-[9px] font-extrabold text-[#34705d]">
                    {property.status}
                  </span>
                </div>
              </div>
            </button>
            <div className="border-t border-[#eeece5] px-4 py-3">
              <EquipmentManagementButton
                property={property}
                onClick={() => onManageEquipment(property)}
              />
            </div>
          </article>
        ))}
        {!properties.length && (
          <p className="rounded-2xl bg-white p-4 text-xs font-semibold text-[#89918d]">
            Nenhum imóvel cadastrado ainda.
          </p>
        )}
      </div>
      <button
        onClick={onAdd}
        disabled={!isDataReady || propertyLimitReached}
        className="primary-button mt-6 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Icon name="plus" size={18} />
        {propertyLimitReached ? "Limite de imóveis atingido" : "Cadastrar imóvel"}
      </button>
      {propertyLimitReached && (
        <p className="mt-2 text-center text-xs font-semibold text-[#64706a]">
          O limite de {dashboard.propertyLimit} imóveis do seu plano foi
          atingido.
        </p>
      )}
    </section>
  )
}

function MiniStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[20px] bg-[#e7f0eb] p-4">
      <p className="text-2xl font-extrabold tracking-[-.05em] text-[#234e45]">
        {value}
      </p>
      <p className="mt-1 text-[10px] font-bold text-[#667a74]">{label}</p>
    </div>
  )
}

const operationMessages = [
  "Hoje é um ótimo dia para conquistar uma avaliação 5 estrelas.",
  "Verifique os próximos check-ins e esteja um passo à frente.",
  "Um imóvel preparado reduz problemas e aumenta a satisfação.",
  "A excelência está nos detalhes que o hóspede percebe.",
  "Organização gera produtividade e mais rentabilidade.",
  "Cada hospedagem bem-sucedida fortalece sua reputação.",
  "Antecipar necessidades é a chave para uma experiência memorável.",
  "A confiança do proprietário é conquistada diariamente.",
  "Gestão profissional gera resultados consistentes.",
  "Seu comprometimento faz a diferença em cada estadia.",
]

function getHistoryTaskMonth(task: OperationTask) {
  const taskDate = task.end_at || task.start_at
  if (!taskDate) return null

  const date = new Date(taskDate)
  if (Number.isNaN(date.getTime())) return null

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

function formatHistoryMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number)
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, monthNumber - 1, 1))
}

function OperationScreen({
  tasks,
  checklistTasks,
  checklists,
  templates,
  filter,
  setFilter,
  focusTaskId,
  onTaskFocused,
  onToggleTask,
  onAddChecklist,
  onAddTask,
  onEditTask,
  onTaskStatus,
  onToggleChecklistItem,
  onDeleteTask,
  onAddTemplate,
  onUpdateChecklist,
  onDeleteChecklist,
}: {
  tasks: OperationTask[]
  checklistTasks: Task[]
  checklists: PersonalChecklist[]
  templates: ChecklistTemplate[]
  filter: string
  setFilter: (value: string) => void
  focusTaskId: string | null
  onTaskFocused: () => void
  onToggleTask: (id: string) => void
  onAddChecklist: () => void
  onAddTask: () => void
  onEditTask: (task: OperationTask) => void
  onTaskStatus: (id: string, status: OperationTaskStatus) => void
  onToggleChecklistItem: (
    taskId: string,
    itemId: string,
    completed: boolean,
  ) => Promise<void>
  onDeleteTask: (id: string) => Promise<void>
  onAddTemplate: (id: string) => Promise<void>
  onUpdateChecklist: (
    id: string,
    data: { title: string; items: string[] },
  ) => Promise<void>
  onDeleteChecklist: (id: string) => Promise<void>
}) {
  const [operationMessage] = useState(() => {
    const index = Math.floor(Math.random() * operationMessages.length)
    return operationMessages[index]
  })
  const [addingTemplateId, setAddingTemplateId] = useState("")
  const [checklistView, setChecklistView] = useState<
    "all" | "standard" | "mine"
  >("all")
  const [actionError, setActionError] = useState("")
  const [internalFocusTaskId, setInternalFocusTaskId] = useState<string | null>(
    null,
  )
  const [selectedHistoryTask, setSelectedHistoryTask] =
    useState<OperationTask | null>(null)
  const [historySearch, setHistorySearch] = useState("")
  const [filterHistoryByMonth, setFilterHistoryByMonth] = useState(false)
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState("")
  const [filterHistoryByExecutor, setFilterHistoryByExecutor] = useState(false)
  const [selectedHistoryExecutor, setSelectedHistoryExecutor] = useState("")

  useEffect(() => {
    const targetTaskId = focusTaskId ?? internalFocusTaskId
    if (filter !== "Tarefas" || !targetTaskId) return
    const taskCard = document.getElementById(`operation-task-${targetTaskId}`)
    if (taskCard) {
      taskCard.scrollIntoView({ behavior: "smooth", block: "center" })
      taskCard.focus({ preventScroll: true })
    }
    onTaskFocused()
    setInternalFocusTaskId(null)
  }, [filter, focusTaskId, internalFocusTaskId, onTaskFocused])

  const historyTasks = tasks
    .filter((task) => !isTaskPending(task.status))
    .sort((first, second) => {
      const firstDate = first.end_at || first.start_at
      const secondDate = second.end_at || second.start_at
      if (!firstDate) return secondDate ? 1 : 0
      if (!secondDate) return -1
      return new Date(secondDate).getTime() - new Date(firstDate).getTime()
    })
  const historyMonths = Array.from(
    new Set(
      historyTasks
        .map(getHistoryTaskMonth)
        .filter((month): month is string => month !== null),
    ),
  ).sort((first, second) => second.localeCompare(first))
  const historyExecutors = Array.from(
    new Map(
      historyTasks.map((task) => [
        `${task.executor_type}:${task.executor_id}`,
        task,
      ]),
    ).values(),
  ).sort((first, second) =>
    first.executor_name.localeCompare(second.executor_name, "pt-BR"),
  )
  const searchTerms = historySearch
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const filteredHistoryTasks = historyTasks.filter((task) => {
    const searchableText = [
      task.name,
      task.property_name,
      task.executor_name,
      task.observation,
      task.provider_observation || "",
      operationTaskStatuses.find((status) => status.value === task.status)
        ?.label || task.status,
    ]
      .join(" ")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR")
    const matchesText = searchTerms.every((term) =>
      searchableText.includes(term),
    )
    const matchesMonth =
      !filterHistoryByMonth ||
      !selectedHistoryMonth ||
      getHistoryTaskMonth(task) === selectedHistoryMonth
    const matchesExecutor =
      !filterHistoryByExecutor ||
      !selectedHistoryExecutor ||
      `${task.executor_type}:${task.executor_id}` ===
        selectedHistoryExecutor

    return matchesText && matchesMonth && matchesExecutor
  })

  async function addTemplate(templateId: string) {
    setAddingTemplateId(templateId)
    setActionError("")
    try {
      await onAddTemplate(templateId)
    } catch (reason) {
      setActionError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível adicionar o checklist.",
      )
    } finally {
      setAddingTemplateId("")
    }
  }

  return (
    <>
    <section className="px-5">
      <div className="mb-6 flex rounded-2xl bg-[#ebeae4] p-1">
        {["Tarefas", "Histórico", "Checklists"].map((item) => (
          <button
            key={item}
            onClick={() => setFilter(item)}
            className={`flex-1 rounded-xl py-2.5 text-[11px] font-extrabold transition ${
              filter === item
                ? "bg-white text-[#173e37] shadow-sm"
                : "text-[#858d89]"
            }`}
          >
            {item}
          </button>
        ))}
      </div>
      <>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-xs font-bold text-[#8d9591]">
              {filter === "Tarefas"
                ? "Imóveis, executores e checklists em um só lugar"
                : filter === "Histórico"
                  ? "Consulta de todas as tarefas"
                  : "Modelos padrão e sua lista pessoal"}
            </p>
            <h2 className="mt-1 text-xl font-extrabold">
              {filter === "Tarefas"
                ? `${tasks.filter((task) => isTaskPending(task.status)).length} tarefas pendentes`
                : filter === "Histórico"
                  ? `${filteredHistoryTasks.length} tarefas encontradas`
                  : `${checklists.length} checklists na sua lista`}
            </h2>
          </div>
          {filter !== "Histórico" && (
            <button
              onClick={filter === "Tarefas" ? onAddTask : onAddChecklist}
              aria-label={
                filter === "Tarefas" ? "Criar tarefa" : "Criar checklist"
              }
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ed765f] text-white shadow-lg"
            >
              <Icon name="plus" />
            </button>
          )}
        </div>
        {filter === "Tarefas" ? (
          <div className="space-y-3">
            {tasks
              .filter((task) => isTaskPending(task.status))
              .map((task) => (
                <OperationTaskCard
                  key={task.id}
                  task={task}
                  onEdit={() => onEditTask(task)}
                  onStatus={onTaskStatus}
                  onToggleItem={onToggleChecklistItem}
                  onDelete={onDeleteTask}
                />
              ))}
            {!tasks.some((task) => isTaskPending(task.status)) && (
              <p className="rounded-2xl border border-[#ebe9e1] bg-white p-4 text-xs font-semibold text-[#89918d]">
                Nenhuma tarefa para iniciar ou em andamento.
              </p>
            )}
          </div>
        ) : filter === "Histórico" ? (
          <div className="space-y-3">
            <label className="block">
              <span className="field-label">Buscar por texto</span>
              <input
                type="search"
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                placeholder="Tarefa, imóvel, executor..."
                className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-bold outline-none focus:border-[#34705d]"
              />
            </label>
            <div className="space-y-3 rounded-2xl bg-white p-4">
              <label className="flex items-center gap-2 text-xs font-bold text-[#59645f]">
                <input
                  type="checkbox"
                  checked={filterHistoryByMonth}
                  onChange={(event) =>
                    setFilterHistoryByMonth(event.target.checked)
                  }
                  disabled={!historyMonths.length}
                  className="accent-[#34705d]"
                />
                Filtrar por mês
              </label>
              {filterHistoryByMonth && (
                <label className="block">
                  <span className="field-label">Mês</span>
                  <select
                    value={selectedHistoryMonth}
                    onChange={(event) =>
                      setSelectedHistoryMonth(event.target.value)
                    }
                    className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-bold capitalize outline-none focus:border-[#34705d]"
                  >
                    <option value="">Todos os meses</option>
                    {historyMonths.map((month) => (
                      <option key={month} value={month}>
                        {formatHistoryMonth(month)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex items-center gap-2 text-xs font-bold text-[#59645f]">
                <input
                  type="checkbox"
                  checked={filterHistoryByExecutor}
                  onChange={(event) =>
                    setFilterHistoryByExecutor(event.target.checked)
                  }
                  disabled={!historyExecutors.length}
                  className="accent-[#34705d]"
                />
                Filtrar por executor
              </label>
              {filterHistoryByExecutor && (
                <label className="block">
                  <span className="field-label">Executor</span>
                  <select
                    value={selectedHistoryExecutor}
                    onChange={(event) =>
                      setSelectedHistoryExecutor(event.target.value)
                    }
                    className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-bold outline-none focus:border-[#34705d]"
                  >
                    <option value="">Todos os executores</option>
                    {historyExecutors.map((executor) => (
                      <option
                        key={`${executor.executor_type}:${executor.executor_id}`}
                        value={`${executor.executor_type}:${executor.executor_id}`}
                      >
                        {executor.executor_name} ·{" "}
                        {executor.executor_type === "administrator"
                          ? "Administrador"
                          : "Prestador de serviços"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {filteredHistoryTasks.map((task) => {
              const status = operationTaskStatuses.find(
                (item) => item.value === task.status,
              )
              const historyDate = task.end_at || task.start_at
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelectedHistoryTask(task)}
                  aria-label={`Ver detalhes da tarefa ${task.name}`}
                  className="w-full rounded-[20px] border border-[#ebe9e1] bg-white p-4 text-left transition hover:border-[#cbd9ce] focus:outline-none focus:ring-2 focus:ring-[#34705d]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-extrabold text-[#20352f]">
                      {task.name}
                    </h3>
                    <span className="shrink-0 rounded-full bg-[#edf4ef] px-2.5 py-1 text-[9px] font-extrabold text-[#34705d]">
                      {status?.label || task.status}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#64706a]">
                    Imóvel: {task.property_name}
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-[#89938d]">
                    Data:{" "}
                    {historyDate
                      ? new Date(historyDate).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Não definida"}
                  </p>
                  <p className="mt-3 text-[10px] font-extrabold text-[#34705d]">
                    Ver todos os dados
                  </p>
                </button>
              )
            })}
            {!filteredHistoryTasks.length && (
              <p className="rounded-2xl border border-[#ebe9e1] bg-white p-4 text-xs font-semibold text-[#89918d]">
                Nenhuma tarefa encontrada com esses filtros.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-7">
            {actionError && (
              <p
                role="alert"
                className="rounded-2xl border border-[#f1c8bd] bg-[#fff1ec] px-4 py-3 text-xs font-bold text-[#a84734]"
              >
                {actionError}
              </p>
            )}
            <label className="block">
              <span className="field-label">Mostrar checklists</span>
              <select
                value={checklistView}
                onChange={(event) => {
                  const selectedView = event.target.value
                  if (
                    selectedView === "all" ||
                    selectedView === "standard" ||
                    selectedView === "mine"
                  ) {
                    setChecklistView(selectedView)
                  }
                }}
                className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-bold outline-none focus:border-[#34705d]"
              >
                <option value="all">Todos</option>
                <option value="standard">Modelos padrão</option>
                <option value="mine">Minha lista</option>
              </select>
            </label>

            {checklistView !== "mine" && (
              <section>
                <div className="mb-3">
                  <h3 className="text-sm font-extrabold">Modelos padrão</h3>
                  <p className="mt-1 text-[10px] font-semibold text-[#89938d]">
                    Adicione uma cópia à sua lista para personalizá-la.
                  </p>
                </div>
                <div className="space-y-3">
                  {templates.map((template) => {
                    const alreadyAdded = checklists.some(
                      (checklist) =>
                        checklist.source_template_id === template.id,
                    )
                    return (
                      <ChecklistTemplateCard
                        key={template.id}
                        checklist={template}
                        alreadyAdded={alreadyAdded}
                        adding={addingTemplateId === template.id}
                        onAdd={() => void addTemplate(template.id)}
                      />
                    )
                  })}
                  {!templates.length && (
                    <p className="rounded-2xl border border-[#ebe9e1] bg-white p-4 text-xs font-semibold text-[#89918d]">
                      Nenhum modelo padrão disponível.
                    </p>
                  )}
                </div>
              </section>
            )}

            {checklistView !== "standard" && (
              <section>
                <div className="mb-3">
                  <h3 className="text-sm font-extrabold">Minha lista</h3>
                  <p className="mt-1 text-[10px] font-semibold text-[#89938d]">
                    Altere nome e itens sem modificar o modelo compartilhado.
                  </p>
                </div>
                <div className="space-y-3">
                  {checklists.map((checklist) => (
                    <PersonalChecklistCard
                      key={checklist.id}
                      checklist={checklist}
                      task={checklistTasks.find(
                        (task) => task.id === `checklist:${checklist.id}`,
                      )}
                      onToggleTask={onToggleTask}
                      onUpdate={onUpdateChecklist}
                      onDelete={onDeleteChecklist}
                    />
                  ))}
                  {!checklists.length && (
                    <p className="rounded-2xl border border-[#ebe9e1] bg-white p-4 text-xs font-semibold text-[#89918d]">
                      Sua lista está vazia. Adicione um modelo padrão ou crie um
                      checklist.
                    </p>
                  )}
                </div>
              </section>
            )}
          </div>
        )}
        <div className="mt-7 rounded-[24px] bg-[#173e37] p-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <Icon name="clipboard" />
            </div>
            <p className="text-[11px] font-semibold leading-relaxed text-white/80">
              {operationMessage}
            </p>
          </div>
        </div>
      </>
    </section>
    {selectedHistoryTask && (
      <OperationTaskDetailsDialog
        task={selectedHistoryTask}
        onClose={() => setSelectedHistoryTask(null)}
      />
    )}
    </>
  )
}

function OperationTaskDetailsDialog({
  task,
  onClose,
}: {
  task: OperationTask
  onClose: () => void
}) {
  const statusLabel =
    operationTaskStatuses.find((status) => status.value === task.status)?.label ??
    task.status
  const checklistItemCount = task.checklists.reduce(
    (total, checklist) => total + checklist.items.length,
    0,
  )

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#172321]/55 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-task-title"
        className="max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-[24px] bg-[#f8f7f2] p-5 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="history-task-title"
              className="break-words text-lg font-extrabold text-[#173e37]"
            >
              {task.name}
            </h2>
            <span className="mt-2 inline-flex rounded-full bg-[#e7f0eb] px-3 py-1 text-[10px] font-extrabold text-[#34705d]">
              {statusLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes da tarefa"
            className="shrink-0 rounded-xl border border-[#dfe2db] px-3 py-2 text-xs font-extrabold text-[#34705d]"
          >
            Fechar
          </button>
        </header>

        <dl className="mt-5 grid grid-cols-1 gap-3 rounded-2xl bg-white p-4 text-xs">
          <div>
            <dt className="font-bold text-[#89938d]">Imóvel</dt>
            <dd className="mt-1 font-extrabold text-[#20352f]">
              {task.property_name}
            </dd>
          </div>
          <div>
            <dt className="font-bold text-[#89938d]">Executor</dt>
            <dd className="mt-1 font-extrabold text-[#20352f]">
              {task.executor_name} ·{" "}
              {task.executor_type === "administrator"
                ? "Administrador"
                : "Prestador de serviços"}
            </dd>
          </div>
          <div>
            <dt className="font-bold text-[#89938d]">Período</dt>
            <dd className="mt-1 font-extrabold text-[#20352f]">
              {formatTaskSchedule(task.start_at, task.end_at)}
            </dd>
          </div>
          {task.executor_type === "provider" && (
            <div>
              <dt className="font-bold text-[#89938d]">
                Início pelo prestador
              </dt>
              <dd className="mt-1 font-extrabold text-[#20352f]">
                {task.provider_started ? "Confirmado" : "Não confirmado"}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-4 space-y-4">
          <section className="rounded-2xl bg-white p-4">
            <h3 className="text-xs font-extrabold text-[#34705d]">
              Observação
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#596761]">
              {task.observation || "Nenhuma observação registrada."}
            </p>
          </section>

          {task.provider_observation && (
            <section className="rounded-2xl bg-white p-4">
              <h3 className="text-xs font-extrabold text-[#34705d]">
                Retorno do prestador
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#596761]">
                {task.provider_observation}
              </p>
            </section>
          )}

          <section className="rounded-2xl bg-white p-4">
            <h3 className="text-xs font-extrabold text-[#34705d]">
              Checklists · {task.checklists.length} listas · {checklistItemCount}{" "}
              itens
            </h3>
            <div className="mt-3 space-y-4">
              {task.checklists.map((checklist) => (
                <div key={checklist.id}>
                  <h4 className="text-xs font-extrabold text-[#42504a]">
                    {checklist.title}
                  </h4>
                  {checklist.items.length ? (
                    <ul className="mt-2 space-y-2">
                      {checklist.items.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-xl bg-[#f7f8f4] p-3"
                        >
                          <p className="text-xs font-bold text-[#596761]">
                            {item.done ? "Concluído" : "Pendente"} ·{" "}
                            {item.title}
                          </p>
                          {item.description && (
                            <p className="mt-1 text-[10px] leading-relaxed text-[#89938d]">
                              {item.description}
                            </p>
                          )}
                          {item.rule && (
                            <p className="mt-1 text-[10px] leading-relaxed text-[#89938d]">
                              Regra: {item.rule}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-[10px] text-[#89938d]">
                      Nenhum item nesta lista.
                    </p>
                  )}
                </div>
              ))}
              {!task.checklists.length && (
                <p className="text-xs text-[#89938d]">
                  Nenhum checklist associado.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-2xl bg-white p-4">
            <h3 className="text-xs font-extrabold text-[#34705d]">
              Imagens de evidência · {task.images.length}
            </h3>
            {task.images.length ? (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {task.images.map((image) => {
                  const imageUrl = `/api/operation/tasks/${encodeURIComponent(task.id)}/images/${encodeURIComponent(image.id)}`
                  return (
                    <a
                      key={image.id}
                      href={imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="overflow-hidden rounded-xl border border-[#dfe2db]"
                    >
                      <img
                        src={imageUrl}
                        alt={`Evidência enviada em ${new Date(image.created_at).toLocaleString("pt-BR")}`}
                        loading="lazy"
                        className="aspect-square w-full object-cover"
                      />
                      <time
                        dateTime={image.created_at}
                        className="block p-2 text-[9px] font-semibold text-[#89938d]"
                      >
                        {new Date(image.created_at).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </time>
                    </a>
                  )
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#89938d]">
                Nenhuma imagem de evidência.
              </p>
            )}
          </section>

          {task.executor_type === "provider" && task.status !== "iniciar" && (
            <TaskMessages
              taskId={task.id}
              endpoint="/operation/tasks"
              legacyObservation={task.provider_observation}
              defaultOpen
            />
          )}
        </div>
      </section>
    </div>
  )
}

function OperationTaskCard({
  task,
  onEdit,
  onStatus,
  onToggleItem,
  onDelete,
}: {
  task: OperationTask
  onEdit: () => void
  onStatus: (id: string, status: OperationTaskStatus) => void
  onToggleItem: (
    taskId: string,
    itemId: string,
    completed: boolean,
  ) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [error, setError] = useState("")

  async function toggleItem(itemId: string, completed: boolean) {
    setError("")
    try {
      await onToggleItem(task.id, itemId, completed)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível atualizar o item.",
      )
    }
  }

  async function remove() {
    if (!window.confirm(`Excluir a tarefa "${task.name}"?`)) return
    setError("")
    try {
      await onDelete(task.id)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível excluir a tarefa.",
      )
    }
  }

  const statusLabel =
    operationTaskStatuses.find((status) => status.value === task.status)?.label ??
    task.status
  const checklistItemCount = task.checklists.reduce(
    (total, checklist) => total + checklist.items.length,
    0,
  )

  return (
    <article
      id={`operation-task-${task.id}`}
      tabIndex={-1}
      className="rounded-[22px] border border-[#e4e6df] bg-white p-4 shadow-[0_6px_18px_rgba(25,39,35,.04)] focus:outline-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-sm font-extrabold text-[#20352f]">
            {task.name}
          </h3>
          <p className="mt-1 text-[11px] font-semibold text-[#64706a]">
            {task.property_name}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="rounded-full border border-[#dfe2db] px-3 py-1.5 text-[10px] font-extrabold text-[#34705d]"
          >
            Editar
          </button>
          <button
            type="button"
            onClick={() => void remove()}
            className="rounded-full border border-[#f0d7d0] px-3 py-1.5 text-[10px] font-extrabold text-[#a84734]"
          >
            Excluir
          </button>
        </div>
      </div>
      <div className="mt-3 space-y-1 text-[10px] font-semibold text-[#89938d]">
        <p>{formatTaskSchedule(task.start_at, task.end_at)}</p>
        <p>
          Executor: {task.executor_name} ·{" "}
          {task.executor_type === "administrator"
            ? "Administrador"
            : "Prestador de serviços"}
        </p>
      </div>
      {task.observation && (
        <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-[#596761]">
          {task.observation}
        </p>
      )}
      {task.executor_type === "provider" && task.status !== "iniciar" && (
        <TaskMessages
          taskId={task.id}
          endpoint="/operation/tasks"
          legacyObservation={task.provider_observation}
        />
      )}
      {!!task.images.length && (
        <div className="mt-4">
          <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-[#34705d]">
            Imagens de evidência ({task.images.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {task.images.map((image) => (
              <a
                key={image.id}
                href={`/api/operation/tasks/${encodeURIComponent(task.id)}/images/${encodeURIComponent(image.id)}`}
                target="_blank"
                rel="noreferrer"
                className="block h-20 w-20 overflow-hidden rounded-xl border border-[#dfe2db]"
              >
                <img
                  src={`/api/operation/tasks/${encodeURIComponent(task.id)}/images/${encodeURIComponent(image.id)}`}
                  alt="Evidência enviada pelo prestador"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </a>
            ))}
          </div>
        </div>
      )}
      <label className="mt-4 block">
        <span className="field-label">Status · {statusLabel}</span>
        <select
          value={task.status}
          onChange={(event) => {
            const nextStatus = operationTaskStatuses.find(
              (status) => status.value === event.currentTarget.value,
            )?.value
            if (nextStatus) onStatus(task.id, nextStatus)
          }}
          className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-bold outline-none focus:border-[#34705d]"
        >
          {operationTaskStatuses.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>
      </label>
      <details className="mt-3 rounded-2xl bg-[#f7f8f4] p-3">
        <summary className="cursor-pointer text-xs font-extrabold text-[#34705d]">
          Checklists ({task.checklists.length}) · {checklistItemCount} itens
        </summary>
        <div className="mt-3 space-y-4">
          {task.checklists.map((checklist) => (
            <div key={checklist.id}>
              <h4 className="mb-2 text-xs font-extrabold text-[#42504a]">
                {checklist.title}
              </h4>
              <ul className="space-y-2">
                {checklist.items.map((item) => (
                  <li key={item.id}>
                    <label className="flex items-start gap-2 text-xs font-semibold text-[#596761]">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(event) =>
                          void toggleItem(item.id, event.currentTarget.checked)
                        }
                        className="mt-0.5 accent-[#34705d]"
                      />
                      <span className={item.done ? "line-through opacity-60" : ""}>
                        {item.title}
                      </span>
                    </label>
                    {item.description && (
                      <p className="ml-6 mt-1 text-[10px] text-[#89938d]">
                        {item.description}
                      </p>
                    )}
                  </li>
                ))}
                {!checklist.items.length && (
                  <li className="text-[10px] font-semibold text-[#89938d]">
                    Nenhum item neste checklist.
                  </li>
                )}
              </ul>
            </div>
          ))}
          {!task.checklists.length && (
            <p className="text-[10px] font-semibold text-[#89938d]">
              Nenhum checklist associado.
            </p>
          )}
        </div>
      </details>
      {error && (
        <p role="alert" className="mt-3 text-[11px] font-bold text-[#a84734]">
          {error}
        </p>
      )}
    </article>
  )
}

function toLocalDateTimeInput(value: string | null | undefined) {
  if (!value) return ""
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16)
}

function fromLocalDateTimeInput(value: string) {
  return value ? new Date(value).toISOString() : null
}

function TaskEditorSheet({
  task,
  properties,
  people,
  checklists,
  onClose,
  onSave,
}: {
  task: OperationTask | null
  properties: Property[]
  people: Person[]
  checklists: PersonalChecklist[]
  onClose: () => void
  onSave: (data: OperationTaskPayload) => Promise<void>
}) {
  const [name, setName] = useState("")
  const [observation, setObservation] = useState("")
  const [propertyId, setPropertyId] = useState("")
  const [startAt, setStartAt] = useState("")
  const [endAt, setEndAt] = useState("")
  const [executorValue, setExecutorValue] = useState("")
  const [checklistIds, setChecklistIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const checklistOptions = useMemo(() => {
    const options = [
      ...checklists.map((checklist) => ({
        id: checklist.id,
        title: checklist.title,
      })),
    ]
    for (const attached of task?.checklists || []) {
      if (!options.some((option) => option.id === attached.source_checklist_id)) {
        options.push({
          id: attached.source_checklist_id,
          title: `${attached.title} (cópia desta tarefa)`,
        })
      }
    }
    return options
  }, [checklists, task])

  const activeExecutors = people.filter(
    (person) =>
      !person.isArchived &&
      (person.kind === "administrator" || person.kind === "provider"),
  )
  const archivedCurrentExecutor = task
    ? people.find(
        (person) =>
          person.isArchived &&
          person.kind === task.executor_type &&
          person.id.split(":").pop() === task.executor_id,
      )
    : undefined
  const executors = archivedCurrentExecutor
    ? [...activeExecutors, archivedCurrentExecutor]
    : activeExecutors

  useEffect(() => {
    setName(task?.name || "")
    setObservation(task?.observation || "")
    setPropertyId(task?.property_id || "")
    setStartAt(toLocalDateTimeInput(task?.start_at))
    setEndAt(toLocalDateTimeInput(task?.end_at))
    setExecutorValue(
      task ? `${task.executor_type}:${task.executor_id}` : "",
    )
    setChecklistIds(
      task?.checklists.map((checklist) => checklist.source_checklist_id) || [],
    )
    setError("")
  }, [task])

  function toggleChecklist(checklistId: string) {
    setChecklistIds((current) =>
      current.includes(checklistId)
        ? current.filter((id) => id !== checklistId)
        : [...current, checklistId],
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    const cleanedName = name.trim()
    const [executorType, executorId] = executorValue.split(":")

    if (cleanedName.length < 2) {
      setError("Informe um nome com pelo menos 2 caracteres.")
      return
    }
    if (!propertyId) {
      setError("Selecione o imóvel obrigatório da tarefa.")
      return
    }
    if (
      !executorId ||
      (executorType !== "administrator" && executorType !== "provider")
    ) {
      setError("Selecione um administrador ou prestador de serviços.")
      return
    }
    if (
      startAt &&
      endAt &&
      new Date(startAt).getTime() > new Date(endAt).getTime()
    ) {
      setError("A data de início deve ser anterior à data de fim.")
      return
    }

    setSaving(true)
    try {
      await onSave({
        name: cleanedName,
        observation: observation.trim(),
        propertyId,
        startAt: fromLocalDateTimeInput(startAt),
        endAt: fromLocalDateTimeInput(endAt),
        executorType,
        executorId,
        checklistIds,
      })
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível salvar a tarefa.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#172321]/40">
      <section className="flex max-h-[95dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[28px] bg-[#f8f7f2] shadow-2xl">
        <header className="flex items-center justify-between border-b border-[#e5e3dc] px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#89918d]">
              Operação
            </p>
            <h2 className="text-xl font-extrabold">
              {task ? "Editar tarefa" : "Nova tarefa"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="icon-button"
            aria-label="Fechar formulário"
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
            {error && (
              <p
                role="alert"
                className="rounded-2xl border border-[#f1c8bd] bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
              >
                {error}
              </p>
            )}
            <Field
              label="Nome da tarefa"
              placeholder="Ex.: Preparar imóvel para o check-in"
              value={name}
              onChange={setName}
              required
              maxLength={160}
            />
            <label className="block">
              <span className="field-label">Imóvel · obrigatório</span>
              <select
                value={propertyId}
                onChange={(event) => setPropertyId(event.target.value)}
                required
                className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold outline-none focus:border-[#34705d]"
              >
                <option value="">Selecione um imóvel</option>
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
              {!properties.length && (
                <span className="mt-1 block text-[10px] font-semibold text-[#a84734]">
                  Cadastre ou vincule um imóvel antes de criar a tarefa.
                </span>
              )}
            </label>
            <label className="block">
              <span className="field-label">Executor · obrigatório</span>
              <select
                value={executorValue}
                onChange={(event) => setExecutorValue(event.target.value)}
                required
                className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold outline-none focus:border-[#34705d]"
              >
                <option value="">Selecione um executor</option>
                {executors.map((person) => {
                  const personId = person.id.split(":").pop() || ""
                  const executorKey = `${person.kind}:${personId}`
                  return (
                    <option key={executorKey} value={executorKey}>
                      {person.name} ·{" "}
                      {person.kind === "administrator"
                        ? "Administrador"
                        : "Prestador de serviços"}
                      {person.isArchived ? " (arquivado)" : ""}
                    </option>
                  )
                })}
              </select>
              {!executors.length && (
                <span className="mt-1 block text-[10px] font-semibold text-[#a84734]">
                  Cadastre um administrador ou prestador antes de criar a tarefa.
                </span>
              )}
            </label>
            <div className="grid grid-cols-1 gap-3">
              <label className="block">
                <span className="field-label">Data e hora de início</span>
                <input
                  type="datetime-local"
                  value={startAt}
                  max={endAt || undefined}
                  onChange={(event) => setStartAt(event.target.value)}
                  className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-semibold outline-none focus:border-[#34705d]"
                />
              </label>
              <label className="block">
                <span className="field-label">Data e hora de fim</span>
                <input
                  type="datetime-local"
                  value={endAt}
                  min={startAt || undefined}
                  onChange={(event) => setEndAt(event.target.value)}
                  className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-semibold outline-none focus:border-[#34705d]"
                />
              </label>
            </div>
            <label className="block">
              <span className="field-label">Observação</span>
              <textarea
                value={observation}
                onChange={(event) => setObservation(event.target.value)}
                rows={3}
                maxLength={2000}
                className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold outline-none focus:border-[#34705d]"
                placeholder="Detalhes importantes para a execução"
              />
            </label>
            <fieldset className="rounded-2xl border border-[#e4e6df] bg-white p-4">
              <legend className="px-1 text-xs font-extrabold text-[#20352f]">
                Checklists da tarefa
              </legend>
              <p className="mb-3 text-[10px] font-semibold text-[#89938d]">
                Cada seleção será copiada para esta tarefa com progresso
                independente.
              </p>
              <div className="space-y-2">
                {checklistOptions.map((checklist) => (
                  <label
                    key={checklist.id}
                    className="flex items-start gap-2 text-xs font-semibold text-[#596761]"
                  >
                    <input
                      type="checkbox"
                      checked={checklistIds.includes(checklist.id)}
                      onChange={() => toggleChecklist(checklist.id)}
                      className="mt-0.5 accent-[#34705d]"
                    />
                    <span>{checklist.title}</span>
                  </label>
                ))}
                {!checklistOptions.length && (
                  <p className="text-[10px] font-semibold text-[#89938d]">
                    Nenhum checklist disponível. Você pode salvar a tarefa sem
                    checklists.
                  </p>
                )}
              </div>
            </fieldset>
          </div>
          <footer className="border-t border-[#e5e3dc] bg-[#f8f7f2] px-5 py-4">
            <button
              type="submit"
              disabled={
                saving || !properties.length || !executors.length
              }
              className="primary-button disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Salvando..." : task ? "Salvar alterações" : "Criar tarefa"}
              <Icon name="arrow" size={18} />
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function ChecklistTemplateCard({
  checklist,
  alreadyAdded,
  adding,
  onAdd,
}: {
  checklist: ChecklistTemplate
  alreadyAdded: boolean
  adding: boolean
  onAdd: () => void
}) {
  return (
    <article className="rounded-[22px] border border-[#dce6df] bg-white p-4 shadow-[0_6px_18px_rgba(25,39,35,.04)]">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-extrabold text-[#20352f]">
          {checklist.title}
        </h3>
        <span className="shrink-0 rounded-full bg-[#edf4ef] px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[.12em] text-[#34705d]">
          Padrão
        </span>
      </div>
      {checklist.description && (
        <p className="mt-2 text-xs leading-5 text-[#77837d]">
          {checklist.description}
        </p>
      )}
      <ol className="mt-4 space-y-2 border-t border-[#eef0ea] pt-3">
        {checklist.items.map((item, index) => (
          <li key={item.id} className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f0f3ee] text-[9px] font-extrabold text-[#61766d]">
              {index + 1}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#42504a]">{item.title}</p>
              {item.description && (
                <p className="mt-1 text-[10px] leading-4 text-[#89938d]">
                  {item.description}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onAdd}
        disabled={alreadyAdded || adding}
        className="mt-4 w-full rounded-full border border-[#d7e3da] bg-[#f2f7f3] px-4 py-2.5 text-xs font-extrabold text-[#34705d] transition hover:bg-[#e8f1eb] disabled:cursor-default disabled:opacity-70"
      >
        {adding
          ? "Adicionando..."
          : alreadyAdded
            ? "Já está na minha lista"
            : "Adicionar à minha lista"}
      </button>
    </article>
  )
}

function PersonalChecklistCard({
  checklist,
  task,
  onToggleTask,
  onUpdate,
  onDelete,
}: {
  checklist: PersonalChecklist
  task?: Task
  onToggleTask: (id: string) => void
  onUpdate: (
    id: string,
    data: { title: string; items: string[] },
  ) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(checklist.title)
  const [itemsText, setItemsText] = useState(
    checklist.items.map((item) => item.title).join("\n"),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")

    const cleanedTitle = title.trim()
    const items = itemsText
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean)

    if (cleanedTitle.length < 2) {
      setError("O nome deve ter pelo menos 2 caracteres.")
      return
    }
    if (items.length > 50) {
      setError("Cada checklist pode ter no máximo 50 itens.")
      return
    }
    if (items.some((item) => item.length > 160)) {
      setError("Cada item pode ter no máximo 160 caracteres.")
      return
    }

    setSaving(true)
    try {
      await onUpdate(checklist.id, { title: cleanedTitle, items })
      setEditing(false)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível salvar o checklist.",
      )
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!window.confirm(`Remover "${checklist.title}" da sua lista?`)) return
    setSaving(true)
    setError("")
    try {
      await onDelete(checklist.id)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível remover o checklist.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className="rounded-[22px] border border-[#e4e6df] bg-white p-4 shadow-[0_6px_18px_rgba(25,39,35,.04)]">
      {editing ? (
        <form onSubmit={save} className="space-y-3">
          <Field
            label="Nome do checklist"
            value={title}
            onChange={setTitle}
            required
            maxLength={160}
          />
          <label className="block">
            <span className="field-label">Itens, um por linha</span>
            <textarea
              value={itemsText}
              onChange={(event) => setItemsText(event.target.value)}
              rows={5}
              className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-sm font-semibold outline-none focus:border-[#34705d]"
              placeholder="Digite os itens do checklist"
            />
          </label>
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#f1c8bd] bg-[#fff1ec] px-3 py-2 text-[11px] font-bold text-[#a84734]"
            >
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setTitle(checklist.title)
                setItemsText(checklist.items.map((item) => item.title).join("\n"))
                setEditing(false)
                setError("")
              }}
              disabled={saving}
              className="flex-1 rounded-full border border-[#dfe2db] px-3 py-2.5 text-xs font-extrabold text-[#59645f] disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-full bg-[#173e37] px-3 py-2.5 text-xs font-extrabold text-white disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="break-words text-sm font-extrabold text-[#20352f]">
                {checklist.title}
              </h4>
              <p className="mt-1 text-[9px] font-extrabold uppercase tracking-[.12em] text-[#89938d]">
                {checklist.source_template_id
                  ? "Cópia personalizada do padrão"
                  : "Checklist pessoal"}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTitle(checklist.title)
                  setItemsText(
                    checklist.items.map((item) => item.title).join("\n"),
                  )
                  setEditing(true)
                  setError("")
                }}
                disabled={saving}
                className="rounded-full border border-[#dfe2db] px-3 py-1.5 text-[10px] font-extrabold text-[#34705d] disabled:opacity-60"
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => void remove()}
                disabled={saving}
                className="rounded-full border border-[#f0d7d0] px-3 py-1.5 text-[10px] font-extrabold text-[#a84734] disabled:opacity-60"
              >
                Remover
              </button>
            </div>
          </div>
          <ol className="mt-3 space-y-2 border-t border-[#eef0ea] pt-3">
            {checklist.items.map((item, index) => (
              <li key={item.id} className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f0f3ee] text-[9px] font-extrabold text-[#61766d]">
                  {index + 1}
                </span>
                <p className="text-xs font-semibold text-[#596761]">
                  {item.title}
                </p>
              </li>
            ))}
            {!checklist.items.length && (
              <li className="text-xs font-semibold text-[#89938d]">
                Nenhum item cadastrado.
              </li>
            )}
          </ol>
          {task && (
            <button
              type="button"
              onClick={() => onToggleTask(task.id)}
              className={`mt-4 rounded-full px-3 py-2 text-[10px] font-extrabold ${
                task.done
                  ? "bg-[#e4f1e9] text-[#34705d]"
                  : "bg-[#f5eee7] text-[#a75e42]"
              }`}
            >
              {task.done ? "Concluído · marcar pendente" : "Marcar concluído"}
            </button>
          )}
        </>
      )}
      {!editing && error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#f1c8bd] bg-[#fff1ec] px-3 py-2 text-[11px] font-bold text-[#a84734]"
        >
          {error}
        </p>
      )}
    </article>
  )
}

function ProviderActivationModal({
  credentials,
  onClose,
}: {
  credentials: {
    fullName: string
    email: string
    temporaryPassword: string
  }
  onClose: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#172321]/55 p-5"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-activation-title"
        className="w-full max-w-[420px] rounded-[26px] bg-white p-6 shadow-2xl"
      >
        <p className="text-xs font-extrabold uppercase tracking-[.15em] text-[#34705d]">
          Usuário ativado
        </p>
        <h2
          id="provider-activation-title"
          className="mt-2 text-xl font-extrabold"
        >
          Dados de acesso de {credentials.fullName}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#68736d]">
          Compartilhe estes dados com o prestador. A senha deverá ser alterada
          no primeiro acesso.
        </p>
        <label className="mt-5 block text-xs font-extrabold text-[#59645f]">
          E-mail de acesso
          <input
            readOnly
            value={credentials.email}
            className="mt-2 w-full select-all rounded-xl border border-[#dfe2db] bg-[#f8f7f2] px-3 py-3 text-sm font-bold text-[#172321]"
          />
        </label>
        <label className="mt-4 block text-xs font-extrabold text-[#59645f]">
          Senha temporária
          <input
            readOnly
            value={credentials.temporaryPassword}
            className="mt-2 w-full select-all rounded-xl border border-[#dfe2db] bg-[#f8f7f2] px-3 py-3 text-sm font-bold text-[#172321]"
          />
        </label>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-[#173e37] px-4 py-3 text-sm font-extrabold text-white"
        >
          Entendi
        </button>
      </section>
    </div>
  )
}

function PeopleScreen({
  filter,
  setFilter,
  people,
  onAdd,
  onEdit,
  onArchive,
  onReactivate,
  onActivate,
}: {
  filter: string
  setFilter: (value: string) => void
  people: Person[]
  onAdd: () => void
  onEdit: (person: Person) => void
  onArchive: (person: Person) => void
  onReactivate: (person: Person) => void
  onActivate: (person: Person) => void
}) {
  const [showArchived, setShowArchived] = useState(false)
  const [payingPerson, setPayingPerson] = useState<Person | null>(null)
  const filtered = people.filter((person) => {
    if (person.isArchived !== showArchived) return false
    if (filter === "Todos") return true
    if (filter === "Admins") return person.kind === "administrator"
    if (filter === "Prepostos") return person.kind === "proxy"
    return person.kind === "provider"
  })
  return (
    <>
      <section>
        <div className="px-5">
          <div className="mb-5 flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-2xl border border-[#e2e1da] bg-white px-4 py-3 text-[#8e9692]">
              <Icon name="search" size={18} />
              <span className="text-sm font-semibold">Buscar pessoa</span>
            </div>
            <button
              onClick={onAdd}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ed765f] text-white shadow-[0_8px_20px_rgba(237,118,95,.25)]"
              aria-label="Adicionar pessoa"
            >
              <Icon name="userPlus" size={19} />
            </button>
          </div>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-5 pb-5">
          {["Todos", "Admins", "Prepostos", "Prestadores"].map((item) => (
            <button
              key={item}
              onClick={() => setFilter(item)}
              className={`shrink-0 rounded-full px-4 py-2 text-[11px] font-extrabold transition ${
                filter === item
                  ? "bg-[#173e37] text-white"
                  : "border border-[#dfded7] bg-white text-[#707a76]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="mx-5 mb-5 rounded-[20px] bg-[#e7f0eb] p-4">
          <p className="text-[11px] font-bold leading-relaxed text-[#48645d]">
            Arquivar mantém tarefas, vínculos e histórico. Marque “Mostrar
            excluídos” para reativar uma pessoa.
          </p>
        </div>
        <div className="px-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold">
              {filtered.length} pessoas
            </h2>
            <label className="flex shrink-0 items-center gap-2 text-[10px] font-bold text-[#59645f]">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
                className="h-4 w-4 accent-[#173e37]"
              />
              Mostrar excluídos
            </label>
          </div>
          <div className="overflow-hidden rounded-[24px] border border-[#e5e3dc] bg-white">
            {filtered.map((person, index) => (
              <PersonRow
                key={person.id}
                person={person}
                last={index === filtered.length - 1}
                onEdit={() => onEdit(person)}
                onArchive={() => onArchive(person)}
                onReactivate={() => onReactivate(person)}
                onActivate={() => onActivate(person)}
                onPay={() => setPayingPerson(person)}
              />
            ))}
            {!filtered.length && (
              <p className="p-4 text-xs font-semibold text-[#89918d]">
                Nenhuma pessoa cadastrada nesta categoria.
              </p>
            )}
          </div>
        </div>
      </section>
      {payingPerson && (
        <PixPaymentDialog
          person={payingPerson}
          onClose={() => setPayingPerson(null)}
        />
      )}
    </>
  )
}

function PersonRow({
  person,
  last,
  onEdit,
  onArchive,
  onReactivate,
  onActivate,
  onPay,
}: {
  person: Person
  last: boolean
  onEdit: () => void
  onArchive: () => void
  onReactivate: () => void
  onActivate: () => void
  onPay: () => void
}) {
  const colors: Record<string, string> = {
    coral: "bg-[#f9d8d0] text-[#b8523e]",
    navy: "bg-[#dce7e4] text-[#234e45]",
    green: "bg-[#dcefe5] text-[#34705d]",
    orange: "bg-[#f7e7d6] text-[#c16b38]",
    purple: "bg-[#e9e2f3] text-[#67578b]",
  }
  return (
    <article
      className={`p-4 ${
        last ? "" : "border-b border-[#eeece6]"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`avatar ${colors[person.color]}`}>{person.initials}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-extrabold">{person.name}</p>
            {person.isArchived && (
              <span className="rounded-full bg-[#f0eee7] px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-[#7b7062]">
                Excluído
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-[10px] font-semibold text-[#8a928f]">
            {person.role}
          </p>
          {person.email && (
            <p className="mt-1 truncate text-[9px] font-semibold text-[#64706a]">
              {person.email}
            </p>
          )}
          {person.phone && (
            <p className="mt-1 text-[9px] font-semibold text-[#64706a]">
              {person.phone}
            </p>
          )}
          {person.address && (
            <p className="mt-1 truncate text-[9px] font-semibold text-[#64706a]">
              {person.address}
            </p>
          )}
          {(person.city || person.state) && (
            <p className="mt-1 truncate text-[9px] font-semibold text-[#64706a]">
              {[person.city, person.state].filter(Boolean).join(", ")}
            </p>
          )}
          {person.kind === "provider" && person.pixCode && (
            <p className="mt-1 break-all text-[9px] font-semibold text-[#64706a]">
              PIX: {person.pixCode}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        {person.kind === "provider" && !person.isArchived && (
          <button
            type="button"
            onClick={onPay}
            className="rounded-xl bg-[#173e37] px-3 py-2 text-[10px] font-extrabold text-white"
          >
            Pague
          </button>
        )}
        {person.kind === "provider" && !person.isArchived && (
          <button
            type="button"
            onClick={onActivate}
            disabled={person.hasPlatformUser}
            className="rounded-xl bg-[#e7f0eb] px-3 py-2 text-[10px] font-extrabold text-[#34705d] disabled:cursor-not-allowed disabled:bg-[#f0eee7] disabled:text-[#827b70]"
          >
            {person.hasPlatformUser ? "Usu Ativo" : "Ativar Usu"}
          </button>
        )}
        <button
          type="button"
          onClick={onEdit}
          className="rounded-xl border border-[#dfe2db] px-3 py-2 text-[10px] font-extrabold text-[#34705d]"
        >
          Alterar
        </button>
        {person.isArchived ? (
          <button
            type="button"
            onClick={onReactivate}
            className="rounded-xl bg-[#e7f0eb] px-3 py-2 text-[10px] font-extrabold text-[#34705d]"
          >
            Reativar
          </button>
        ) : (
          <button
            type="button"
            onClick={onArchive}
            className="rounded-xl bg-[#fff1ec] px-3 py-2 text-[10px] font-extrabold text-[#a84734]"
          >
            Arquivar
          </button>
        )}
      </div>
    </article>
  )
}

function PixPaymentDialog({
  person,
  onClose,
}: {
  person: Person
  onClose: () => void
}) {
  const [amount, setAmount] = useState("")
  const [qrCode, setQrCode] = useState("")
  const [pixPayload, setPixPayload] = useState("")
  const [error, setError] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [copied, setCopied] = useState(false)

  async function generatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setCopied(false)
    setQrCode("")
    setPixPayload("")

    const normalizedAmount = amount.trim().replace(",", ".")
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalizedAmount)) {
      setError("Informe um valor válido, com até duas casas decimais.")
      return
    }

    const amountInCents = Math.round(Number(normalizedAmount) * 100)
    if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
      setError("O valor do pagamento deve ser maior que zero.")
      return
    }

    setIsGenerating(true)
    try {
      const payload = createPixPayload({
        key: person.pixCode,
        amountInCents,
        receiverName: person.name,
        city: person.city,
      })
      const image = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 256,
      })
      setPixPayload(payload)
      setQrCode(image)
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

  const parsedAmount = Number(amount.trim().replace(",", "."))
  const formattedAmount =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? new Intl.NumberFormat("pt-BR", {
          style: "currency",
          currency: "BRL",
        }).format(parsedAmount)
      : ""

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#172321]/55 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pix-payment-title"
        className="max-h-[90vh] w-full max-w-[420px] overflow-y-auto rounded-[24px] bg-[#fbfaf7] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="pix-payment-title"
              className="text-lg font-extrabold text-[#173e37]"
            >
              Pagamento Pix
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#64706a]">
              Para {person.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#dfe2db] px-3 py-2 text-xs font-extrabold text-[#34705d]"
          >
            Fechar
          </button>
        </div>

        {!person.pixCode.trim() && (
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-[#f1c8bd] bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
          >
            Este prestador ainda não tem uma chave Pix cadastrada. Adicione a
            chave em Alterar para gerar o pagamento.
          </p>
        )}

        <form onSubmit={generatePayment}>
          <label className="mt-5 block">
            <span className="field-label">Valor do pagamento (R$)</span>
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value)
                setError("")
                setQrCode("")
                setPixPayload("")
              }}
              placeholder="0,00"
              className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-sm font-bold outline-none focus:border-[#34705d]"
            />
          </label>
          <button
            type="submit"
            disabled={!person.pixCode.trim() || isGenerating}
            className="primary-button mt-4 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? "Gerando..." : "Gerar QR Code"}
          </button>
        </form>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
          >
            {error}
          </p>
        )}

        {qrCode && (
          <div className="mt-5 rounded-2xl border border-[#e5e3dc] bg-white p-4 text-center">
            <p className="text-sm font-extrabold text-[#173e37]">
              {formattedAmount}
            </p>
            <img
              src={qrCode}
              alt={`QR Code Pix de ${formattedAmount} para ${person.name}`}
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
          </div>
        )}
      </section>
    </div>
  )
}

function BottomNav({
  active,
  setActive,
}: {
  active: Tab
  setActive: (tab: Tab) => void
}) {
  const items: { id: Tab; icon: IconName; label: string }[] = [
    { id: "home", icon: "home", label: "Início" },
    { id: "properties", icon: "building", label: "Imóveis" },
    { id: "operation", icon: "check", label: "Operação" },
    { id: "people", icon: "users", label: "Pessoas" },
  ]
  return (
    <nav className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-[460px] -translate-x-1/2 items-center justify-around border-t border-[#deded8] bg-[#fbfaf7]/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => setActive(item.id)}
          className={`relative flex w-20 flex-col items-center gap-1 rounded-2xl py-2 text-[9px] font-extrabold transition ${
            active === item.id ? "text-[#173e37]" : "text-[#9aa09d]"
          }`}
        >
          {active === item.id && (
            <span className="absolute -top-2 h-[3px] w-6 rounded-full bg-[#ed765f]" />
          )}
          <Icon name={item.icon} size={21} />
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  )
}

function PropertyDetail({
  property,
  onClose,
  onManageEquipment,
  onEdit,
  onDelete,
}: {
  property: Property
  onClose: () => void
  onManageEquipment: () => void
  onEdit: () => void
  onDelete: () => Promise<void>
}) {
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false)

  async function confirmDeleteProperty() {
    setDeleteError("")
    setDeleting(true)
    try {
      await onDelete()
      setShowDeleteConfirmation(false)
    } catch (reason) {
      setDeleteError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível excluir o imóvel.",
      )
      setShowDeleteConfirmation(false)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="absolute bottom-0 left-1/2 max-h-[92dvh] w-full max-w-[460px] -translate-x-1/2 overflow-y-auto rounded-t-[32px] bg-[#f8f7f2] animate-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-56">
          <img
            src={property.image}
            alt=""
            className="h-full w-full rounded-t-[32px] object-cover"
          />
          <div className="absolute inset-0 rounded-t-[32px] bg-gradient-to-t from-black/60 via-transparent to-black/20" />
          <button
            onClick={onClose}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#172321]"
          >
            <Icon name="close" size={19} />
          </button>
          <div className="absolute bottom-5 left-5 text-white">
            <span className="rounded-full bg-[#e8f4ec]/90 px-2.5 py-1 text-[9px] font-extrabold text-[#285a4c]">
              {property.status}
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-[-.04em]">
              {property.name}
            </h2>
            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-white/75">
              <Icon name="pin" size={13} />
              {property.location}
            </p>
          </div>
        </div>
        <div className="p-5 pb-10">
          <button
            type="button"
            onClick={onManageEquipment}
            className="mb-4 flex w-full items-center justify-between rounded-2xl bg-[#e7f0eb] p-4 text-left"
          >
            <p className="text-sm font-extrabold text-[#234e45]">
              {property.equipmentCount}{" "}
              {property.equipmentCount === 1
                ? "equipamento cadastrado"
                : "equipamentos cadastrados"}
            </p>
            <span className="text-xs font-extrabold text-[#34705d] underline">
              Gerenciar
            </span>
          </button>
          <p className="rounded-2xl bg-white p-4 text-xs font-semibold leading-relaxed text-[#89918d]">
            Administradores:{" "}
            {property.owners.map((owner) => owner.name).join(", ") ||
              "Não informado"}
            . Tarefas e prestadores ainda não são vinculados a imóveis.
          </p>
          <button onClick={onEdit} className="primary-button mt-5">
            Editar dados do imóvel
            <Icon name="arrow" size={18} />
          </button>
          {deleteError && (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
            >
              {deleteError}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              setDeleteError("")
              setShowDeleteConfirmation(true)
            }}
            disabled={deleting}
            className="mt-3 w-full rounded-xl bg-[#fff1ec] px-4 py-3 text-xs font-extrabold text-[#a84734] disabled:cursor-wait disabled:opacity-60"
          >
            Excluir imóvel
          </button>
        </div>
      </div>
      {showDeleteConfirmation && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#172321]/55 p-5 backdrop-blur-sm"
          onClick={() => {
            if (!deleting) setShowDeleteConfirmation(false)
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-property-title"
            aria-describedby="delete-property-description"
            className="w-full max-w-[360px] rounded-[28px] border border-white/70 bg-[#fbfaf7] p-6 shadow-[0_24px_70px_rgba(15,35,30,.3)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff1ec] text-lg font-black text-[#a84734]">
              !
            </div>
            <h2
              id="delete-property-title"
              className="text-xl font-extrabold tracking-[-.03em] text-[#173e37]"
            >
              Excluir imóvel
            </h2>
            <p
              id="delete-property-description"
              className="mt-3 text-sm leading-relaxed text-[#59645f]"
            >
              Confirma a exclusão do imóvel "{property.name}"? Essa ação não
              poderá ser desfeita.
            </p>
            {deleting && (
              <p className="mt-3 text-xs font-bold text-[#64706a]">
                Excluindo imóvel...
              </p>
            )}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                autoFocus
                disabled={deleting}
                onClick={() => setShowDeleteConfirmation(false)}
                className="rounded-xl border border-[#dfe2db] bg-white px-4 py-3 text-xs font-extrabold text-[#59645f] disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDeleteProperty()}
                className="rounded-xl bg-[#a84734] px-4 py-3 text-xs font-extrabold text-white disabled:cursor-wait disabled:opacity-60"
              >
                {deleting ? "Excluindo..." : "Confirmar exclusão"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function EquipmentPage({
  property,
  onBack,
}: {
  property: Property
  onBack: (equipmentCount: number) => void
}) {
  const [equipment, setEquipment] = useState<EquipmentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [editorOpen, setEditorOpen] = useState(false)
  const [selectedEquipment, setSelectedEquipment] =
    useState<EquipmentRecord | null>(null)
  const [equipmentToDelete, setEquipmentToDelete] =
    useState<EquipmentRecord | null>(null)
  const [deletingEquipment, setDeletingEquipment] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [observation, setObservation] = useState("")
  const [photoFiles, setPhotoFiles] = useState<File[]>([])
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function loadEquipment() {
    setLoading(true)
    try {
      const result = await api<{ equipment: EquipmentRecord[] }>(
        `/properties/${encodeURIComponent(property.id)}/equipment`,
      )
      setEquipment(result.equipment)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível carregar os equipamentos.",
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadEquipment()
  }, [property.id])

  function startCreate() {
    setSelectedEquipment(null)
    setName("")
    setDescription("")
    setObservation("")
    setPhotoFiles([])
    setError("")
    setEditorOpen(true)
  }

  function startEdit(item: EquipmentRecord) {
    setSelectedEquipment(item)
    setName(item.name)
    setDescription(item.description)
    setObservation(item.observation)
    setPhotoFiles([])
    setError("")
    setEditorOpen(true)
  }

  function choosePhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files || [])
    event.currentTarget.value = ""
    if (!files.length) return

    if (
      files.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 5 * 1024 * 1024,
      )
    ) {
      setError("As fotos devem ser JPEG, PNG ou WebP e ter até 5 MB cada.")
      return
    }

    const existingCount = selectedEquipment?.photos.length || 0
    if (existingCount + photoFiles.length + files.length > 10) {
      setError("Cada equipamento pode ter até 10 fotos.")
      return
    }

    setError("")
    setPhotoFiles((current) => [...current, ...files])
  }

  async function saveEquipment() {
    setError("")
    setSaving(true)
    try {
      const path = `/properties/${encodeURIComponent(property.id)}/equipment`
      let equipmentId = selectedEquipment?.id
      const values = {
        name,
        description,
        observation,
      }

      if (equipmentId) {
        await api(`${path}/${encodeURIComponent(equipmentId)}`, {
          method: "PATCH",
          body: JSON.stringify(values),
        })
      } else {
        const created = await api<{ id: string }>(path, {
          method: "POST",
          body: JSON.stringify(values),
        })
        equipmentId = created.id
        const newEquipment = {
          id: equipmentId,
          ...values,
          photos: [],
        }
        setSelectedEquipment(newEquipment)
        setEquipment((current) => [newEquipment, ...current])
      }

      for (const file of photoFiles) {
        const imageDataUrl = await readImageDataUrl(file)
        const uploadedPhoto = await api<{ id: string }>(
          `${path}/${encodeURIComponent(equipmentId)}/photos`,
          {
            method: "POST",
            body: JSON.stringify({ imageDataUrl }),
          },
        )
        setSelectedEquipment((current) =>
          current
            ? {
                ...current,
                photos: [
                  ...current.photos,
                  {
                    id: uploadedPhoto.id,
                    url: `${path}/${encodeURIComponent(equipmentId)}/photos/${encodeURIComponent(uploadedPhoto.id)}`,
                  },
                ],
              }
            : current,
        )
        setPhotoFiles((current) => current.filter((item) => item !== file))
      }

      await loadEquipment()
      setEditorOpen(false)
      setSelectedEquipment(null)
      setPhotoFiles([])
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível salvar o equipamento.",
      )
    } finally {
      setSaving(false)
    }
  }

  async function deleteEquipment(item: EquipmentRecord) {
    setError("")
    setDeletingEquipment(true)
    try {
      await api(
        `/properties/${encodeURIComponent(property.id)}/equipment/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      )
      setEquipment((current) =>
        current.filter((equipmentItem) => equipmentItem.id !== item.id),
      )
      setEquipmentToDelete(null)
      await loadEquipment()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível excluir o equipamento.",
      )
      setEquipmentToDelete(null)
    } finally {
      setDeletingEquipment(false)
    }
  }

  async function deletePhoto(photo: EquipmentPhoto) {
    if (!selectedEquipment) return
    try {
      await api(
        `/properties/${encodeURIComponent(property.id)}/equipment/${encodeURIComponent(selectedEquipment.id)}/photos/${encodeURIComponent(photo.id)}`,
        { method: "DELETE" },
      )
      setSelectedEquipment((current) =>
        current
          ? {
              ...current,
              photos: current.photos.filter((item) => item.id !== photo.id),
            }
          : current,
      )
      setEquipment((current) =>
        current.map((item) =>
          item.id === selectedEquipment.id
            ? {
                ...item,
                photos: item.photos.filter((entry) => entry.id !== photo.id),
              }
            : item,
        ),
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível excluir a foto.",
      )
    }
  }

  return (
    <div className="fixed inset-0 z-[70] bg-[#f8f7f2]">
      <div className="mx-auto flex h-full w-full max-w-[460px] flex-col">
        <header className="flex items-center gap-3 border-b border-[#e5e3dc] px-5 py-5">
          <button
            onClick={() => onBack(equipment.length)}
            className="icon-button"
            aria-label="Voltar"
          >
            <Icon name="arrow" size={19} className="rotate-180" />
          </button>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#89918d]">
              {property.name}
            </p>
            <h1 className="text-xl font-extrabold">Equipamentos</h1>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-5 py-5 pb-10">
          {error && (
            <p
              role="alert"
              className="mb-4 rounded-2xl bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
            >
              {error}
            </p>
          )}

          {editorOpen ? (
            <section className="space-y-4 rounded-[24px] border border-[#e5e3dc] bg-white p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold">
                  {selectedEquipment ? "Alterar equipamento" : "Novo equipamento"}
                </h2>
                <button
                  onClick={() => {
                    setEditorOpen(false)
                    setError("")
                    void loadEquipment()
                  }}
                  className="icon-button"
                  aria-label="Fechar formulário"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
              <Field
                label="Nome"
                value={name}
                onChange={setName}
                required
              />
              <label className="block">
                <span className="field-label">Descrição</span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  maxLength={2000}
                  className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold outline-none focus:border-[#34705d]"
                />
              </label>
              <label className="block">
                <span className="field-label">Observações</span>
                <textarea
                  value={observation}
                  onChange={(event) => setObservation(event.target.value)}
                  rows={3}
                  maxLength={2000}
                  className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold outline-none focus:border-[#34705d]"
                />
              </label>
              <label className="block">
                <span className="field-label">Fotos do equipamento</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={choosePhotos}
                  className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-semibold text-[#59645f] file:mr-3 file:rounded-lg file:border-0 file:bg-[#e7f0eb] file:px-3 file:py-2 file:text-xs file:font-bold file:text-[#234e45]"
                />
                <span className="mt-1 block text-[10px] font-semibold text-[#8a928f]">
                  Até 10 fotos por equipamento · JPEG, PNG ou WebP · 5 MB cada
                </span>
              </label>
              {photoFiles.length > 0 && (
                <p className="text-xs font-semibold text-[#59645f]">
                  {photoFiles.length} nova(s) foto(s) selecionada(s)
                </p>
              )}
              {selectedEquipment && selectedEquipment.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {selectedEquipment.photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative overflow-hidden rounded-xl"
                    >
                      <img
                        src={photo.url}
                        alt="Foto do equipamento"
                        className="h-24 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => void deletePhoto(photo)}
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white"
                        aria-label="Remover foto"
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <button
                onClick={() => void saveEquipment()}
                disabled={saving || name.trim().length < 2}
                className="primary-button disabled:opacity-60"
              >
                {saving ? "Salvando..." : "Salvar equipamento"}
                <Icon name="arrow" size={18} />
              </button>
            </section>
          ) : (
            <>
              <button onClick={startCreate} className="primary-button mb-5">
                <Icon name="plus" size={18} />
                Adicionar equipamento
              </button>
              {loading ? (
                <p className="text-center text-xs font-semibold text-[#89918d]">
                  Carregando equipamentos...
                </p>
              ) : equipment.length ? (
                <div className="space-y-3">
                  {equipment.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-[22px] border border-[#e5e3dc] bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="font-extrabold">{item.name}</h2>
                          {item.description && (
                            <p className="mt-1 text-xs text-[#66716d]">
                              {item.description}
                            </p>
                          )}
                          {item.observation && (
                            <p className="mt-1 text-[11px] text-[#89918d]">
                              {item.observation}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => startEdit(item)}
                            className="rounded-xl bg-[#e7f0eb] px-3 py-2 text-[10px] font-extrabold text-[#234e45]"
                          >
                            Alterar
                          </button>
                          <button
                            onClick={() => {
                              setError("")
                              setEquipmentToDelete(item)
                            }}
                            className="rounded-xl bg-[#fff1ec] px-3 py-2 text-[10px] font-extrabold text-[#a84734]"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                      {item.photos.length > 0 ? (
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          {item.photos.map((photo) => (
                            <img
                              key={photo.id}
                              src={photo.url}
                              alt={`Foto de ${item.name}`}
                              className="h-24 w-full rounded-xl object-cover"
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="mt-3 text-[10px] font-semibold text-[#89918d]">
                          Nenhuma foto cadastrada.
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl bg-white p-4 text-xs font-semibold text-[#89918d]">
                  Nenhum equipamento cadastrado neste imóvel.
                </p>
              )}
            </>
          )}
        </main>
      </div>
      {equipmentToDelete && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#172321]/55 p-5 backdrop-blur-sm"
          onClick={() => {
            if (!deletingEquipment) setEquipmentToDelete(null)
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-equipment-title"
            aria-describedby="delete-equipment-description"
            className="w-full max-w-[360px] rounded-[28px] border border-white/70 bg-[#fbfaf7] p-6 shadow-[0_24px_70px_rgba(15,35,30,.3)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff1ec] text-lg font-black text-[#a84734]">
              !
            </div>
            <h2
              id="delete-equipment-title"
              className="text-xl font-extrabold tracking-[-.03em] text-[#173e37]"
            >
              Excluir equipamento
            </h2>
            <p
              id="delete-equipment-description"
              className="mt-3 text-sm leading-relaxed text-[#59645f]"
            >
              Confirma a exclusão do equipamento "{equipmentToDelete.name}" e
              das suas fotos? Essa ação não poderá ser desfeita.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                autoFocus
                disabled={deletingEquipment}
                onClick={() => setEquipmentToDelete(null)}
                className="rounded-xl border border-[#dfe2db] bg-white px-4 py-3 text-xs font-extrabold text-[#59645f] disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingEquipment}
                onClick={() => void deleteEquipment(equipmentToDelete)}
                className="rounded-xl bg-[#a84734] px-4 py-3 text-xs font-extrabold text-white disabled:cursor-wait disabled:opacity-60"
              >
                {deletingEquipment ? "Excluindo..." : "Confirmar exclusão"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function AddSheet({
  context,
  people,
  initialProperty,
  initialPerson,
  onManageEquipment,
  onClose,
  onSave,
}: {
  context: Tab
  people: Person[]
  initialProperty?: Property
  initialPerson?: Person
  onManageEquipment: (property: Property) => void
  onClose: () => void
  onSave: (data: Record<string, unknown>, recordId?: string) => Promise<void>
}) {
  const title =
    context === "properties"
      ? initialProperty
        ? "Editar imóvel"
        : "Novo imóvel"
      : context === "operation"
        ? "Novo checklist"
        : initialPerson
          ? "Editar pessoa"
          : "Nova pessoa"
  const personRoles: Record<Person["kind"], string> = {
    administrator: "Admin",
    proxy: "Preposto",
    provider: "Prestador",
  }
  const [role, setRole] = useState(
    initialPerson ? personRoles[initialPerson.kind] : "Preposto",
  )
  const [values, setValues] = useState<Record<string, string>>(
    (): Record<string, string> =>
      initialProperty
        ? {
            name: initialProperty.name,
            address: initialProperty.address,
            postalCode: initialProperty.postalCode,
            city: initialProperty.city,
            state: initialProperty.state,
          }
        : initialPerson
          ? {
              fullName: initialPerson.name,
              email: initialPerson.email,
              phone: initialPerson.phone,
              address: initialPerson.address,
              city: initialPerson.city,
              state: initialPerson.state,
              cpfCnpj: initialPerson.cpfCnpj,
              pixCode: initialPerson.pixCode,
            }
        : {},
  )
  const [selectedOwnerIds, setSelectedOwnerIds] = useState<string[]>(
    () => initialProperty?.owners.map((owner) => owner.id) || [],
  )
  const [imageDataUrl, setImageDataUrl] = useState("")
  const [removeImage, setRemoveImage] = useState(false)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const imagePreview =
    imageDataUrl ||
    (removeImage ? "" : initialProperty?.imageUrl || "")

  function setValue(field: string, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    if (!file) return

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Selecione uma imagem JPEG, PNG ou WebP.")
      event.currentTarget.value = ""
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 5 MB.")
      event.currentTarget.value = ""
      return
    }

    setError("")
    void readImageDataUrl(file)
      .then((dataUrl) => {
        setImageDataUrl(dataUrl)
        setRemoveImage(false)
      })
      .catch((reason: unknown) => {
        setError(
          reason instanceof Error ? reason.message : "Não foi possível ler a imagem.",
        )
      })
  }

  async function submit() {
    setError("")
    setSaving(true)
    try {
      if (context === "properties") {
        await onSave(
          {
            name: values.name,
            address: values.address,
            postalCode: values.postalCode || "",
            city: values.city || "",
            state: values.state || "",
            ownerIds: selectedOwnerIds,
            imageDataUrl: imageDataUrl || undefined,
            removeImage,
          },
          initialProperty?.id,
        )
      } else if (context === "operation") {
        await onSave({
          title: values.title,
          items: values.items
            ? values.items
                .split("\n")
                .map((item) => item.trim())
                .filter(Boolean)
            : [],
        })
      } else {
        const kinds: Record<string, Person["kind"]> = {
          Admin: "administrator",
          Preposto: "proxy",
          Prestador: "provider",
        }
        await onSave({
          fullName: values.fullName,
          email: values.email || "",
          phone: values.phone || "",
          address: values.address || "",
          city: values.city || "",
          state: values.state || "",
          cpfCnpj: values.cpfCnpj || "",
          kind: kinds[role],
          pixCode: role === "Prestador" ? values.pixCode || "" : "",
        }, initialPerson?.id)
      }
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Não foi possível salvar.",
      )
    } finally {
      setSaving(false)
    }
  }

  const availableOwners = people.filter(
    (person) => {
      if (
        person.kind !== "administrator" ||
        !person.id.startsWith("proprietario_adm:")
      ) {
        return false
      }
      const ownerId = person.id.slice("proprietario_adm:".length)
      return !person.isArchived || selectedOwnerIds.includes(ownerId)
    },
  )

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="absolute bottom-0 left-1/2 max-h-[91dvh] w-full max-w-[460px] -translate-x-1/2 overflow-y-auto rounded-t-[32px] bg-[#f8f7f2] p-5 pb-9 animate-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-[#d3d3cd]" />
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#949b97]">
              Cadastro
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-[-.04em]">
              {title}
            </h2>
          </div>
          <button onClick={onClose} className="icon-button">
            <Icon name="close" size={18} />
          </button>
        </div>
        {context === "properties" ? (
          <div className="space-y-4">
            <Field
              label="Nome do imóvel"
              placeholder="Ex.: Casa Maré Alta"
              value={values.name || ""}
              onChange={(value) => setValue("name", value)}
              required
            />
            <Field
              label="Endereço"
              placeholder="Rua, número e cidade"
              value={values.address || ""}
              onChange={(value) => setValue("address", value)}
              required
            />
            <Field
              label="CEP"
              placeholder="00000-000"
              value={values.postalCode || ""}
              onChange={(value) => setValue("postalCode", value)}
            />
            <Field
              label="Cidade"
              value={values.city || ""}
              onChange={(value) => setValue("city", value)}
            />
            <Field
              label="Estado"
              placeholder="UF"
              value={values.state || ""}
              onChange={(value) => setValue("state", value)}
            />
            <label className="block">
              <span className="field-label">Imagem de capa</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={chooseImage}
                className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3 text-xs font-semibold text-[#59645f] file:mr-3 file:rounded-lg file:border-0 file:bg-[#e7f0eb] file:px-3 file:py-2 file:text-xs file:font-bold file:text-[#234e45]"
              />
              <span className="mt-1 block text-[10px] font-semibold text-[#8a928f]">
                JPEG, PNG ou WebP · máximo 5 MB
              </span>
            </label>
            {imagePreview && (
              <div className="overflow-hidden rounded-2xl border border-[#dfded7] bg-white">
                <img
                  src={imagePreview}
                  alt="Pré-visualização da capa do imóvel"
                  className="h-40 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageDataUrl("")
                    setRemoveImage(Boolean(initialProperty?.imageUrl))
                  }}
                  className="w-full px-4 py-2 text-left text-xs font-bold text-[#a84734]"
                >
                  Remover imagem de capa
                </button>
              </div>
            )}
            <div>
              <span className="field-label">Administradores</span>
              <div className="space-y-2 rounded-2xl border border-[#dfded7] bg-white p-3">
                {availableOwners.map((person) => {
                  const ownerId = person.id.slice("proprietario_adm:".length)
                  return (
                    <label
                      key={person.id}
                      className="flex items-center gap-2 text-xs font-semibold"
                    >
                      <input
                        type="checkbox"
                        checked={selectedOwnerIds.includes(ownerId)}
                        onChange={() =>
                          setSelectedOwnerIds((current) =>
                            current.includes(ownerId)
                              ? current.filter((id) => id !== ownerId)
                              : [...current, ownerId],
                          )
                        }
                      />
                      {person.name}
                    </label>
                  )
                })}
                {!availableOwners.length && (
                  <p className="text-xs text-[#8a928f]">
                    Cadastre primeiro um administrador.
                  </p>
                )}
              </div>
              {availableOwners.length > 0 && selectedOwnerIds.length === 0 && (
                <p className="mt-2 text-[10px] font-semibold text-[#a84734]">
                  Selecione ao menos um administrador.
                </p>
              )}
            </div>
            {initialProperty && (
              <button
                type="button"
                onClick={() => onManageEquipment(initialProperty)}
                className="flex w-full items-center justify-between rounded-2xl border border-[#dce4df] bg-white px-4 py-3.5 text-left text-sm font-extrabold text-[#234e45]"
              >
                Gerenciar equipamentos
                <Icon name="chevron" size={17} />
              </button>
            )}
          </div>
        ) : context === "operation" ? (
          <div className="space-y-4">
            <Field
              label="Nome do checklist"
              placeholder="Ex.: Checklist de check-in"
              value={values.title || ""}
              onChange={(value) => setValue("title", value)}
              required
            />
            <label className="block">
              <span className="field-label">
                Itens do checklist (um por linha)
              </span>
              <textarea
                value={values.items || ""}
                onChange={(event) => setValue("items", event.target.value)}
                rows={4}
                className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold outline-none focus:border-[#34705d]"
                placeholder={"Conferir chaves\nVerificar limpeza"}
              />
            </label>
          </div>
        ) : (
          <div className="space-y-4">
            <Field
              label="Nome completo ou razão social"
              placeholder="Digite o nome"
              value={values.fullName || ""}
              onChange={(value) => setValue("fullName", value)}
              required
            />
            <Field
              label="E-mail"
              type="email"
              placeholder="pessoa@email.com"
              value={values.email || ""}
              onChange={(value) => setValue("email", value)}
            />
            <Field
              label="Telefone"
              type="tel"
              placeholder="(00) 00000-0000"
              value={values.phone || ""}
              onChange={(value) => setValue("phone", value)}
            />
            <Field
              label="Endereço"
              placeholder="Rua, número, complemento e bairro"
              value={values.address || ""}
              onChange={(value) => setValue("address", value)}
              maxLength={500}
            />
            <Field
              label="Cidade"
              placeholder="Digite a cidade"
              value={values.city || ""}
              onChange={(value) => setValue("city", value)}
              maxLength={120}
            />
            <Field
              label="Estado (UF)"
              placeholder="Ex.: RJ"
              value={values.state || ""}
              onChange={(value) => setValue("state", value.toUpperCase())}
              maxLength={2}
            />
            <Field
              label="CPF/CNPJ"
              value={values.cpfCnpj || ""}
              onChange={(value) => setValue("cpfCnpj", value)}
            />
            {role === "Prestador" && (
              <Field
                label="Código PIX"
                placeholder="Informe a chave ou código PIX"
                value={values.pixCode || ""}
                onChange={(value) => setValue("pixCode", value)}
                maxLength={200}
              />
            )}
            {initialPerson ? (
              <p className="rounded-2xl bg-[#e7f0eb] p-3 text-xs font-bold text-[#48645d]">
                Papel no negócio: {initialPerson.role}
              </p>
            ) : (
              <div>
                <label className="field-label">Papel no negócio</label>
                <div className="grid grid-cols-3 gap-2">
                  {["Admin", "Preposto", "Prestador"].map((item) => (
                    <button
                      key={item}
                      onClick={() => setRole(item)}
                      className={`rounded-xl border px-2 py-3 text-[10px] font-extrabold ${
                        role === item
                          ? "border-[#173e37] bg-[#173e37] text-white"
                          : "border-[#deded7] bg-white text-[#6f7975]"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-2xl bg-[#fff1ec] p-3 text-xs font-bold text-[#a84734]"
          >
            {error}
          </p>
        )}
        <button
          onClick={() => void submit()}
          disabled={
            saving ||
            (context === "properties" && selectedOwnerIds.length === 0)
          }
          className="primary-button mt-7 disabled:opacity-60"
        >
          {saving
            ? "Salvando..."
            : initialPerson
              ? "Salvar alterações"
              : "Salvar cadastro"}
          <Icon name="arrow" size={18} />
        </button>
      </div>
    </div>
  )
}

function Field({
  label,
  placeholder = "",
  type = "text",
  value,
  onChange,
  required = false,
  maxLength,
}: {
  label: string
  placeholder?: string
  type?: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  maxLength?: number
}) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <input
        type={type}
        required={required}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-2xl border border-[#dfded7] bg-white px-4 py-3.5 text-sm font-semibold outline-none transition placeholder:text-[#a8adaa] focus:border-[#34705d] focus:ring-2 focus:ring-[#34705d]/10"
        placeholder={placeholder}
      />
    </label>
  )
}
