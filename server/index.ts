import "dotenv/config"

import cookieParser from "cookie-parser"

import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express"

import rateLimit from "express-rate-limit"

import bcrypt from "bcryptjs"

import jwt, { type JwtPayload } from "jsonwebtoken"

import { Pool, type PoolClient } from "pg"

import { z } from "zod"
import { randomBytes } from "node:crypto"

import { isStrongPassword, passwordPolicyMessage } from "./passwordPolicy.js"

const port = Number(process.env.API_PORT || 3001)

function generateTemporaryPassword(): string {
  const sets = [
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "abcdefghijkmnopqrstuvwxyz",
    "23456789",
    "!@#$%&*?-_",
  ]
  const characters = sets.flatMap((set) => [set[randomBytes(1)[0] % set.length]])
  const allCharacters = sets.join("")

  for (let index = characters.length; index < 12; index += 1) {
    characters.push(allCharacters[randomBytes(1)[0] % allCharacters.length])
  }

  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = randomBytes(1)[0] % (index + 1)
    ;[characters[index], characters[swapIndex]] = [
      characters[swapIndex],
      characters[index],
    ]
  }

  return characters.join("")
}

const jwtSecret = process.env.JWT_SECRET

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL não foi configurada.")
}

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET precisa ter pelo menos 32 caracteres.")
}

if (process.env.NODE_ENV === "production" && !process.env.APP_ORIGIN) {
  throw new Error("APP_ORIGIN precisa ser configurada em produção.")
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  connectionTimeoutMillis: 5000,
})

async function getUserPersonId(userId: string, executor: Pool | PoolClient = pool) {
  const result = await executor.query(
    `SELECT pessoa_id::text AS id FROM usuarios
     WHERE id = $1 AND tipo_pessoa = 'proprietario_adm'`,
    [userId],
  )
  if (!result.rowCount) {
    throw new ApiError(403, "Usuário sem vínculo com administrador.")
  }
  return String(result.rows[0].id)
}

async function requirePropertyAccess(
  userId: string,
  propertyId: string,
  executor: Pool | PoolClient = pool,
) {
  const result = await executor.query(
    `SELECT 1
     FROM proprietarios_adm_imoveis pai
     JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
     JOIN imoveis im ON im.id = pai.imoveis_id AND im.archived_at IS NULL
     WHERE u.id = $1 AND u.tipo_pessoa = 'proprietario_adm'
       AND pai.imoveis_id = $2`,
    [userId, propertyId],
  )
  if (!result.rowCount) throw new ApiError(404, "Imóvel não encontrado.")
}

const equipmentSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  observation: z.string().trim().max(2000).optional(),
})

const equipmentPhotoSchema = z.object({
  imageDataUrl: z.string().max(7_000_000),
})

const taskImageSchema = equipmentPhotoSchema

const app = express()

const cookieName = "geslocplus_session"

const sessionDurationMs = 12 * 60 * 60 * 1000
const trialDurationMs = 10 * 24 * 60 * 60 * 1000
const professionalPropertyLimit = 3
const executivePropertyLimit = 6
const professionalMonthlyPrice = 22
const executiveMonthlyPrice = 32
const primeBaseMonthlyPrice = 32
const primeAdditionalPropertyMonthlyPrice = 4
const billingCycleMonths = {
  mensal: 1,
  semestral: 6,
  anual: 12,
} as const

const getTrialEndsAt = (createdAt: Date | string | null | undefined) => {
  if (!createdAt) return null
  const timestamp =
    createdAt instanceof Date ? createdAt.getTime() : Date.parse(createdAt)
  return Number.isFinite(timestamp)
    ? new Date(timestamp + trialDurationMs).toISOString()
    : null
}

type AuthClaims = {
  userId: string

  fullName: string

  personType: string

  mustChangePassword: boolean
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthClaims
    }
  }
}

class ApiError extends Error {
  constructor(
    public status: number,

    message: string,
  ) {
    super(message)
  }
}

const asyncRoute =
  (handler: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res).catch(next)
  }

type ContractSelection = z.infer<typeof contractSelectionSchema>

const roundCurrency = (amount: number) =>
  Math.round((amount + Number.EPSILON) * 100) / 100

async function getActiveContract(
  userId: string,
  executor: Pool | PoolClient = pool,
) {
  const result = await executor.query(
    `SELECT id::text AS id, tipo_plano AS "planType", ciclo AS cycle,
            limite_imoveis AS "propertyLimit",
            duracao_meses AS "durationMonths",
            valor_total::float8 AS "totalAmount",
            valor_bruto::float8 AS "grossAmount",
            valor_credito::float8 AS "creditAmount",
            valor_pago::float8 AS "amountPaid",
            status_pagamento AS "paymentStatus",
            contrato_legado AS "isLegacy",
            criado_em AS "createdAt", pago_em AS "paidAt",
            inicio_em AS "startsAt", vence_em AS "expiresAt",
            cancelado_em AS "cancelledAt", encerrado_em AS "endedAt"
     FROM contratos_administrador
     WHERE usuario_id = $1 AND status_pagamento = 'pago'
       AND inicio_em <= now() AND vence_em > now() AND encerrado_em IS NULL
     ORDER BY inicio_em DESC, id DESC
     LIMIT 1`,
    [userId],
  )
  return result.rows[0] ?? null
}

async function getPendingContract(
  userId: string,
  executor: Pool | PoolClient = pool,
) {
  const result = await executor.query(
    `SELECT id::text AS id, tipo_plano AS "planType", ciclo AS cycle,
            limite_imoveis AS "propertyLimit",
            duracao_meses AS "durationMonths",
            valor_total::float8 AS "totalAmount",
            valor_bruto::float8 AS "grossAmount",
            valor_credito::float8 AS "creditAmount",
            status_pagamento AS "paymentStatus", criado_em AS "createdAt"
     FROM contratos_administrador
     WHERE usuario_id = $1 AND status_pagamento = 'nao_pago'
       AND cancelado_em IS NULL
     ORDER BY criado_em DESC, id DESC
     LIMIT 1`,
    [userId],
  )
  return result.rows[0] ?? null
}

async function getActivePropertyCount(
  userId: string,
  executor: Pool | PoolClient = pool,
) {
  const result = await executor.query(
    `SELECT count(DISTINCT pai.imoveis_id)::int AS total
     FROM usuarios u
     JOIN proprietarios_adm_imoveis pai ON pai.proprietarios_adm_id = u.pessoa_id
     JOIN imoveis im ON im.id = pai.imoveis_id AND im.archived_at IS NULL
     WHERE u.id = $1 AND u.tipo_pessoa = 'proprietario_adm'`,
    [userId],
  )
  return Number(result.rows[0].total)
}

async function getAccountPropertyLimit(
  userId: string,
  executor: Pool | PoolClient = pool,
) {
  const contract = await getActiveContract(userId, executor)
  return contract
    ? Number(contract.propertyLimit)
    : professionalPropertyLimit
}

async function getAdministratorTrialEnd(
  userId: string,
  executor: Pool | PoolClient = pool,
) {
  const result = await executor.query(
    `SELECT dt_criacao FROM usuarios
     WHERE id = $1 AND tipo_pessoa = 'proprietario_adm'`,
    [userId],
  )
  return getTrialEndsAt(result.rows[0]?.dt_criacao)
}

async function calculateContractQuote(
  userId: string,
  selection: ContractSelection,
  executor: Pool | PoolClient = pool,
) {
  const propertyCount = await getActivePropertyCount(userId, executor)
  const durationMonths = 1

  if (selection.planType === "profissional") {
    if (
      selection.propertyLimit !== professionalPropertyLimit ||
      propertyCount > professionalPropertyLimit
    ) {
      throw new ApiError(
        400,
        "O Plano Profissional permite até 3 imóveis. Escolha outro plano para gerenciar mais imóveis.",
      )
    }
  } else if (selection.planType === "executivo") {
    if (
      selection.propertyLimit !== executivePropertyLimit ||
      propertyCount > executivePropertyLimit
    ) {
      throw new ApiError(
        400,
        "O Plano Executivo permite até 6 imóveis. Escolha o Plano Prime para gerenciar mais imóveis.",
      )
    }
  } else if (
    selection.propertyLimit < executivePropertyLimit + 1 ||
    selection.propertyLimit < propertyCount
  ) {
    throw new ApiError(
      400,
      `Informe uma quantidade de imóveis igual ou maior que ${Math.max(executivePropertyLimit + 1, propertyCount)}.`,
    )
  }

  const grossAmount =
    selection.planType === "profissional"
      ? professionalMonthlyPrice
      : selection.planType === "executivo"
        ? executiveMonthlyPrice
        : primeBaseMonthlyPrice +
          (selection.propertyLimit - executivePropertyLimit) *
            primeAdditionalPropertyMonthlyPrice

  let creditAmount = 0
  if (selection.planType !== "profissional") {
    const activeContract = await getActiveContract(userId, executor)
    if (
      activeContract?.planType === "profissional" &&
      Number(activeContract.propertyLimit) === professionalPropertyLimit &&
      activeContract.amountPaid !== null &&
      activeContract.startsAt &&
      activeContract.expiresAt
    ) {
      const start = new Date(activeContract.startsAt).getTime()
      const end = new Date(activeContract.expiresAt).getTime()
      const remaining = Math.max(0, end - Date.now())
      const term = end - start
      if (term > 0 && remaining > 0) {
        const remainingMonths =
          (remaining / term) * Number(activeContract.durationMonths)
        creditAmount = roundCurrency(
          (Number(activeContract.amountPaid) /
            Number(activeContract.durationMonths)) *
            remainingMonths,
        )
      }
    }
  }

  creditAmount = Math.min(roundCurrency(creditAmount), grossAmount)
  return {
    planType: selection.planType,
    cycle: selection.cycle,
    propertyLimit: selection.propertyLimit,
    durationMonths,
    grossAmount: roundCurrency(grossAmount),
    creditAmount,
    amountDue: roundCurrency(Math.max(0, grossAmount - creditAmount)),
  }
}

const readClaims = (token: string): AuthClaims => {
  const payload = jwt.verify(token, jwtSecret!) as JwtPayload & AuthClaims

  if (!payload.userId || !payload.fullName || !payload.personType) {
    throw new Error("Token de sessão inválido.")
  }

  return {
    userId: payload.userId,
    fullName: payload.fullName,
    personType: payload.personType,
    mustChangePassword: payload.mustChangePassword === true,
  }
}

const clearSessionCookie = (res: Response) => {
  res.clearCookie(cookieName, {
    httpOnly: true,

    secure: process.env.NODE_ENV === "production",

    sameSite: "lax",

    path: "/",
  })
}

const authRequired = (req: Request, _res: Response, next: NextFunction) => {
  const token = req.cookies?.[cookieName]

  if (!token) return next(new ApiError(401, "Faça login para continuar."))

  try {
    req.user = readClaims(token)

    next()
  } catch {
    next(new ApiError(401, "Sua sessão expirou. Entre novamente."))
  }
}

const authOptional = (req: Request, res: Response, next: NextFunction) => {
  const token = req.cookies?.[cookieName]

  if (!token) return next()

  try {
    req.user = readClaims(token)

    next()
  } catch {
    clearSessionCookie(res)

    next()
  }
}

const proprietarioAdminRequired = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (req.user?.mustChangePassword) {
    return next(
      new ApiError(403, "Altere sua senha para continuar usando a plataforma."),
    )
  }
  if (req.user?.personType !== "proprietario_adm") {
    return next(
      new ApiError(
        403,
        "Acesso restrito a usuários administradores.",
      ),
    )
  }
  next()
}

const platformAdminRequired = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (req.user?.mustChangePassword) {
    return next(
      new ApiError(403, "Altere sua senha para continuar usando a plataforma."),
    )
  }
  if (req.user?.personType !== "admin_plataforma") {
    return next(
      new ApiError(403, "Acesso restrito ao administrador da plataforma."),
    )
  }
  next()
}

const providerRequired = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (req.user?.mustChangePassword) {
    return next(
      new ApiError(403, "Altere sua senha para continuar usando a plataforma."),
    )
  }
  if (req.user?.personType !== "prestador_servico") {
    return next(new ApiError(403, "Acesso restrito a prestadores de serviços."))
  }
  next()
}

const positiveId = z.string().regex(/^[1-9]\d*$/, "Identificador inválido.")
const maxImageBytes = 5 * 1024 * 1024
const maxEquipmentPhotos = 10
const maxTaskImages = 10

const emailSchema = z.string().trim().email().max(254)

const loginSchema = z.object({
  email: emailSchema,

  password: z.string().min(1).max(128),
})

const signupSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: z.string().min(12).max(128).refine(isStrongPassword, passwordPolicyMessage),
  plan: z.enum(["profissional", "executivo", "prime"]).default("profissional"),
})

const billingCycleSchema = z.enum(["mensal", "semestral", "anual"])

const contractSelectionSchema = z.object({
  planType: z.enum(["profissional", "executivo", "prime"]),
  cycle: z.literal("mensal"),
  propertyLimit: z.number().int().min(3).max(2_147_483_647),
})

const legacyContractSchema = z
  .object({
    cycle: billingCycleSchema,
    amountPaid: z.number().finite().positive().max(999_999_999),
    startsAt: z.coerce.date(),
    expiresAt: z.coerce.date(),
  })
  .refine((value) => value.expiresAt > value.startsAt, {
    message: "O vencimento deve ser posterior ao início do contrato.",
  })

const changePasswordSchema = z.object({
  newPassword: z.string().min(12).max(128).refine(isStrongPassword, passwordPolicyMessage),
})

const platformAdministratorSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: emailSchema.or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
  cpfCnpj: z.string().trim().max(30).optional(),
})

const propertySchema = z.object({
  name: z.string().trim().min(2).max(160),

  address: z.string().trim().min(2).max(250),

  city: z.string().trim().max(120).optional(),

  state: z.string().trim().length(2).optional(),

  postalCode: z.string().trim().max(20).optional(),

  ownerIds: z
    .array(positiveId)
    .min(1, "Selecione ao menos um administrador.")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Não repita administradores.",
    }),

  imageDataUrl: z.string().max(7_000_000).optional(),

  removeImage: z.boolean().default(false),
})

function parseImageDataUrl(value: string | undefined) {
  if (!value) return null

  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    value,
  )
  if (!match) {
    throw new ApiError(400, "Use uma imagem JPEG, PNG ou WebP válida.")
  }

  const mimeType = match[1]
  const data = Buffer.from(match[2], "base64")
  const validSignature =
    (mimeType === "image/jpeg" &&
      data.length >= 3 &&
      data[0] === 0xff &&
      data[1] === 0xd8 &&
      data[2] === 0xff) ||
    (mimeType === "image/png" &&
      data.length >= 8 &&
      data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
    (mimeType === "image/webp" &&
      data.length >= 12 &&
      data.toString("ascii", 0, 4) === "RIFF" &&
      data.toString("ascii", 8, 12) === "WEBP")

  if (
    !data.length ||
    data.length > maxImageBytes ||
    data.toString("base64") !== match[2] ||
    !validSignature
  ) {
    throw new ApiError(
      400,
      "A imagem deve ser JPEG, PNG ou WebP e ter no máximo 5 MB.",
    )
  }

  return { data, mimeType }
}

const personSchema = z.object({
  fullName: z.string().trim().min(2).max(160),

  kind: z.enum(["administrator", "proxy", "provider"]),

  email: emailSchema.optional().or(z.literal("")),

  phone: z.string().trim().max(40).optional(),

  address: z.string().trim().max(500).optional(),

  city: z.string().trim().max(120).optional(),

  state: z.string().trim().max(2).optional(),

  cpfCnpj: z.string().trim().max(30).optional(),

  pixCode: z.string().trim().max(200).optional(),
})

const personUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: emailSchema.optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(120).optional(),
  state: z.string().trim().max(2).optional(),
  cpfCnpj: z.string().trim().max(30).optional(),
  pixCode: z.string().trim().max(200).optional(),
})

const operationTaskSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    observation: z.string().trim().max(2000).default(""),
    propertyId: positiveId,
    startAt: z.string().datetime().nullable().optional(),
    endAt: z.string().datetime().nullable().optional(),
    executorType: z.enum(["administrator", "provider"]),
    executorId: positiveId,
    checklistIds: z
      .array(positiveId)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Não repita checklists.",
      })
      .default([]),
  })
  .superRefine((task, context) => {
    if (
      task.startAt &&
      task.endAt &&
      new Date(task.startAt).getTime() > new Date(task.endAt).getTime()
    ) {
      context.addIssue({
        code: "custom",
        message: "A data de início deve ser anterior à data de fim.",
        path: ["endAt"],
      })
    }
  })

const operationTaskStatusSchema = z.object({
  status: z.enum([
    "iniciar",
    "em_andamento",
    "final_ok",
    "final_prb",
    "cancelada",
  ]),
})

const providerObservationSchema = z.object({
  observation: z.string().trim().max(5000),
})

const taskMessageSchema = z.object({
  message: z.string().trim().min(1).max(5000),
})

async function requireTaskExecutor(
  userId: string,
  executorType: "administrator" | "provider",
  executorId: string,
  client: PoolClient,
  allowArchived = false,
) {
  const result =
    executorType === "administrator"
      ? await client.query(
          `SELECT id FROM proprietarios_adm
           WHERE id = $1 AND created_by_user_id = $2
             AND ($3::boolean OR archived_at IS NULL)`,
          [executorId, userId, allowArchived],
        )
      : await client.query(
          `SELECT id FROM prestadores_servico
           WHERE id = $1 AND created_by_user_id = $2
             AND ($3::boolean OR archived_at IS NULL)`,
          [executorId, userId, allowArchived],
        )

  if (!result.rowCount) {
    throw new ApiError(400, "O executor selecionado não foi encontrado.")
  }
}

async function requireTaskChecklists(
  userId: string,
  checklistIds: string[],
  client: PoolClient,
) {
  if (!checklistIds.length) return

  const result = await client.query(
    `SELECT id FROM checklists
     WHERE id = ANY($1::bigint[])
       AND (tipo = 'padrao'
         OR (tipo = 'personalizado' AND created_by_user_id = $2))
     FOR SHARE`,
    [checklistIds, userId],
  )

  if (result.rowCount !== checklistIds.length) {
    throw new ApiError(
      400,
      "Um ou mais checklists selecionados não estão disponíveis.",
    )
  }
}

async function syncTaskChecklists(
  taskId: string,
  userId: string,
  checklistIds: string[],
  client: PoolClient,
) {
  const existing = await client.query(
    `SELECT checklist_origem_id::text AS source_id
     FROM tarefas_operacao_checklists
     WHERE tarefa_id = $1`,
    [taskId],
  )
  const existingIds = new Set(
    existing.rows.map((row: { source_id: string }) => row.source_id),
  )
  const newIds = checklistIds.filter((id) => !existingIds.has(id))
  await requireTaskChecklists(userId, newIds, client)

  if (checklistIds.length) {
    await client.query(
      `DELETE FROM tarefas_operacao_checklists
       WHERE tarefa_id = $1
         AND checklist_origem_id <> ALL($2::bigint[])`,
      [taskId, checklistIds],
    )
  } else {
    await client.query(
      "DELETE FROM tarefas_operacao_checklists WHERE tarefa_id = $1",
      [taskId],
    )
  }

  for (const [position, sourceId] of checklistIds.entries()) {
    if (existingIds.has(sourceId)) {
      await client.query(
        `UPDATE tarefas_operacao_checklists
         SET posicao = $3
         WHERE tarefa_id = $1 AND checklist_origem_id = $2`,
        [taskId, sourceId, position],
      )
      continue
    }

    const copy = await client.query(
      `INSERT INTO tarefas_operacao_checklists
         (tarefa_id, checklist_origem_id, titulo, posicao)
       SELECT $1, c.id, c.titulo, $3
       FROM checklists c
       WHERE c.id = $2
       RETURNING id`,
      [taskId, sourceId, position],
    )
    if (!copy.rowCount) {
      throw new ApiError(400, "Um checklist selecionado não foi encontrado.")
    }

    await client.query(
      `INSERT INTO tarefas_operacao_checklist_items
         (tarefa_checklist_id, titulo, descricao, regra, posicao)
       SELECT $1, titulo, descricao, regra, posicao
       FROM checklist_items
       WHERE checklist_id = $2
       ORDER BY posicao, id`,
      [copy.rows[0].id, sourceId],
    )
  }
}

async function createProviderTaskNotifications(
  taskId: string,
  providerId: string,
  client: PoolClient,
) {
  const result = await client.query(
    `SELECT r.id::text AS rule_id, t.nome AS title,
            r.notification_text, u.id::text AS recipient_user_id,
            coalesce(im.nome, 'Imóvel') AS property_name,
            to_char(
              CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo',
              'DD/MM/YYYY'
            ) AS created_at
     FROM platform_notification_rules r
     JOIN tarefas_operacao t
       ON t.id = $1 AND t.executor_tipo = 'provider'
         AND t.executor_prestador_id = $2
     JOIN imoveis im ON im.id = t.imovel_id
     JOIN usuarios u
       ON u.tipo_pessoa = 'prestador_servico'
         AND u.pessoa_id = t.executor_prestador_id
     WHERE r.status = 'active'
       AND r.event = 'task_created'
       AND r.recipient = 'task_executor'
       AND 'system' = ANY(r.channels)`,
    [taskId, providerId],
  )

  for (const notification of result.rows) {
    const message = notification.notification_text
      .replaceAll("{{property}}", notification.property_name)
      .replaceAll("{{task}}", notification.title)
      .replaceAll("{{createdAt}}", notification.created_at)

    await client.query(
      `INSERT INTO platform_user_notifications (
         rule_id, recipient_user_id, task_id, title, message
       )
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (rule_id, recipient_user_id, task_id) DO NOTHING`,
      [
        notification.rule_id,
        notification.recipient_user_id,
        taskId,
        notification.title,
        message,
      ],
    )
  }
}

const checklistSchema = z.object({
  title: z.string().trim().min(2).max(160),

  items: z.array(z.string().trim().min(1).max(160)).max(50).default([]),
})

const platformChecklistSchema = z.object({
  title: z.string().trim().min(2).max(160),
  items: z.array(z.string().trim().min(1).max(160)).min(1).max(50),
})

const platformNotificationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  sender: z.enum(["administrator", "system"]),
  recipient: z.enum(["task_executor", "property_administrator"]),
  channels: z
    .array(z.enum(["email", "whatsapp", "sms", "system"]))
    .min(1)
    .max(4),
  text: z.string().trim().min(1).max(2000),
  event: z.enum(["task_created"]),
  status: z.enum(["active", "inactive", "blocked"]),
})

app.use(express.json({ limit: "7mb" }))

app.use(cookieParser())

app.use((req, _res, next) => {
  const origin = req.headers.origin

  const allowedOrigin = process.env.APP_ORIGIN

  if (origin && allowedOrigin && origin !== allowedOrigin) {
    return next(new ApiError(403, "Origem não autorizada."))
  }

  next()
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 10,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  message: {
    error: "Muitas tentativas de login. Tente novamente em 15 minutos.",
  },
})

app.get(
  "/api/health",

  asyncRoute(async (_req, res) => {
    await pool.query("SELECT 1")

    res.json({ status: "ok", database: "connected" })
  }),
)

app.post(
  "/api/auth/login",

  loginLimiter,

  asyncRoute(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body)

    if (!parsed.success) {
      throw new ApiError(400, "Informe e-mail e senha válidos.")
    }

    const result = await pool.query(
      `SELECT u.id, u.nome, u.email, u.password_hash, u.tipo_pessoa,
              u.must_change_password, u.dt_criacao,
              CASE WHEN u.tipo_pessoa = 'prestador_servico'
                   THEN coalesce(ps.archived_at IS NOT NULL, true)
                   ELSE false END AS provider_unavailable
       FROM usuarios u
       LEFT JOIN prestadores_servico ps
         ON u.tipo_pessoa = 'prestador_servico' AND ps.id = u.pessoa_id
       WHERE lower(u.email) = lower($1) LIMIT 1`,

      [parsed.data.email],
    )

    const user = result.rows[0]

    if (
      !user ||
      !(await bcrypt.compare(parsed.data.password, user.password_hash))
    ) {
      throw new ApiError(401, "E-mail ou senha incorretos.")
    }

    if (
      user.tipo_pessoa === "prestador_servico" &&
      user.provider_unavailable
    ) {
      throw new ApiError(403, "O cadastro deste prestador está arquivado.")
    }

    if (
      user.tipo_pessoa !== "proprietario_adm" &&
      user.tipo_pessoa !== "admin_plataforma" &&
      user.tipo_pessoa !== "prestador_servico"
    ) {
      throw new ApiError(
        403,
        "O acesso ao sistema é restrito a administradores.",
      )
    }

    const token = jwt.sign(
      {
        userId: String(user.id),
        fullName: user.nome,
        personType: user.tipo_pessoa,
        mustChangePassword: user.must_change_password,
      },

      jwtSecret!,

      { expiresIn: "12h" },
    )

    res.cookie(cookieName, token, {
      httpOnly: true,

      secure: process.env.NODE_ENV === "production",

      sameSite: "lax",

      path: "/",

      maxAge: sessionDurationMs,
    })

    res.json({
      user: {
        id: String(user.id),
        fullName: user.nome,
        email: user.email,
        role:
          user.tipo_pessoa === "admin_plataforma"
            ? "platform_admin"
            : user.tipo_pessoa === "prestador_servico"
              ? "provider"
              : "administrator",
        mustChangePassword: user.must_change_password,
        trialEndsAt:
          user.tipo_pessoa === "proprietario_adm"
            ? getTrialEndsAt(user.dt_criacao)
            : null,
      },
    })
  }),
)

app.post(
  "/api/auth/signup",
  loginLimiter,
  asyncRoute(async (req, res) => {
    const parsed = signupSchema.safeParse(req.body)

    if (!parsed.success) {
      throw new ApiError(400, "Informe um nome, e-mail e senha válidos.")
    }

    const { fullName, email, password, plan } = parsed.data

    const existingUser = await pool.query(
      `SELECT 1 FROM usuarios WHERE lower(email) = lower($1) LIMIT 1`,
      [email],
    )

    if (existingUser.rowCount) {
      throw new ApiError(409, "Já existe uma conta com este e-mail.")
    }

    const client = await pool.connect()

    try {
      await client.query("BEGIN")

      const personResult = await client.query(
        `INSERT INTO proprietarios_adm (nome, email, telefone)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [fullName, email, null],
      )

      const passwordHash = await bcrypt.hash(password, 12)

      const userResult = await client.query(
        `INSERT INTO usuarios (nome, email, password_hash, pessoa_id, tipo_pessoa)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, nome, email, dt_criacao`,
        [fullName, email, passwordHash, personResult.rows[0].id, "proprietario_adm"],
      )

      const user = userResult.rows[0]
      await client.query(
        `UPDATE proprietarios_adm
         SET created_by_user_id = $1
         WHERE id = $2`,
        [user.id, personResult.rows[0].id],
      )

      const token = jwt.sign(
        {
          userId: String(user.id),
          fullName: user.nome,
          personType: "proprietario_adm",
        },
        jwtSecret!,
        { expiresIn: "12h" },
      )

      res.cookie(cookieName, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: sessionDurationMs,
      })

      await client.query("COMMIT")

      res.status(201).json({
        user: {
          id: String(user.id),
          fullName: user.nome,
          email: user.email,
          role: "administrator",
          mustChangePassword: false,
          trialEndsAt: getTrialEndsAt(user.dt_criacao),
        },
        plan,
      })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.post("/api/auth/logout", (_req, res) => {
  clearSessionCookie(res)

  res.status(204).end()
})

app.post(
  "/api/auth/change-password",
  authRequired,
  asyncRoute(async (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new ApiError(400, passwordPolicyMessage)
    }

    const current = await pool.query(
      "SELECT password_hash FROM usuarios WHERE id = $1",
      [req.user!.userId],
    )
    if (!current.rowCount) throw new ApiError(401, "Usuário não encontrado.")
    if (await bcrypt.compare(parsed.data.newPassword, current.rows[0].password_hash)) {
      throw new ApiError(400, "Escolha uma senha diferente da senha atual.")
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12)
    const updated = await pool.query(
      `UPDATE usuarios
       SET password_hash = $2, must_change_password = false, dt_alteracao = now()
       WHERE id = $1
       RETURNING id, nome, email, tipo_pessoa, must_change_password, dt_criacao`,
      [req.user!.userId, passwordHash],
    )
    const user = updated.rows[0]
    const token = jwt.sign(
      {
        userId: String(user.id),
        fullName: user.nome,
        personType: user.tipo_pessoa,
        mustChangePassword: false,
      },
      jwtSecret!,
      { expiresIn: "12h" },
    )
    res.cookie(cookieName, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: sessionDurationMs,
    })
    res.json({
      user: {
        id: String(user.id),
        fullName: user.nome,
        email: user.email,
        role:
          user.tipo_pessoa === "admin_plataforma"
            ? "platform_admin"
            : user.tipo_pessoa === "prestador_servico"
              ? "provider"
              : "administrator",
        mustChangePassword: user.must_change_password,
        trialEndsAt:
          user.tipo_pessoa === "proprietario_adm"
            ? getTrialEndsAt(user.dt_criacao)
            : null,
      },
    })
  }),
)

app.get(
  "/api/auth/me",

  authOptional,

  asyncRoute(async (req, res) => {
    if (!req.user) {
      res.json({ user: null })

      return
    }

    const result = await pool.query(
      `SELECT u.id, u.nome, u.email, u.tipo_pessoa, u.must_change_password,
              u.dt_criacao,
              CASE WHEN u.tipo_pessoa = 'prestador_servico'
                   THEN coalesce(ps.archived_at IS NOT NULL, true)
                   ELSE false END AS provider_unavailable
       FROM usuarios u
       LEFT JOIN prestadores_servico ps
         ON u.tipo_pessoa = 'prestador_servico' AND ps.id = u.pessoa_id
       WHERE u.id = $1`,

      [req.user.userId],
    )

    if (!result.rowCount) {
      clearSessionCookie(res)

      res.json({ user: null })

      return
    }

    if (result.rows[0].provider_unavailable) {
      clearSessionCookie(res)
      res.json({ user: null })
      return
    }

    res.json({
      user: {
        id: String(result.rows[0].id),

        fullName: result.rows[0].nome,

        email: result.rows[0].email,

        role:
          result.rows[0].tipo_pessoa === "admin_plataforma"
            ? "platform_admin"
            : result.rows[0].tipo_pessoa === "prestador_servico"
              ? "provider"
              : "administrator",
        mustChangePassword: result.rows[0].must_change_password,
        trialEndsAt:
          result.rows[0].tipo_pessoa === "proprietario_adm"
            ? getTrialEndsAt(result.rows[0].dt_criacao)
            : null,
      },
    })
  }),
)

app.get(
  "/api/platform/administrators",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT pa.id::text AS id, pa.nome AS full_name,
              coalesce(account.email, pa.email) AS email,
              pa.telefone AS phone, pa.cpf_cnpj AS cpf_cnpj,
              (account.id IS NOT NULL) AS has_account
       FROM proprietarios_adm pa
       LEFT JOIN LATERAL (
         SELECT u.id, u.email
         FROM usuarios u
         WHERE u.pessoa_id = pa.id AND u.tipo_pessoa = 'proprietario_adm'
         ORDER BY u.id
         LIMIT 1
       ) account ON TRUE
       ORDER BY pa.nome, pa.id`,
    )
    res.json({ administrators: result.rows })
  }),
)

app.patch(
  "/api/platform/administrators/:id",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const parsed = platformAdministratorSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new ApiError(400, "Confira os dados do administrador.")
    }

    const fullName = parsed.data.fullName
    const email = parsed.data.email.trim().toLowerCase() || null
    const phone = parsed.data.phone?.trim() || null
    const cpfCnpj = parsed.data.cpfCnpj?.trim() || null

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const administrator = await client.query(
        "SELECT id FROM proprietarios_adm WHERE id = $1 FOR UPDATE",
        [id.data],
      )
      if (!administrator.rowCount) {
        throw new ApiError(404, "Administrador não encontrado.")
      }

      const account = await client.query(
        `SELECT id FROM usuarios
         WHERE pessoa_id = $1 AND tipo_pessoa = 'proprietario_adm'
         ORDER BY id LIMIT 1 FOR UPDATE`,
        [id.data],
      )

      if (account.rowCount && !email) {
        throw new ApiError(
          400,
          "Informe um e-mail para manter o acesso deste administrador.",
        )
      }

      if (account.rowCount && email) {
        const duplicate = await client.query(
          `SELECT 1 FROM usuarios
           WHERE lower(email) = lower($1) AND id <> $2
           LIMIT 1`,
          [email, account.rows[0].id],
        )
        if (duplicate.rowCount) {
          throw new ApiError(409, "Já existe uma conta com este e-mail.")
        }
      }

      const updated = await client.query(
        `UPDATE proprietarios_adm
         SET nome = $2, email = $3, telefone = $4, cpf_cnpj = $5
         WHERE id = $1
         RETURNING id::text AS id, nome AS full_name, email, telefone AS phone,
                   cpf_cnpj, TRUE AS has_account`,
        [id.data, fullName, email, phone, cpfCnpj],
      )

      if (account.rowCount) {
        await client.query(
          `UPDATE usuarios
           SET nome = $1, email = $2, dt_alteracao = now()
           WHERE id = $3`,
          [fullName, email, account.rows[0].id],
        )
      }

      await client.query("COMMIT")
      res.json({
        administrator: {
          ...updated.rows[0],
          has_account: Boolean(account.rowCount),
        },
      })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/platform/contracts",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT c.id::text AS id, c.usuario_id::text AS "userId",
              u.nome AS "administratorName", u.email AS "administratorEmail",
              c.tipo_plano AS "planType", c.ciclo AS cycle,
              c.limite_imoveis AS "propertyLimit",
              c.duracao_meses AS "durationMonths",
              c.valor_total::float8 AS "totalAmount",
              c.valor_bruto::float8 AS "grossAmount",
              c.valor_credito::float8 AS "creditAmount",
              c.valor_pago::float8 AS "amountPaid",
              c.status_pagamento AS "paymentStatus",
              c.contrato_legado AS "isLegacy", c.criado_em AS "createdAt",
              c.pago_em AS "paidAt", c.inicio_em AS "startsAt",
              c.vence_em AS "expiresAt", c.cancelado_em AS "cancelledAt",
              c.encerrado_em AS "endedAt"
       FROM contratos_administrador c
       JOIN usuarios u ON u.id = c.usuario_id
       ORDER BY CASE WHEN c.status_pagamento = 'nao_pago'
                     AND c.cancelado_em IS NULL THEN 0 ELSE 1 END,
                c.criado_em DESC, c.id DESC`,
    )
    res.json({ contracts: result.rows })
  }),
)

app.post(
  "/api/platform/administrators/:id/contracts/legacy",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (req, res) => {
    const administratorId = positiveId.safeParse(req.params.id)
    const parsed = legacyContractSchema.safeParse(req.body)
    if (!administratorId.success) {
      throw new ApiError(400, "Identificador do administrador inválido.")
    }
    if (!parsed.success) {
      throw new ApiError(400, "Confira os dados do contrato existente.")
    }
    const now = Date.now()
    if (
      parsed.data.startsAt.getTime() > now ||
      parsed.data.expiresAt.getTime() <= now
    ) {
      throw new ApiError(
        400,
        "Informe um contrato já iniciado e com vencimento futuro.",
      )
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const administrator = await client.query(
        "SELECT id FROM proprietarios_adm WHERE id = $1 FOR UPDATE",
        [administratorId.data],
      )
      if (!administrator.rowCount) {
        throw new ApiError(404, "Administrador não encontrado.")
      }

      const account = await client.query(
        `SELECT id FROM usuarios
         WHERE pessoa_id = $1 AND tipo_pessoa = 'proprietario_adm'
         ORDER BY id LIMIT 1 FOR UPDATE`,
        [administratorId.data],
      )
      if (!account.rowCount) {
        throw new ApiError(
          409,
          "Este administrador ainda não possui uma conta de acesso.",
        )
      }
      const userId = String(account.rows[0].id)
      if (await getActiveContract(userId, client)) {
        throw new ApiError(
          409,
          "Este administrador já possui um contrato ativo.",
        )
      }

      await client.query(
        `UPDATE contratos_administrador
         SET cancelado_em = now()
         WHERE usuario_id = $1 AND status_pagamento = 'nao_pago'
           AND cancelado_em IS NULL`,
        [userId],
      )
      const durationMonths = billingCycleMonths[parsed.data.cycle]
      const result = await client.query(
        `INSERT INTO contratos_administrador (
           usuario_id, tipo_plano, ciclo, limite_imoveis, duracao_meses,
           valor_total, valor_bruto, valor_credito, valor_pago,
           status_pagamento, contrato_legado, pago_em, inicio_em, vence_em,
           confirmado_por_usuario_id
         )
         VALUES ($1, 'profissional', $2, 3, $3, $4, $4, 0, $4, 'pago', TRUE,
                 now(), $5, $6, $7)
         RETURNING id::text AS id`,
        [
          userId,
          parsed.data.cycle,
          durationMonths,
          parsed.data.amountPaid,
          parsed.data.startsAt,
          parsed.data.expiresAt,
          req.user!.userId,
        ],
      )
      await client.query("COMMIT")
      res.status(201).json({ id: result.rows[0].id })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.post(
  "/api/platform/contracts/:id/confirm",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const contract = await client.query(
        `SELECT id, usuario_id, duracao_meses, status_pagamento,
                cancelado_em
         FROM contratos_administrador
         WHERE id = $1 FOR UPDATE`,
        [id.data],
      )
      if (!contract.rowCount) {
        throw new ApiError(404, "Contrato não encontrado.")
      }
      const selected = contract.rows[0]
      if (
        selected.status_pagamento !== "nao_pago" ||
        selected.cancelado_em
      ) {
        throw new ApiError(409, "Esta solicitação não está aguardando pagamento.")
      }

      const userId = String(selected.usuario_id)
      const account = await client.query(
        "SELECT id FROM usuarios WHERE id = $1 FOR UPDATE",
        [userId],
      )
      if (!account.rowCount) throw new ApiError(404, "Administrador não encontrado.")

      await client.query(
        `UPDATE contratos_administrador
         SET encerrado_em = now()
         WHERE usuario_id = $1 AND status_pagamento = 'pago'
           AND inicio_em <= now() AND vence_em > now()
           AND encerrado_em IS NULL`,
        [userId],
      )
      const activated = await client.query(
        `UPDATE contratos_administrador
         SET status_pagamento = 'pago', valor_pago = valor_total,
             pago_em = now(), inicio_em = now(),
             vence_em = now() + make_interval(months => duracao_meses),
             confirmado_por_usuario_id = $2
         WHERE id = $1
         RETURNING id::text AS id, vence_em AS "expiresAt"`,
        [id.data, req.user!.userId],
      )
      await client.query("COMMIT")
      res.json({ contract: activated.rows[0] })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/platform/checklists",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT c.id::text AS id, c.titulo AS title, c.status,
              c.descricao AS description, c.tipo AS type,
              coalesce((
                SELECT json_agg(json_build_object(
                  'id', ci.id::text, 'title', ci.titulo,
                  'description', ci.descricao, 'rule', ci.regra
                ) ORDER BY ci.posicao, ci.id)
                FROM checklist_items ci WHERE ci.checklist_id = c.id
              ), '[]'::json) AS items
       FROM checklists c
       WHERE c.tipo = 'padrao'
       ORDER BY c.id DESC`,
    )
    res.json({ checklists: result.rows })
  }),
)

app.post(
  "/api/platform/checklists",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (req, res) => {
    const parsed = platformChecklistSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new ApiError(400, "Informe o nome e ao menos um item do checklist.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const checklist = await client.query(
        `INSERT INTO checklists (titulo, status, tipo)
         VALUES ($1, 'ativo', 'padrao')
         RETURNING id`,
        [parsed.data.title],
      )

      for (const [position, title] of parsed.data.items.entries()) {
        await client.query(
          `INSERT INTO checklist_items (checklist_id, titulo, posicao)
           VALUES ($1, $2, $3)`,
          [checklist.rows[0].id, title, position],
        )
      }

      await client.query("COMMIT")
      res.status(201).json({ id: String(checklist.rows[0].id) })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/platform/notifications",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT id::text AS id, name, sender, recipient, channels,
              notification_text AS text, event, status
       FROM platform_notification_rules
       ORDER BY created_at DESC, id DESC`,
    )
    res.json({ notifications: result.rows })
  }),
)

app.post(
  "/api/platform/notifications",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (req, res) => {
    const parsed = platformNotificationSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new ApiError(
        400,
        "Confira os dados da configuração de notificação.",
      )
    }
    const { name, sender, recipient, channels, text, event, status } =
      parsed.data
    const result = await pool.query(
      `INSERT INTO platform_notification_rules (
         name, sender, recipient, channels, notification_text, event, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id::text AS id`,
      [name, sender, recipient, channels, text, event, status],
    )
    res.status(201).json({ id: result.rows[0].id })
  }),
)

app.patch(
  "/api/platform/notifications/:id",
  authRequired,
  platformAdminRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = platformNotificationSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) {
      throw new ApiError(
        400,
        "Confira os dados da configuração de notificação.",
      )
    }
    const { name, sender, recipient, channels, text, event, status } =
      parsed.data
    const result = await pool.query(
      `UPDATE platform_notification_rules
       SET name = $1, sender = $2, recipient = $3, channels = $4,
           notification_text = $5, event = $6, status = $7,
           updated_at = now()
       WHERE id = $8
       RETURNING id::text AS id`,
      [name, sender, recipient, channels, text, event, status, id.data],
    )
    if (!result.rowCount) {
      throw new ApiError(404, "Configuração de notificação não encontrada.")
    }
    res.status(204).end()
  }),
)

app.get(
  "/api/provider/notifications",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const result = await pool.query(
      `SELECT id::text AS id, title, message, created_at, read_at
       FROM platform_user_notifications
       WHERE recipient_user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      [req.user!.userId],
    )
    res.json({ notifications: result.rows })
  }),
)

app.patch(
  "/api/provider/notifications/:id/read",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const result = await pool.query(
      `UPDATE platform_user_notifications
       SET read_at = coalesce(read_at, now())
       WHERE id = $1 AND recipient_user_id = $2
       RETURNING id::text AS id, read_at`,
      [id.data, req.user!.userId],
    )
    if (!result.rowCount) {
      throw new ApiError(404, "Notificação não encontrada.")
    }
    res.json({ notification: result.rows[0] })
  }),
)

app.get(
  "/api/provider/tasks",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const result = await pool.query(
      `SELECT t.id::text AS id, t.nome AS name, t.observacao AS observation,
              t.observacao_prestador AS provider_observation,
              im.nome AS property_name, t.dt_inicio AS start_at,
              t.dt_fim AS end_at, t.status, t.provider_started,
              coalesce((
                SELECT json_agg(json_build_object(
                  'id', tc.id::text,
                  'title', tc.titulo,
                  'items', coalesce((
                    SELECT json_agg(json_build_object(
                      'id', ci.id::text, 'title', ci.titulo,
                      'description', ci.descricao, 'rule', ci.regra,
                      'done', ci.concluido
                    ) ORDER BY ci.posicao, ci.id)
                    FROM tarefas_operacao_checklist_items ci
                    WHERE ci.tarefa_checklist_id = tc.id
                  ), '[]'::json)
                ) ORDER BY tc.posicao, tc.id)
                FROM tarefas_operacao_checklists tc
                WHERE tc.tarefa_id = t.id
              ), '[]'::json) AS checklists,
              coalesce((
                SELECT json_agg(json_build_object(
                  'id', image.id::text, 'created_at', image.created_at
                ) ORDER BY image.created_at DESC, image.id DESC)
                FROM tarefas_operacao_imagens image
                WHERE image.tarefa_id = t.id
              ), '[]'::json) AS images
       FROM tarefas_operacao t
       JOIN usuarios u
         ON u.id = $1 AND u.tipo_pessoa = 'prestador_servico'
       JOIN prestadores_servico ps
         ON ps.id = u.pessoa_id AND ps.id = t.executor_prestador_id
            AND ps.archived_at IS NULL
       JOIN imoveis im ON im.id = t.imovel_id
       WHERE t.executor_tipo = 'provider'
       ORDER BY t.dt_inicio NULLS LAST, t.id DESC`,
      [req.user!.userId],
    )
    res.json({ tasks: result.rows })
  }),
)

app.patch(
  "/api/provider/tasks/:id/status",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = operationTaskStatusSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) throw new ApiError(400, "Status de tarefa inválido.")

    const task = await pool.query(
      `UPDATE tarefas_operacao t
       SET status = $2,
           provider_started = t.provider_started OR $2 <> 'iniciar'
       WHERE t.id = $1 AND t.executor_tipo = 'provider'
         AND EXISTS (
           SELECT 1
           FROM usuarios u
           JOIN prestadores_servico ps
             ON ps.id = u.pessoa_id AND ps.archived_at IS NULL
           WHERE u.id = $3 AND u.tipo_pessoa = 'prestador_servico'
             AND ps.id = t.executor_prestador_id
         )
       RETURNING t.id`,
      [id.data, parsed.data.status, req.user!.userId],
    )
    if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
    res.status(204).end()
  }),
)

app.post(
  "/api/provider/tasks/:id/messages",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = taskMessageSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) {
      throw new ApiError(400, "Escreva uma mensagem de até 5.000 caracteres.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id, t.status
         FROM tarefas_operacao t
         JOIN usuarios u
           ON u.id = $2 AND u.tipo_pessoa = 'prestador_servico'
         JOIN prestadores_servico ps
           ON ps.id = u.pessoa_id AND ps.id = t.executor_prestador_id
              AND ps.archived_at IS NULL
         WHERE t.id = $1 AND t.executor_tipo = 'provider'
         FOR UPDATE OF t`,
        [id.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
      if (task.rows[0].status === "iniciar") {
        throw new ApiError(
          409,
          "As mensagens ficam disponíveis após o início da tarefa.",
        )
      }

      const saved = await client.query(
        `INSERT INTO tarefas_operacao_mensagens (
           tarefa_id, sender_user_id, sender_name, sender_type, mensagem
         )
         SELECT $1, u.id, u.nome, u.tipo_pessoa, $3
         FROM usuarios u
         WHERE u.id = $2 AND u.tipo_pessoa = 'prestador_servico'
         RETURNING id::text AS id, mensagem AS message, sender_name,
                   sender_type, created_at`,
        [id.data, req.user!.userId, parsed.data.message],
      )
      if (!saved.rowCount) throw new ApiError(401, "Usuário não encontrado.")
      await client.query("COMMIT")
      res.status(201).json({ message: saved.rows[0] })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/provider/tasks/:id/messages",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    const task = await pool.query(
      `SELECT t.id
       FROM tarefas_operacao t
       JOIN usuarios u
         ON u.id = $2 AND u.tipo_pessoa = 'prestador_servico'
       JOIN prestadores_servico ps
         ON ps.id = u.pessoa_id AND ps.id = t.executor_prestador_id
            AND ps.archived_at IS NULL
       WHERE t.id = $1 AND t.executor_tipo = 'provider'
         AND t.status <> 'iniciar'`,
      [id.data, req.user!.userId],
    )
    if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
    const messages = await pool.query(
      `SELECT id::text AS id, mensagem AS message, sender_name, sender_type,
              created_at
       FROM tarefas_operacao_mensagens
       WHERE tarefa_id = $1
       ORDER BY created_at, id`,
      [id.data],
    )
    res.json({ messages: messages.rows })
  }),
)

app.patch(
  "/api/provider/tasks/:id/observation",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = providerObservationSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) {
      throw new ApiError(400, "A observação deve ter no máximo 5.000 caracteres.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id, t.status
         FROM tarefas_operacao t
         JOIN usuarios u
           ON u.id = $2 AND u.tipo_pessoa = 'prestador_servico'
         JOIN prestadores_servico ps
           ON ps.id = u.pessoa_id AND ps.id = t.executor_prestador_id
              AND ps.archived_at IS NULL
         WHERE t.id = $1 AND t.executor_tipo = 'provider'
         FOR UPDATE OF t`,
        [id.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
      if (task.rows[0].status === "iniciar") {
        throw new ApiError(
          409,
          "A observação compartilhada fica disponível após o início da tarefa.",
        )
      }

      await client.query(
        `UPDATE tarefas_operacao
         SET observacao_prestador = $2
         WHERE id = $1`,
        [id.data, parsed.data.observation],
      )
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
    res.status(204).end()
  }),
)

app.post(
  "/api/provider/tasks/:taskId/images",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const taskId = positiveId.safeParse(req.params.taskId)
    if (!taskId.success) throw new ApiError(400, "Identificador inválido.")
    const parsed = taskImageSchema.safeParse(req.body)
    if (!parsed.success) throw new ApiError(400, "Envie uma imagem válida.")
    const image = parseImageDataUrl(parsed.data.imageDataUrl)
    if (!image) throw new ApiError(400, "Selecione uma imagem para enviar.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id, t.status
         FROM tarefas_operacao t
         JOIN usuarios u
           ON u.id = $2 AND u.tipo_pessoa = 'prestador_servico'
         JOIN prestadores_servico ps
           ON ps.id = u.pessoa_id AND ps.id = t.executor_prestador_id
              AND ps.archived_at IS NULL
         WHERE t.id = $1 AND t.executor_tipo = 'provider'
         FOR UPDATE OF t`,
        [taskId.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
      if (task.rows[0].status === "iniciar") {
        throw new ApiError(
          409,
          "As imagens ficam disponíveis após o início da tarefa.",
        )
      }

      const count = await client.query(
        `SELECT count(*)::int AS total
         FROM tarefas_operacao_imagens WHERE tarefa_id = $1`,
        [taskId.data],
      )
      if (count.rows[0].total >= maxTaskImages) {
        throw new ApiError(
          400,
          `Cada tarefa pode ter até ${maxTaskImages} imagens.`,
        )
      }

      const saved = await client.query(
        `INSERT INTO tarefas_operacao_imagens
           (tarefa_id, uploaded_by_user_id, image_data, image_mime_type)
         VALUES ($1, $2, $3, $4)
         RETURNING id::text AS id, created_at`,
        [taskId.data, req.user!.userId, image.data, image.mimeType],
      )
      await client.query("COMMIT")
      res.status(201).json({ image: saved.rows[0] })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/provider/tasks/:taskId/images/:imageId",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const taskId = positiveId.safeParse(req.params.taskId)
    const imageId = positiveId.safeParse(req.params.imageId)
    if (!taskId.success || !imageId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }
    const result = await pool.query(
      `SELECT image.image_data, image.image_mime_type
       FROM tarefas_operacao_imagens image
       JOIN tarefas_operacao t ON t.id = image.tarefa_id
       JOIN usuarios u
         ON u.id = $3 AND u.tipo_pessoa = 'prestador_servico'
       JOIN prestadores_servico ps
         ON ps.id = u.pessoa_id AND ps.id = t.executor_prestador_id
            AND ps.archived_at IS NULL
       WHERE t.id = $1 AND image.id = $2 AND t.executor_tipo = 'provider'`,
      [taskId.data, imageId.data, req.user!.userId],
    )
    const image = result.rows[0]
    if (
      !image?.image_data ||
      !["image/jpeg", "image/png", "image/webp"].includes(image.image_mime_type)
    ) {
      throw new ApiError(404, "Imagem não encontrada.")
    }
    res.setHeader("Cache-Control", "private, no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.type(image.image_mime_type).send(image.image_data)
  }),
)

app.patch(
  "/api/provider/tasks/:taskId/checklist-items/:itemId",
  authRequired,
  providerRequired,
  asyncRoute(async (req, res) => {
    const taskId = positiveId.safeParse(req.params.taskId)
    const itemId = positiveId.safeParse(req.params.itemId)
    const parsed = z.object({ completed: z.boolean() }).safeParse(req.body)
    if (!taskId.success || !itemId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }
    if (!parsed.success) throw new ApiError(400, "Estado do item inválido.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id
         FROM tarefas_operacao t
         JOIN usuarios u
           ON u.id = $2 AND u.tipo_pessoa = 'prestador_servico'
         JOIN prestadores_servico ps
           ON ps.id = u.pessoa_id AND ps.id = t.executor_prestador_id
              AND ps.archived_at IS NULL
         WHERE t.id = $1 AND t.executor_tipo = 'provider'
         FOR UPDATE OF t`,
        [taskId.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")

      const item = await client.query(
        `UPDATE tarefas_operacao_checklist_items ci
         SET concluido = $3
         WHERE ci.id = $1
           AND EXISTS (
             SELECT 1 FROM tarefas_operacao_checklists tc
             WHERE tc.id = ci.tarefa_checklist_id AND tc.tarefa_id = $2
           )
         RETURNING ci.id`,
        [itemId.data, taskId.data, parsed.data.completed],
      )
      if (!item.rowCount) {
        throw new ApiError(404, "Item de checklist não encontrado.")
      }

      await client.query(
        `UPDATE tarefas_operacao
         SET status = 'em_andamento', provider_started = TRUE
         WHERE id = $1`,
        [taskId.data],
      )
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
    res.status(204).end()
  }),
)

app.use("/api", authRequired, proprietarioAdminRequired)

app.get(
  "/api/billing/pix-config",
  asyncRoute(async (_req, res) => {
    const key = process.env.PIX_RECEIVER_KEY?.trim() || null
    const name = process.env.PIX_RECEIVER_NAME?.trim() || null
    const city = process.env.PIX_RECEIVER_CITY?.trim() || null
    const configured = Boolean(key && name && city)

    res.setHeader("Cache-Control", "private, no-store")
    res.json({
      configured,
      key: configured ? key : null,
      name: configured ? name : null,
      city: configured ? city : null,
    })
  }),
)

app.get(
  "/api/billing/contracts/current",
  asyncRoute(async (req, res) => {
    const [contract, pendingContract] = await Promise.all([
      getActiveContract(req.user!.userId),
      getPendingContract(req.user!.userId),
    ])
    res.setHeader("Cache-Control", "private, no-store")
    res.json({
      contract,
      pendingContract,
      trialEndsAt: await getAdministratorTrialEnd(req.user!.userId),
    })
  }),
)

app.post(
  "/api/billing/contracts/quote",
  asyncRoute(async (req, res) => {
    const parsed = contractSelectionSchema.safeParse(req.body)
    if (!parsed.success) throw new ApiError(400, "Confira as opções do plano.")
    res.json(await calculateContractQuote(req.user!.userId, parsed.data))
  }),
)

app.post(
  "/api/billing/contracts",
  asyncRoute(async (req, res) => {
    const parsed = contractSelectionSchema.safeParse(req.body)
    if (!parsed.success) throw new ApiError(400, "Confira as opções do plano.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const account = await client.query(
        "SELECT id FROM usuarios WHERE id = $1 FOR UPDATE",
        [req.user!.userId],
      )
      if (!account.rowCount) throw new ApiError(401, "Usuário não encontrado.")

      const quote = await calculateContractQuote(
        req.user!.userId,
        parsed.data,
        client,
      )
      await client.query(
        `UPDATE contratos_administrador
         SET cancelado_em = now()
         WHERE usuario_id = $1 AND status_pagamento = 'nao_pago'
           AND cancelado_em IS NULL`,
        [req.user!.userId],
      )
      const result = await client.query(
        `INSERT INTO contratos_administrador (
           usuario_id, tipo_plano, ciclo, limite_imoveis, duracao_meses,
           valor_total, valor_bruto, valor_credito, status_pagamento
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'nao_pago')
         RETURNING id::text AS id, criado_em AS "createdAt"`,
        [
          req.user!.userId,
          quote.planType,
          quote.cycle,
          quote.propertyLimit,
          quote.durationMonths,
          quote.amountDue,
          quote.grossAmount,
          quote.creditAmount,
        ],
      )
      await client.query("COMMIT")
      res.status(201).json({
        contract: {
          ...result.rows[0],
          ...quote,
          paymentStatus: "nao_pago",
        },
      })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.post(
  "/api/billing/contracts/:id/cancel",
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const result = await pool.query(
      `UPDATE contratos_administrador
       SET cancelado_em = coalesce(cancelado_em, now())
       WHERE id = $1 AND usuario_id = $2 AND cancelado_em IS NULL
         AND (
           status_pagamento = 'nao_pago'
           OR (status_pagamento = 'pago' AND vence_em > now())
         )
       RETURNING id`,
      [id.data, req.user!.userId],
    )
    if (!result.rowCount) {
      throw new ApiError(404, "Contrato ativo ou solicitação não encontrada.")
    }
    res.status(204).end()
  }),
)

app.get(
  "/api/dashboard",

  asyncRoute(async (req, res) => {
    const [properties, tasks, contract] = await Promise.all([
      pool.query(
        `SELECT count(*)::int AS total FROM imoveis im
         WHERE im.archived_at IS NULL
         AND EXISTS (
           SELECT 1 FROM proprietarios_adm_imoveis pai
           JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
           WHERE pai.imoveis_id = im.id AND u.id = $1
             AND u.tipo_pessoa = 'proprietario_adm'
         )`,
        [req.user!.userId],
      ),

      pool.query(
        `SELECT count(*) FILTER (
                  WHERE status NOT IN ('final_ok', 'final_prb', 'cancelada')
                )::int AS pending,
                count(*) FILTER (
                  WHERE status IN ('final_ok', 'final_prb')
                )::int AS completed
         FROM tarefas_operacao t
         WHERE t.created_by_user_id = $1
           AND EXISTS (
             SELECT 1 FROM proprietarios_adm_imoveis pai
             JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
             WHERE pai.imoveis_id = t.imovel_id AND u.id = $1
               AND u.tipo_pessoa = 'proprietario_adm'
           )`,
        [req.user!.userId],
      ),
      getActiveContract(req.user!.userId),
    ])

    res.json({
      properties: properties.rows[0].total,
      propertyLimit: contract
        ? Number(contract.propertyLimit)
        : professionalPropertyLimit,
      contract,

      pendingTasks: tasks.rows[0].pending,

      completedTasks: tasks.rows[0].completed,

      monthlyRevenue: 0,

      averageRating: 0,

      occupancyPercent: 0,
    })
  }),
)

app.get(
  "/api/properties",

  asyncRoute(async (req, res) => {
    const result = await pool.query(
      `SELECT im.id::text AS id, im.nome AS name, im.endereco AS address,
              im.cep AS postal_code, im.cidade AS city,
              im.estado AS state,
              CASE WHEN im.image_data IS NOT NULL AND im.image_mime_type IS NOT NULL
                   THEN '/api/properties/' || im.id::text || '/image'
                   ELSE NULL END AS image_url,
              'active'::text AS status,
              coalesce((
                SELECT json_agg(json_build_object('id', pa.id::text, 'name', pa.nome)
                                ORDER BY pa.nome)
                FROM proprietarios_adm_imoveis pai
                JOIN proprietarios_adm pa ON pa.id = pai.proprietarios_adm_id
                WHERE pai.imoveis_id = im.id
                  AND pa.created_by_user_id = $1
              ), '[]'::json) AS owners,
              (SELECT count(*)::int FROM equipamentos e
               WHERE e.imovel_id = im.id) AS equipment_count,
              NULL::text AS manager, ''::text AS providers,
              0::numeric AS income, 0::int AS occupied_today
       FROM imoveis im
       WHERE im.archived_at IS NULL
         AND EXISTS (
         SELECT 1 FROM proprietarios_adm_imoveis pai
         JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
         WHERE pai.imoveis_id = im.id AND u.id = $1
           AND u.tipo_pessoa = 'proprietario_adm'
       )
       ORDER BY im.id DESC`,
      [req.user!.userId],
    )

    res.json({ properties: result.rows })
  }),
)

app.get(
  "/api/properties/:id/image",

  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const result = await pool.query(
      `SELECT image_data, image_mime_type FROM imoveis im
       WHERE im.id = $1 AND im.archived_at IS NULL AND EXISTS (
         SELECT 1 FROM proprietarios_adm_imoveis pai
         JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
         WHERE pai.imoveis_id = im.id AND u.id = $2
           AND u.tipo_pessoa = 'proprietario_adm'
       )`,
      [id.data, req.user!.userId],
    )
    const image = result.rows[0]
    if (
      !image?.image_data ||
      !["image/jpeg", "image/png", "image/webp"].includes(image.image_mime_type)
    ) {
      throw new ApiError(404, "Imagem não encontrada.")
    }

    res.setHeader("Cache-Control", "private, no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.type(image.image_mime_type).send(image.image_data)
  }),
)

app.get(
  "/api/properties/:id",

  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)

    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const result = await pool.query(
      `SELECT im.id::text AS id, im.nome AS name, im.endereco AS address,
              im.cep AS postal_code, im.cidade AS city, im.estado AS state,
              CASE WHEN im.image_data IS NOT NULL AND im.image_mime_type IS NOT NULL
                   THEN '/api/properties/' || im.id::text || '/image'
                   ELSE NULL END AS image_url,
              coalesce((
                SELECT json_agg(json_build_object('id', pa.id::text, 'name', pa.nome)
                                ORDER BY pa.nome)
                FROM proprietarios_adm_imoveis pai
                JOIN proprietarios_adm pa ON pa.id = pai.proprietarios_adm_id
                WHERE pai.imoveis_id = im.id
                  AND pa.created_by_user_id = $2
              ), '[]'::json) AS owners,
              (SELECT count(*)::int FROM equipamentos e
               WHERE e.imovel_id = im.id) AS equipment_count
       FROM imoveis im
       WHERE im.id = $1 AND im.archived_at IS NULL AND EXISTS (
         SELECT 1 FROM proprietarios_adm_imoveis pai
         JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
         WHERE pai.imoveis_id = im.id AND u.id = $2
           AND u.tipo_pessoa = 'proprietario_adm'
       )`,

      [id.data, req.user!.userId],
    )

    if (!result.rowCount) throw new ApiError(404, "Imóvel não encontrado.")

    res.json({ property: result.rows[0] })
  }),
)

app.post(
  "/api/properties",

  asyncRoute(async (req, res) => {
    const parsed = propertySchema.safeParse(req.body)

    if (!parsed.success) throw new ApiError(400, "Confira os dados do imóvel.")

    const image = parseImageDataUrl(parsed.data.imageDataUrl)
    if (parsed.data.removeImage) {
      throw new ApiError(400, "Não é possível remover a imagem ao criar o imóvel.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const accountLock = await client.query(
        "SELECT id FROM usuarios WHERE id = $1 FOR UPDATE",
        [req.user!.userId],
      )
      if (!accountLock.rowCount) {
        throw new ApiError(401, "Usuário não encontrado.")
      }

      const personId = await getUserPersonId(req.user!.userId, client)
      if (!parsed.data.ownerIds.includes(personId)) {
        throw new ApiError(
          403,
          "O imóvel deve estar vinculado ao administrador da conta.",
        )
      }

      const ownerCheck = await client.query(
        `SELECT id FROM proprietarios_adm
         WHERE id = ANY($1::bigint[]) AND created_by_user_id = $2`,
        [parsed.data.ownerIds, req.user!.userId],
      )
      if (ownerCheck.rowCount !== parsed.data.ownerIds.length) {
        throw new ApiError(
          400,
          "Um ou mais administradores selecionados não foram encontrados.",
        )
      }

      const propertyCount = await getActivePropertyCount(
        req.user!.userId,
        client,
      )
      const propertyLimit = await getAccountPropertyLimit(
        req.user!.userId,
        client,
      )
      if (propertyCount >= propertyLimit) {
        throw new ApiError(
          409,
          `O limite de ${propertyLimit} imóveis do seu plano foi atingido.`,
        )
      }

      const property = await client.query(
        `INSERT INTO imoveis
           (nome, endereco, cep, cidade, estado, image_data, image_mime_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id::text AS id`,
        [
          parsed.data.name,
          parsed.data.address,
          parsed.data.postalCode || null,
          parsed.data.city || null,
          parsed.data.state?.toUpperCase() || null,
          image?.data || null,
          image?.mimeType || null,
        ],
      )

      for (const ownerId of parsed.data.ownerIds) {
        await client.query(
          `INSERT INTO proprietarios_adm_imoveis (proprietarios_adm_id, imoveis_id)
           VALUES ($1, $2)`,
          [ownerId, property.rows[0].id],
        )
      }

      await client.query("COMMIT")
      res.status(201).json({ id: property.rows[0].id })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.patch(
  "/api/properties/:id",

  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const parsed = propertySchema.safeParse(req.body)
    if (!parsed.success) throw new ApiError(400, "Confira os dados do imóvel.")

    const image = parseImageDataUrl(parsed.data.imageDataUrl)
    if (parsed.data.removeImage && image) {
      throw new ApiError(400, "Envie uma imagem ou solicite a remoção, não ambos.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      await requirePropertyAccess(req.user!.userId, id.data, client)
      const personId = await getUserPersonId(req.user!.userId, client)
      if (!parsed.data.ownerIds.includes(personId)) {
        throw new ApiError(
          403,
          "O imóvel deve continuar vinculado ao administrador da conta.",
        )
      }

      const ownerCheck = await client.query(
        `SELECT id FROM proprietarios_adm
         WHERE id = ANY($1::bigint[]) AND created_by_user_id = $2`,
        [parsed.data.ownerIds, req.user!.userId],
      )
      if (ownerCheck.rowCount !== parsed.data.ownerIds.length) {
        throw new ApiError(
          400,
          "Um ou mais administradores selecionados não foram encontrados.",
        )
      }

      const property = await client.query(
        `UPDATE imoveis
         SET nome = $2, endereco = $3, cep = $4, cidade = $5, estado = $6,
             image_data = CASE
               WHEN $7 THEN NULL
               WHEN $8::bytea IS NOT NULL THEN $8::bytea
               ELSE image_data
             END,
             image_mime_type = CASE
               WHEN $7 THEN NULL
               WHEN $9::text IS NOT NULL THEN $9::text
               ELSE image_mime_type
             END
         WHERE id = $1
         RETURNING id`,
        [
          id.data,
          parsed.data.name,
          parsed.data.address,
          parsed.data.postalCode || null,
          parsed.data.city || null,
          parsed.data.state?.toUpperCase() || null,
          parsed.data.removeImage,
          image?.data || null,
          image?.mimeType || null,
        ],
      )
      if (!property.rowCount) {
        throw new ApiError(404, "Imóvel não encontrado.")
      }

      await client.query(
        "DELETE FROM proprietarios_adm_imoveis WHERE imoveis_id = $1",
        [id.data],
      )
      for (const ownerId of parsed.data.ownerIds) {
        await client.query(
          `INSERT INTO proprietarios_adm_imoveis (proprietarios_adm_id, imoveis_id)
           VALUES ($1, $2)`,
          [ownerId, id.data],
        )
      }

      await client.query("COMMIT")
      res.status(204).end()
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.delete(
  "/api/properties/:id",

  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const result = await pool.query(
      `UPDATE imoveis im
       SET archived_at = now()
       WHERE im.id = $1
         AND im.archived_at IS NULL
         AND EXISTS (
           SELECT 1 FROM proprietarios_adm_imoveis pai
           JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
           WHERE pai.imoveis_id = im.id AND u.id = $2
             AND u.tipo_pessoa = 'proprietario_adm'
         )
       RETURNING im.id`,
      [id.data, req.user!.userId],
    )
    if (!result.rowCount) throw new ApiError(404, "Imóvel não encontrado.")

    res.status(204).end()
  }),
)

app.get(
  "/api/properties/:propertyId/equipment",

  asyncRoute(async (req, res) => {
    const propertyId = positiveId.safeParse(req.params.propertyId)
    if (!propertyId.success) {
      throw new ApiError(400, "Identificador do imóvel inválido.")
    }

    await requirePropertyAccess(req.user!.userId, propertyId.data)

    const result = await pool.query(
      `SELECT e.id::text AS id, e.nome AS name, e.descricao AS description,
              e.observacao AS observation,
              coalesce((
                SELECT json_agg(json_build_object(
                  'id', f.id::text,
                  'url', '/api/properties/' || e.imovel_id::text ||
                         '/equipment/' || e.id::text || '/photos/' || f.id::text
                ) ORDER BY f.id)
                FROM equipamentos_fotos f
                WHERE f.equipamento_id = e.id AND f.imovel_id = e.imovel_id
              ), '[]'::json) AS photos
       FROM equipamentos e
       WHERE e.imovel_id = $1
       ORDER BY e.id DESC`,
      [propertyId.data],
    )
    res.json({
      equipment: result.rows.map((item) => ({
        ...item,
        name: item.name || "",
        description: item.description || "",
        observation: item.observation || "",
      })),
    })
  }),
)

app.post(
  "/api/properties/:propertyId/equipment",

  asyncRoute(async (req, res) => {
    const propertyId = positiveId.safeParse(req.params.propertyId)
    if (!propertyId.success) {
      throw new ApiError(400, "Identificador do imóvel inválido.")
    }
    const parsed = equipmentSchema.safeParse(req.body)
    if (!parsed.success) throw new ApiError(400, "Confira os dados do equipamento.")

    await requirePropertyAccess(req.user!.userId, propertyId.data)

    const result = await pool.query(
      `INSERT INTO equipamentos (imovel_id, nome, descricao, observacao)
       VALUES ($1, $2, $3, $4) RETURNING id::text AS id`,
      [
        propertyId.data,
        parsed.data.name,
        parsed.data.description || null,
        parsed.data.observation || null,
      ],
    )
    res.status(201).json({ id: result.rows[0].id })
  }),
)

app.patch(
  "/api/properties/:propertyId/equipment/:equipmentId",

  asyncRoute(async (req, res) => {
    const propertyId = positiveId.safeParse(req.params.propertyId)
    const equipmentId = positiveId.safeParse(req.params.equipmentId)
    if (!propertyId.success || !equipmentId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }
    const parsed = equipmentSchema.safeParse(req.body)
    if (!parsed.success) throw new ApiError(400, "Confira os dados do equipamento.")

    await requirePropertyAccess(req.user!.userId, propertyId.data)
    const result = await pool.query(
      `UPDATE equipamentos SET nome = $3, descricao = $4, observacao = $5
       WHERE id = $1 AND imovel_id = $2 RETURNING id`,
      [
        equipmentId.data,
        propertyId.data,
        parsed.data.name,
        parsed.data.description || null,
        parsed.data.observation || null,
      ],
    )
    if (!result.rowCount) throw new ApiError(404, "Equipamento não encontrado.")
    res.status(204).end()
  }),
)

app.delete(
  "/api/properties/:propertyId/equipment/:equipmentId",

  asyncRoute(async (req, res) => {
    const propertyId = positiveId.safeParse(req.params.propertyId)
    const equipmentId = positiveId.safeParse(req.params.equipmentId)
    if (!propertyId.success || !equipmentId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }

    await requirePropertyAccess(req.user!.userId, propertyId.data)
    const result = await pool.query(
      "DELETE FROM equipamentos WHERE id = $1 AND imovel_id = $2 RETURNING id",
      [equipmentId.data, propertyId.data],
    )
    if (!result.rowCount) throw new ApiError(404, "Equipamento não encontrado.")
    res.status(204).end()
  }),
)

app.post(
  "/api/properties/:propertyId/equipment/:equipmentId/photos",

  asyncRoute(async (req, res) => {
    const propertyId = positiveId.safeParse(req.params.propertyId)
    const equipmentId = positiveId.safeParse(req.params.equipmentId)
    if (!propertyId.success || !equipmentId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }
    const parsed = equipmentPhotoSchema.safeParse(req.body)
    if (!parsed.success) throw new ApiError(400, "Envie uma imagem válida.")
    const image = parseImageDataUrl(parsed.data.imageDataUrl)
    if (!image) throw new ApiError(400, "Selecione uma imagem para enviar.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      await requirePropertyAccess(req.user!.userId, propertyId.data, client)
      const equipment = await client.query(
        "SELECT id FROM equipamentos WHERE id = $1 AND imovel_id = $2 FOR UPDATE",
        [equipmentId.data, propertyId.data],
      )
      if (!equipment.rowCount) {
        throw new ApiError(404, "Equipamento não encontrado neste imóvel.")
      }

      const count = await client.query(
        `SELECT count(*)::int AS total FROM equipamentos_fotos
         WHERE equipamento_id = $1 AND imovel_id = $2`,
        [equipmentId.data, propertyId.data],
      )
      if (count.rows[0].total >= maxEquipmentPhotos) {
        throw new ApiError(
          400,
          `Cada equipamento pode ter até ${maxEquipmentPhotos} fotos.`,
        )
      }

      const photo = await client.query(
        `INSERT INTO equipamentos_fotos
           (equipamento_id, imovel_id, image_data, image_mime_type)
         VALUES ($1, $2, $3, $4) RETURNING id::text AS id`,
        [
          equipmentId.data,
          propertyId.data,
          image.data,
          image.mimeType,
        ],
      )
      await client.query("COMMIT")
      res.status(201).json({ id: photo.rows[0].id })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/properties/:propertyId/equipment/:equipmentId/photos/:photoId",

  asyncRoute(async (req, res) => {
    const propertyId = positiveId.safeParse(req.params.propertyId)
    const equipmentId = positiveId.safeParse(req.params.equipmentId)
    const photoId = positiveId.safeParse(req.params.photoId)
    if (!propertyId.success || !equipmentId.success || !photoId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }

    await requirePropertyAccess(req.user!.userId, propertyId.data)
    const result = await pool.query(
      `SELECT image_data, image_mime_type FROM equipamentos_fotos
       WHERE id = $1 AND equipamento_id = $2 AND imovel_id = $3`,
      [photoId.data, equipmentId.data, propertyId.data],
    )
    const photo = result.rows[0]
    if (
      !photo?.image_data ||
      !["image/jpeg", "image/png", "image/webp"].includes(photo.image_mime_type)
    ) {
      throw new ApiError(404, "Foto do equipamento não encontrada.")
    }
    res.setHeader("Cache-Control", "private, no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.type(photo.image_mime_type).send(photo.image_data)
  }),
)

app.delete(
  "/api/properties/:propertyId/equipment/:equipmentId/photos/:photoId",

  asyncRoute(async (req, res) => {
    const propertyId = positiveId.safeParse(req.params.propertyId)
    const equipmentId = positiveId.safeParse(req.params.equipmentId)
    const photoId = positiveId.safeParse(req.params.photoId)
    if (!propertyId.success || !equipmentId.success || !photoId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }

    await requirePropertyAccess(req.user!.userId, propertyId.data)
    const result = await pool.query(
      `DELETE FROM equipamentos_fotos
       WHERE id = $1 AND equipamento_id = $2 AND imovel_id = $3
       RETURNING id`,
      [photoId.data, equipmentId.data, propertyId.data],
    )
    if (!result.rowCount) throw new ApiError(404, "Foto não encontrada.")
    res.status(204).end()
  }),
)

app.get(
  "/api/people",

  asyncRoute(async (req, res) => {
    const result = await pool.query(
      `SELECT 'proprietario_adm:' || id::text AS id, nome AS full_name,
              'administrator'::text AS kind, email, telefone AS phone,
              endereco AS address, cidade AS city, estado AS state,
              cpf_cnpj, NULL::text AS pix_code,
              archived_at IS NOT NULL AS is_archived, FALSE AS has_platform_user
       FROM proprietarios_adm
       WHERE created_by_user_id = $1
       UNION ALL
       SELECT 'preposto:' || id::text, nome, 'proxy'::text, email,
              telefone, endereco, cidade, estado, cpf_cnpj, NULL::text,
              archived_at IS NOT NULL, FALSE
       FROM prepostos
       WHERE created_by_user_id = $1
       UNION ALL
       SELECT 'prestador_servico:' || id::text, nome, 'provider'::text, email,
              telefone, endereco, cidade, estado, cpf_cnpj, codigo_pix,
              archived_at IS NOT NULL,
              EXISTS (
                SELECT 1 FROM usuarios u
                WHERE u.pessoa_id = prestadores_servico.id
                  AND u.tipo_pessoa = 'prestador_servico'
              ) AS has_platform_user
       FROM prestadores_servico
       WHERE created_by_user_id = $1
       ORDER BY full_name`,
      [req.user!.userId],
    )

    res.json({ people: result.rows })
  }),
)

app.post(
  "/api/people/:id/activate-user",
  asyncRoute(async (req, res) => {
    const rawId = req.params.id
    const match =
      typeof rawId === "string"
        ? /^prestador_servico:([1-9]\d*)$/.exec(rawId)
        : null
    if (!match) throw new ApiError(400, "Identificador de prestador inválido.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const provider = await client.query(
        `SELECT id, nome, email
         FROM prestadores_servico
         WHERE id = $1 AND created_by_user_id = $2 AND archived_at IS NULL
         FOR UPDATE`,
        [match[1], req.user!.userId],
      )
      if (!provider.rowCount) {
        throw new ApiError(404, "Prestador não encontrado ou arquivado.")
      }

      const existingAccount = await client.query(
        `SELECT 1 FROM usuarios
         WHERE pessoa_id = $1 AND tipo_pessoa = 'prestador_servico'
         LIMIT 1`,
        [provider.rows[0].id],
      )
      if (existingAccount.rowCount) {
        throw new ApiError(409, "Este prestador já possui usuário ativo.")
      }

      const emailResult = emailSchema.safeParse(provider.rows[0].email)
      if (!emailResult.success) {
        throw new ApiError(
          400,
          "Cadastre um e-mail válido para o prestador antes de ativar o usuário.",
        )
      }
      const email = emailResult.data.toLowerCase()

      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [email])
      const emailInUse = await client.query(
        "SELECT 1 FROM usuarios WHERE lower(email) = $1 LIMIT 1",
        [email],
      )
      if (emailInUse.rowCount) {
        throw new ApiError(
          409,
          "Este e-mail já está vinculado a outro usuário da plataforma.",
        )
      }

      const temporaryPassword = generateTemporaryPassword()
      const passwordHash = await bcrypt.hash(temporaryPassword, 12)
      await client.query(
        `INSERT INTO usuarios (
           nome, email, password_hash, pessoa_id, tipo_pessoa,
           must_change_password
         )
         VALUES ($1, $2, $3, $4, 'prestador_servico', TRUE)`,
        [provider.rows[0].nome, email, passwordHash, provider.rows[0].id],
      )

      await client.query("COMMIT")
      res.status(201).json({
        fullName: provider.rows[0].nome,
        email,
        temporaryPassword,
        mustChangePassword: true,
      })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.post(
  "/api/people",

  asyncRoute(async (req, res) => {
    const parsed = personSchema.safeParse(req.body)

    if (!parsed.success) throw new ApiError(400, "Confira os dados da pessoa.")

    const {
      fullName,
      email,
      phone,
      address,
      city,
      state,
      cpfCnpj,
      pixCode,
      kind,
    } = parsed.data

    const params = [
      fullName,
      email || null,
      phone || null,
      cpfCnpj || null,
      address || null,
      city || null,
      state?.toUpperCase() || null,
      req.user!.userId,
    ]

    const insertByKind = {
      administrator: `INSERT INTO proprietarios_adm
                         (nome, email, telefone, cpf_cnpj, endereco, cidade,
                          estado, created_by_user_id)
                       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                       RETURNING id`,

      proxy: `INSERT INTO prepostos
                (nome, email, telefone, cpf_cnpj, endereco, cidade, estado,
                 tipo, status, created_by_user_id)
              VALUES ($1, $2, $3, $4, $5, $6, $7, 'preposto', 'ativo', $8)
              RETURNING id`,

      provider: `INSERT INTO prestadores_servico
                   (nome, email, telefone, cpf_cnpj, endereco, cidade, estado,
                    codigo_pix, created_by_user_id)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    } satisfies Record<PersonKind, string>

    const result =
      kind === "provider"
        ? await pool.query(insertByKind.provider, [
            fullName,
            email || null,
            phone || null,
            cpfCnpj || null,
            address || null,
            city || null,
            state?.toUpperCase() || null,
            pixCode || null,
            req.user!.userId,
          ])
        : await pool.query(insertByKind[kind], params)

    const prefixes: Record<PersonKind, string> = {
      administrator: "proprietario_adm",
      proxy: "preposto",
      provider: "prestador_servico",
    }
    res.status(201).json({ id: `${prefixes[kind]}:${result.rows[0].id}` })
  }),
)

app.patch(
  "/api/people/:id",
  asyncRoute(async (req, res) => {
    const match =
      typeof req.params.id === "string"
        ? /^(proprietario_adm|preposto|prestador_servico):([1-9]\d*)$/.exec(
            req.params.id,
          )
        : null
    const parsed = personUpdateSchema.safeParse(req.body)
    if (!match) throw new ApiError(400, "Identificador de pessoa inválido.")
    if (!parsed.success) throw new ApiError(400, "Confira os dados da pessoa.")

    const [, prefix, id] = match
    const tables = {
      proprietario_adm: "proprietarios_adm",
      preposto: "prepostos",
      prestador_servico: "prestadores_servico",
    } as const
    const table =
      prefix === "proprietario_adm"
        ? tables.proprietario_adm
        : prefix === "preposto"
          ? tables.preposto
          : tables.prestador_servico
    const values = [
      parsed.data.fullName,
      parsed.data.email || null,
      parsed.data.phone || null,
      parsed.data.cpfCnpj || null,
      parsed.data.address || null,
      parsed.data.city || null,
      parsed.data.state?.toUpperCase() || null,
    ]
    const result =
      prefix === "prestador_servico"
        ? await pool.query(
            `UPDATE ${table}
             SET nome = $1, email = $2, telefone = $3, cpf_cnpj = $4,
                 endereco = $5, cidade = $6, estado = $7, codigo_pix = $8
             WHERE id = $9 AND created_by_user_id = $10
             RETURNING id`,
            [...values, parsed.data.pixCode || null, id, req.user!.userId],
          )
        : await pool.query(
            `UPDATE ${table}
             SET nome = $1, email = $2, telefone = $3, cpf_cnpj = $4,
                 endereco = $5, cidade = $6, estado = $7
             WHERE id = $8 AND created_by_user_id = $9
             RETURNING id`,
            [...values, id, req.user!.userId],
          )

    if (!result.rowCount) throw new ApiError(404, "Pessoa não encontrada.")
    res.status(204).end()
  }),
)

app.patch(
  "/api/people/:id/status",
  asyncRoute(async (req, res) => {
    const match =
      typeof req.params.id === "string"
        ? /^(proprietario_adm|preposto|prestador_servico):([1-9]\d*)$/.exec(
            req.params.id,
          )
        : null
    const parsed = z.object({ archived: z.boolean() }).safeParse(req.body)
    if (!match) throw new ApiError(400, "Identificador de pessoa inválido.")
    if (!parsed.success) throw new ApiError(400, "Estado de pessoa inválido.")

    const [, prefix, id] = match
    const tables = {
      proprietario_adm: "proprietarios_adm",
      preposto: "prepostos",
      prestador_servico: "prestadores_servico",
    } as const
    const table =
      prefix === "proprietario_adm"
        ? tables.proprietario_adm
        : prefix === "preposto"
          ? tables.preposto
          : tables.prestador_servico
    const result = await pool.query(
      `UPDATE ${table}
       SET archived_at = CASE
         WHEN $1 THEN coalesce(archived_at, now())
         ELSE NULL
       END
       WHERE id = $2 AND created_by_user_id = $3
       RETURNING id`,
      [parsed.data.archived, id, req.user!.userId],
    )
    if (!result.rowCount) throw new ApiError(404, "Pessoa não encontrada.")
    res.status(204).end()
  }),
)

app.get(
  "/api/operation/tasks",
  asyncRoute(async (req, res) => {
    const result = await pool.query(
      `SELECT t.id::text AS id, t.nome AS name, t.observacao AS observation,
              t.observacao_prestador AS provider_observation,
              t.imovel_id::text AS property_id, im.nome AS property_name,
              t.dt_inicio AS start_at, t.dt_fim AS end_at, t.status,
              t.provider_started,
              t.executor_tipo AS executor_type,
              coalesce(pa.id, ps.id)::text AS executor_id,
              coalesce(pa.nome, ps.nome) AS executor_name,
              coalesce((
                SELECT json_agg(json_build_object(
                  'id', tc.id::text,
                  'source_checklist_id', tc.checklist_origem_id::text,
                  'title', tc.titulo,
                  'items', coalesce((
                    SELECT json_agg(json_build_object(
                      'id', ci.id::text, 'title', ci.titulo,
                      'description', ci.descricao, 'rule', ci.regra,
                      'done', ci.concluido
                    ) ORDER BY ci.posicao, ci.id)
                    FROM tarefas_operacao_checklist_items ci
                    WHERE ci.tarefa_checklist_id = tc.id
                  ), '[]'::json)
                ) ORDER BY tc.posicao, tc.id)
                FROM tarefas_operacao_checklists tc
                WHERE tc.tarefa_id = t.id
              ), '[]'::json) AS checklists,
              coalesce((
                SELECT json_agg(json_build_object(
                  'id', image.id::text, 'created_at', image.created_at
                ) ORDER BY image.created_at DESC, image.id DESC)
                FROM tarefas_operacao_imagens image
                WHERE image.tarefa_id = t.id
              ), '[]'::json) AS images
       FROM tarefas_operacao t
       JOIN imoveis im ON im.id = t.imovel_id
       LEFT JOIN proprietarios_adm pa
         ON pa.id = t.executor_administrador_id
       LEFT JOIN prestadores_servico ps
         ON ps.id = t.executor_prestador_id
       WHERE t.created_by_user_id = $1
         AND EXISTS (
           SELECT 1 FROM proprietarios_adm_imoveis pai
           JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
           WHERE pai.imoveis_id = t.imovel_id AND u.id = $1
             AND u.tipo_pessoa = 'proprietario_adm'
         )
       ORDER BY t.dt_inicio NULLS LAST, t.id DESC`,
      [req.user!.userId],
    )
    res.json({ tasks: result.rows })
  }),
)

app.get(
  "/api/operation/tasks/:id/messages",
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    const task = await pool.query(
      `SELECT t.id
       FROM tarefas_operacao t
       WHERE t.id = $1 AND t.created_by_user_id = $2
         AND t.executor_tipo = 'provider' AND t.status <> 'iniciar'
         AND EXISTS (
           SELECT 1 FROM proprietarios_adm_imoveis pai
           JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
           WHERE pai.imoveis_id = t.imovel_id AND u.id = $2
             AND u.tipo_pessoa = 'proprietario_adm'
         )`,
      [id.data, req.user!.userId],
    )
    if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
    const messages = await pool.query(
      `SELECT id::text AS id, mensagem AS message, sender_name, sender_type,
              created_at
       FROM tarefas_operacao_mensagens
       WHERE tarefa_id = $1
       ORDER BY created_at, id`,
      [id.data],
    )
    res.json({ messages: messages.rows })
  }),
)

app.post(
  "/api/operation/tasks/:id/messages",
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = taskMessageSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) {
      throw new ApiError(400, "Escreva uma mensagem de até 5.000 caracteres.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id, t.status
         FROM tarefas_operacao t
         WHERE t.id = $1 AND t.created_by_user_id = $2
           AND t.executor_tipo = 'provider'
           AND EXISTS (
             SELECT 1 FROM proprietarios_adm_imoveis pai
             JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
             WHERE pai.imoveis_id = t.imovel_id AND u.id = $2
               AND u.tipo_pessoa = 'proprietario_adm'
           )
         FOR UPDATE`,
        [id.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
      if (task.rows[0].status === "iniciar") {
        throw new ApiError(
          409,
          "As mensagens ficam disponíveis após o início da tarefa.",
        )
      }

      const saved = await client.query(
        `INSERT INTO tarefas_operacao_mensagens (
           tarefa_id, sender_user_id, sender_name, sender_type, mensagem
         )
         SELECT $1, u.id, u.nome, u.tipo_pessoa, $3
         FROM usuarios u
         WHERE u.id = $2 AND u.tipo_pessoa = 'proprietario_adm'
         RETURNING id::text AS id, mensagem AS message, sender_name,
                   sender_type, created_at`,
        [id.data, req.user!.userId, parsed.data.message],
      )
      if (!saved.rowCount) throw new ApiError(401, "Usuário não encontrado.")
      await client.query("COMMIT")
      res.status(201).json({ message: saved.rows[0] })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.post(
  "/api/operation/tasks",
  asyncRoute(async (req, res) => {
    const parsed = operationTaskSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new ApiError(400, "Confira os dados obrigatórios da tarefa.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      await requirePropertyAccess(
        req.user!.userId,
        parsed.data.propertyId,
        client,
      )
      await requireTaskExecutor(
        req.user!.userId,
        parsed.data.executorType,
        parsed.data.executorId,
        client,
      )

      const task = await client.query(
        `INSERT INTO tarefas_operacao (
           imovel_id, nome, observacao, dt_inicio, dt_fim, executor_tipo,
           executor_administrador_id, executor_prestador_id, created_by_user_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id::text AS id`,
        [
          parsed.data.propertyId,
          parsed.data.name,
          parsed.data.observation,
          parsed.data.startAt || null,
          parsed.data.endAt || null,
          parsed.data.executorType,
          parsed.data.executorType === "administrator"
            ? parsed.data.executorId
            : null,
          parsed.data.executorType === "provider"
            ? parsed.data.executorId
            : null,
          req.user!.userId,
        ],
      )
      await syncTaskChecklists(
        task.rows[0].id,
        req.user!.userId,
        parsed.data.checklistIds,
        client,
      )
      if (parsed.data.executorType === "provider") {
        await createProviderTaskNotifications(
          task.rows[0].id,
          parsed.data.executorId,
          client,
        )
      }
      await client.query("COMMIT")
      res.status(201).json({ id: task.rows[0].id })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.patch(
  "/api/operation/tasks/:id",
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = operationTaskSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) {
      throw new ApiError(400, "Confira os dados obrigatórios da tarefa.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const currentTask = await client.query(
        `SELECT id, executor_tipo,
                executor_administrador_id::text AS administrator_id,
                executor_prestador_id::text AS provider_id
         FROM tarefas_operacao
         WHERE id = $1 AND created_by_user_id = $2
         FOR UPDATE`,
        [id.data, req.user!.userId],
      )
      if (!currentTask.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
      const currentExecutor = currentTask.rows[0]
      const executorUnchanged =
        currentExecutor.executor_tipo === parsed.data.executorType &&
        (parsed.data.executorType === "administrator"
          ? currentExecutor.administrator_id === parsed.data.executorId
          : currentExecutor.provider_id === parsed.data.executorId)

      await requirePropertyAccess(
        req.user!.userId,
        parsed.data.propertyId,
        client,
      )
      await requireTaskExecutor(
        req.user!.userId,
        parsed.data.executorType,
        parsed.data.executorId,
        client,
        executorUnchanged,
      )
      await client.query(
        `UPDATE tarefas_operacao
         SET imovel_id = $2, nome = $3, observacao = $4,
             dt_inicio = $5, dt_fim = $6, executor_tipo = $7,
             executor_administrador_id = $8, executor_prestador_id = $9
         WHERE id = $1 AND created_by_user_id = $10`,
        [
          id.data,
          parsed.data.propertyId,
          parsed.data.name,
          parsed.data.observation,
          parsed.data.startAt || null,
          parsed.data.endAt || null,
          parsed.data.executorType,
          parsed.data.executorType === "administrator"
            ? parsed.data.executorId
            : null,
          parsed.data.executorType === "provider"
            ? parsed.data.executorId
            : null,
          req.user!.userId,
        ],
      )
      await syncTaskChecklists(
        id.data,
        req.user!.userId,
        parsed.data.checklistIds,
        client,
      )
      await client.query("COMMIT")
      res.status(204).end()
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.patch(
  "/api/operation/tasks/:id/observation",
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = providerObservationSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) {
      throw new ApiError(400, "A observação deve ter no máximo 5.000 caracteres.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id, t.status
         FROM tarefas_operacao t
         WHERE t.id = $1 AND t.created_by_user_id = $2
           AND EXISTS (
             SELECT 1 FROM proprietarios_adm_imoveis pai
             JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
             WHERE pai.imoveis_id = t.imovel_id AND u.id = $2
               AND u.tipo_pessoa = 'proprietario_adm'
           )
         FOR UPDATE`,
        [id.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")
      if (task.rows[0].status === "iniciar") {
        throw new ApiError(
          409,
          "A observação compartilhada fica disponível após o início da tarefa.",
        )
      }

      await client.query(
        `UPDATE tarefas_operacao
         SET observacao_prestador = $2
         WHERE id = $1`,
        [id.data, parsed.data.observation],
      )
      await client.query("COMMIT")
      res.status(204).end()
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/operation/tasks/:taskId/images/:imageId",
  asyncRoute(async (req, res) => {
    const taskId = positiveId.safeParse(req.params.taskId)
    const imageId = positiveId.safeParse(req.params.imageId)
    if (!taskId.success || !imageId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }
    const result = await pool.query(
      `SELECT image.image_data, image.image_mime_type
       FROM tarefas_operacao_imagens image
       JOIN tarefas_operacao t ON t.id = image.tarefa_id
       WHERE t.id = $1 AND image.id = $2 AND t.created_by_user_id = $3
         AND EXISTS (
           SELECT 1 FROM proprietarios_adm_imoveis pai
           JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
           WHERE pai.imoveis_id = t.imovel_id AND u.id = $3
             AND u.tipo_pessoa = 'proprietario_adm'
         )`,
      [taskId.data, imageId.data, req.user!.userId],
    )
    const image = result.rows[0]
    if (
      !image?.image_data ||
      !["image/jpeg", "image/png", "image/webp"].includes(image.image_mime_type)
    ) {
      throw new ApiError(404, "Imagem não encontrada.")
    }
    res.setHeader("Cache-Control", "private, no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.type(image.image_mime_type).send(image.image_data)
  }),
)

app.patch(
  "/api/operation/tasks/:id/status",
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    const parsed = operationTaskStatusSchema.safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) throw new ApiError(400, "Status de tarefa inválido.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id
         FROM tarefas_operacao t
         WHERE t.id = $1 AND t.created_by_user_id = $2
           AND EXISTS (
             SELECT 1 FROM proprietarios_adm_imoveis pai
             JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
             WHERE pai.imoveis_id = t.imovel_id AND u.id = $2
               AND u.tipo_pessoa = 'proprietario_adm'
           )
         FOR UPDATE`,
        [id.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")

      await client.query(
        `UPDATE tarefas_operacao SET status = $2 WHERE id = $1`,
        [id.data, parsed.data.status],
      )
      await client.query("COMMIT")
      res.status(204).end()
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.patch(
  "/api/operation/tasks/:taskId/checklist-items/:itemId",
  asyncRoute(async (req, res) => {
    const taskId = positiveId.safeParse(req.params.taskId)
    const itemId = positiveId.safeParse(req.params.itemId)
    const parsed = z.object({ completed: z.boolean() }).safeParse(req.body)
    if (!taskId.success || !itemId.success) {
      throw new ApiError(400, "Identificador inválido.")
    }
    if (!parsed.success) throw new ApiError(400, "Estado do item inválido.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id
         FROM tarefas_operacao t
         JOIN tarefas_operacao_checklists tc ON tc.tarefa_id = t.id
         JOIN tarefas_operacao_checklist_items ci
           ON ci.tarefa_checklist_id = tc.id AND ci.id = $2
         JOIN proprietarios_adm_imoveis pai ON pai.imoveis_id = t.imovel_id
         JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
         WHERE t.id = $1 AND t.created_by_user_id = $3
           AND u.id = $3 AND u.tipo_pessoa = 'proprietario_adm'
         FOR UPDATE OF t`,
        [taskId.data, itemId.data, req.user!.userId],
      )
      if (!task.rowCount) {
        throw new ApiError(404, "Item de checklist não encontrado.")
      }

      await client.query(
        `UPDATE tarefas_operacao_checklist_items
         SET concluido = $2 WHERE id = $1`,
        [itemId.data, parsed.data.completed],
      )
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
    res.status(204).end()
  }),
)

app.delete(
  "/api/operation/tasks/:id",
  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")
      const task = await client.query(
        `SELECT t.id
         FROM tarefas_operacao t
         WHERE t.id = $1 AND t.created_by_user_id = $2
           AND EXISTS (
             SELECT 1 FROM proprietarios_adm_imoveis pai
             JOIN usuarios u ON u.pessoa_id = pai.proprietarios_adm_id
             WHERE pai.imoveis_id = t.imovel_id AND u.id = $2
               AND u.tipo_pessoa = 'proprietario_adm'
           )
         FOR UPDATE`,
        [id.data, req.user!.userId],
      )
      if (!task.rowCount) throw new ApiError(404, "Tarefa não encontrada.")

      await client.query("DELETE FROM tarefas_operacao WHERE id = $1", [
        id.data,
      ])
      await client.query("COMMIT")
      res.status(204).end()
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.get(
  "/api/tasks",

  asyncRoute(async (req, res) => {
    const result = await pool.query(
      `SELECT 'checklist:' || c.id::text AS id, c.titulo AS title,
              'inspection'::text AS category, NULL::timestamptz AS due_at,
              c.status, 'Checklist'::text AS property_name,
              'checklist'::text AS source,
              lower(c.status) IN ('concluido', 'concluída', 'concluida', 'completed') AS done
       FROM checklists c
       WHERE c.tipo = 'personalizado' AND c.created_by_user_id = $1
       ORDER BY due_at NULLS LAST, id`,
      [req.user!.userId],
    )

    res.json({ tasks: result.rows })
  }),
)

app.patch(
  "/api/tasks/:id",
  asyncRoute(async (req, res) => {
    const rawId = req.params.id
    if (typeof rawId !== "string" || !rawId.startsWith("checklist:")) {
      throw new ApiError(404, "Checklist não encontrado.")
    }
    const id = positiveId.safeParse(rawId.slice("checklist:".length))
    const parsed = z.object({ completed: z.boolean() }).safeParse(req.body)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")
    if (!parsed.success) throw new ApiError(400, "Estado do checklist inválido.")

    const result = await pool.query(
      `UPDATE checklists SET status = $2
       WHERE id = $1 AND tipo = 'personalizado'
         AND created_by_user_id = $3
       RETURNING id`,
      [id.data, parsed.data.completed ? "concluido" : "pendente", req.user!.userId],
    )
    if (!result.rowCount) {
      throw new ApiError(404, "Checklist não encontrado.")
    }
    res.status(204).end()
  }),
)

app.get(
  "/api/checklists",

  asyncRoute(async (req, res) => {
    const [checklists, templates] = await Promise.all([
      pool.query(
        `SELECT c.id::text AS id, c.titulo AS title, c.status,
                c.modelo_padrao_id::text AS source_template_id,
                coalesce((
                  SELECT json_agg(json_build_object(
                    'id', ci.id::text, 'title', ci.titulo,
                    'description', ci.descricao, 'rule', ci.regra
                  ) ORDER BY ci.posicao, ci.id)
                  FROM checklist_items ci WHERE ci.checklist_id = c.id
                ), '[]'::json) AS items
         FROM checklists c
         WHERE c.tipo = 'personalizado' AND c.created_by_user_id = $1
         ORDER BY c.id DESC`,
        [req.user!.userId],
      ),
      pool.query(
        `SELECT c.id::text AS id, c.titulo AS title, c.status, c.descricao AS description,
              c.tipo AS type,
              coalesce((
                SELECT json_agg(json_build_object(
                  'id', ci.id::text, 'title', ci.titulo,
                  'description', ci.descricao, 'rule', ci.regra
                ) ORDER BY ci.posicao, ci.id)
                FROM checklist_items ci WHERE ci.checklist_id = c.id
              ), '[]'::json) AS items
       FROM checklists c
       WHERE c.tipo = 'padrao'
       ORDER BY c.id DESC`,
      ),
    ])

    res.json({ checklists: checklists.rows, templates: templates.rows })
  }),
)

app.post(
  "/api/checklists",

  asyncRoute(async (req, res) => {
    const parsed = checklistSchema.safeParse(req.body)

    if (!parsed.success) {
      throw new ApiError(400, "Confira os dados do checklist.")
    }

    const client = await pool.connect()

    try {
      await client.query("BEGIN")

      const checklist = await client.query(
        `INSERT INTO checklists (titulo, status, tipo, created_by_user_id)
         VALUES ($1, 'pendente', 'personalizado', $2)
         RETURNING id`,

        [parsed.data.title, req.user!.userId],
      )

      for (const [position, title] of parsed.data.items.entries()) {
        await client.query(
          "INSERT INTO checklist_items (checklist_id, titulo, posicao) VALUES ($1, $2, $3)",

          [checklist.rows[0].id, title, position],
        )
      }

      await client.query("COMMIT")

      res.status(201).json({ id: String(checklist.rows[0].id) })
    } catch (error) {
      await client.query("ROLLBACK")

      throw error
    } finally {
      client.release()
    }
  }),
)

app.post(
  "/api/checklists/:templateId/subscribe",

  asyncRoute(async (req, res) => {
    const templateId = positiveId.safeParse(req.params.templateId)
    if (!templateId.success) {
      throw new ApiError(400, "Identificador de checklist inválido.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const template = await client.query(
        `SELECT id, titulo FROM checklists
         WHERE id = $1 AND tipo = 'padrao'
         FOR SHARE`,
        [templateId.data],
      )
      if (!template.rowCount) {
        throw new ApiError(404, "Checklist padrão não encontrado.")
      }

      const existing = await client.query(
        `SELECT id FROM checklists
         WHERE created_by_user_id = $1 AND modelo_padrao_id = $2
         LIMIT 1`,
        [req.user!.userId, templateId.data],
      )
      if (existing.rowCount) {
        throw new ApiError(409, "Este checklist já está na sua lista.")
      }

      const checklist = await client.query(
        `INSERT INTO checklists
           (titulo, status, tipo, created_by_user_id, modelo_padrao_id)
         VALUES ($1, 'pendente', 'personalizado', $2, $3)
         ON CONFLICT (created_by_user_id, modelo_padrao_id)
           WHERE modelo_padrao_id IS NOT NULL
         DO NOTHING
         RETURNING id`,
        [template.rows[0].titulo, req.user!.userId, templateId.data],
      )
      if (!checklist.rowCount) {
        throw new ApiError(409, "Este checklist já está na sua lista.")
      }

      await client.query(
        `INSERT INTO checklist_items (checklist_id, titulo, posicao, descricao, regra)
         SELECT $1, titulo, posicao, descricao, regra
         FROM checklist_items
         WHERE checklist_id = $2
         ORDER BY posicao, id`,
        [checklist.rows[0].id, templateId.data],
      )

      await client.query("COMMIT")
      res.status(201).json({ id: String(checklist.rows[0].id) })
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.patch(
  "/api/checklists/:id",

  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const parsed = checklistSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new ApiError(400, "Confira os dados do checklist.")
    }

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const checklist = await client.query(
        `UPDATE checklists
         SET titulo = $1
         WHERE id = $2 AND tipo = 'personalizado'
           AND created_by_user_id = $3
         RETURNING id`,
        [parsed.data.title, id.data, req.user!.userId],
      )
      if (!checklist.rowCount) {
        throw new ApiError(404, "Checklist não encontrado na sua lista.")
      }

      await client.query(
        "DELETE FROM checklist_items WHERE checklist_id = $1",
        [id.data],
      )
      for (const [position, title] of parsed.data.items.entries()) {
        await client.query(
          `INSERT INTO checklist_items (checklist_id, titulo, posicao)
           VALUES ($1, $2, $3)`,
          [id.data, title, position],
        )
      }

      await client.query("COMMIT")
      res.status(204).end()
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.delete(
  "/api/checklists/:id",

  asyncRoute(async (req, res) => {
    const id = positiveId.safeParse(req.params.id)
    if (!id.success) throw new ApiError(400, "Identificador inválido.")

    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const checklist = await client.query(
        `SELECT id FROM checklists
         WHERE id = $1 AND tipo = 'personalizado'
           AND created_by_user_id = $2
         FOR UPDATE`,
        [id.data, req.user!.userId],
      )
      if (!checklist.rowCount) {
        throw new ApiError(404, "Checklist não encontrado na sua lista.")
      }

      await client.query(
        "DELETE FROM checklist_items WHERE checklist_id = $1",
        [id.data],
      )
      await client.query("DELETE FROM checklists WHERE id = $1", [id.data])

      await client.query("COMMIT")
      res.status(204).end()
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }),
)

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof z.ZodError) {
    return res.status(400).json({
      error: "Dados inválidos.",

      details: err.issues.map((issue) => issue.message),
    })
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message })
  }

  const requestError = err as { type?: string }
  if (requestError.type === "entity.too.large") {
    return res.status(413).json({
      error: "A solicitação é muito grande. A imagem deve ter no máximo 5 MB.",
    })
  }

  const dbError = err as { code?: string }

  if (dbError.code === "23505") {
    return res.status(409).json({ error: "Este cadastro já existe." })
  }

  console.error("Erro não tratado na API:", err)

  res.status(500).json({ error: "Erro interno ao processar a solicitação." })
})

type PersonKind = "administrator" | "proxy" | "provider"

let server: ReturnType<typeof app.listen> | undefined

async function start() {
  try {
    const client = await pool.connect()

    try {
      await client.query("SELECT 1")
    } finally {
      client.release()
    }

    console.log("Conexão com PostgreSQL estabelecida.")
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)

    console.error(`Falha ao conectar ao PostgreSQL: ${message}`)

    await pool.end()

    process.exitCode = 1

    return
  }

  server = app.listen(port, "0.0.0.0", () => {
    console.log(`API GesLocPlus disponível na porta ${port}.`)
  })

  server.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EADDRINUSE") {
      console.error(
        `Não foi possível iniciar a API: a porta ${port} já está em uso. Verifique se outra instância já está rodando.`,
      )
    } else {
      console.error(`Falha ao iniciar a API:`, error.message)
    }

    void pool.end()

    process.exitCode = 1
  })
}

async function shutdown() {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((error) => (error ? reject(error) : resolve()))
    })
  }

  await pool.end()
}

process.on("SIGINT", () => void shutdown())

process.on("SIGTERM", () => void shutdown())

void start()
