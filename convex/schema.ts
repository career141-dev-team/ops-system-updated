import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * The Ops database (15, Part D2 Foundation).
 *
 * Its own deployment and its own database, never the TA System's. Nothing that
 * belongs to the TA System is stored here: openings, candidates, placements and
 * interviews are read through the API and kept by TA, so there is one copy of
 * each fact in the company, not two that disagree.
 *
 * The field names match `src/data/types.ts` exactly, so the JSON store the
 * screens and tests run on and this backend are the same shape (2 Nov).
 */

export const timerState = v.union(
  v.literal("running"),
  v.literal("warned"),
  v.literal("fired"),
  v.literal("done"),
  v.literal("cancelled"),
);

export const taskKind = v.union(
  v.literal("approve"),
  v.literal("call"),
  v.literal("record"),
  v.literal("decide"),
  v.literal("remind"),
  v.literal("escalation"),
  v.literal("check"),
);

export const messageChannel = v.union(
  v.literal("email"),
  v.literal("whatsapp"),
  v.literal("group_post"),
  v.literal("internal"),
);

export const messageState = v.union(
  v.literal("draft"),
  v.literal("approved"),
  v.literal("queued"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("blocked"),
);

export default defineSchema({
  /** The people who work in Ops. Provisioned from sign-in, never typed twice. */
  opsMembers: defineTable({
    name: v.string(),
    email: v.string(),
    role: v.union(
      v.literal("ops_owner"),
      v.literal("ops_lead"),
      v.literal("admin"),
      v.literal("accounts"),
      v.literal("director_ops"),
      v.literal("marketing"),
      v.literal("director_ro"),
      v.literal("ta_lead_ro"),
    ),
    active: v.boolean(),
    /** The same person in the TA System, matched by email. */
    taUserId: v.union(v.string(), v.null()),
    /** Extra shared or external mailboxes this Ops person tracks in Inbox (14 Dec, Phase 3). */
    trackedMailboxes: v.optional(v.array(v.string())),
    /** Signature color key assigned to this Ops person (31 Dec 2026). */
    color: v.optional(v.union(v.string(), v.null())),
  })
    .index("by_email", ["email"])
    .index("by_role", ["role"]),

  /** Every number and switch. Nothing that matters is buried in the code. */
  /**
   * The wording of what we send, so the ops lead can change a chase email
   * without waiting for a release (15, Phase 1 step 25).
   */
  /** The file registry (15, Phase 1 step 23). The bytes live in R2, not here. */
  opsFiles: defineTable({
    kind: v.string(),
    key: v.string(),
    name: v.string(),
    size: v.number(),
    mime: v.string(),
    sha256: v.string(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    madeFrom: v.union(v.string(), v.null()),
    uploadedBy: v.union(v.string(), v.null()),
    uploadedAt: v.number(),
  })
    .index("by_subject", ["subjectType", "subjectId"])
    .index("by_uploaded", ["uploadedAt"]),

  /** Calls a person made (15, Phase 1 step 24). No telephony: this is a record. */
  opsCalls: defineTable({
    taskId: v.union(v.string(), v.null()),
    to: v.string(),
    toName: v.string(),
    purpose: v.string(),
    spokeTo: v.string(),
    outcome: v.string(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    by: v.string(),
    at: v.number(),
  }).index("by_at", ["at"]),

  /** How bad it is today, measured before we changed anything (step 0). */
  opsBaseline: defineTable({
    measure: v.string(),
    period: v.string(),
    value: v.number(),
    note: v.string(),
    by: v.string(),
    at: v.number(),
  }).index("by_measure", ["measure"]),

  /** Every call to the TA System, so "is the window open" has an answer. */
  opsTaCalls: defineTable({
    direction: v.string(),
    path: v.string(),
    ok: v.boolean(),
    status: v.union(v.number(), v.null()),
    ms: v.number(),
    note: v.union(v.string(), v.null()),
    at: v.number(),
  }).index("by_at", ["at"]),

  /** Writes waiting to reach the TA System, with the key that makes a repeat safe. */
  opsOutbox: defineTable({
    path: v.string(),
    body: v.any(),
    idempotencyKey: v.string(),
    state: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed")),
    attempts: v.number(),
    lastError: v.union(v.string(), v.null()),
    nextTryAt: v.union(v.number(), v.null()),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    createdAt: v.number(),
    sentAt: v.union(v.number(), v.null()),
  })
    .index("by_state", ["state"])
    .index("by_key", ["idempotencyKey"]),

  /** What the TA System told us, in order, each one kept once (Part E3). */
  opsEvents: defineTable({
    taEventId: v.string(),
    type: v.string(),
    data: v.any(),
    receivedAt: v.number(),
    handledAt: v.union(v.number(), v.null()),
    attempts: v.number(),
    lastError: v.union(v.string(), v.null()),
    note: v.string(),
  })
    .index("by_taEventId", ["taEventId"])
    .index("by_received", ["receivedAt"]),

  /** Leads: the front door (15, Phase 2). */
  opsLeads: defineTable({
    company: v.string(),
    nameKey: v.string(),
    contactName: v.string(),
    contactEmail: v.string(),
    contactPhone: v.string(),
    source: v.string(),
    industry: v.string(),
    website: v.string(),
    notes: v.string(),
    industryFlagged: v.boolean(),
    industryBecause: v.union(v.string(), v.null()),
    industryConfirmedBy: v.union(v.string(), v.null()),
    state: v.string(),
    reason: v.union(v.string(), v.null()),
    doNotInvite: v.boolean(),
    openEarlyBy: v.optional(v.union(v.string(), v.null())),
    openEarlyAt: v.optional(v.union(v.number(), v.null())),
    openEarlyReason: v.optional(v.union(v.string(), v.null())),
    clientTaId: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdBy: v.union(v.string(), v.null()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_nameKey", ["nameKey"])
    .index("by_state", ["state"])
    .index("by_created", ["createdAt"]),

  /** Meetings with a client: the intro call and the requirement meeting. */
  opsMeetings: defineTable({
    // 26 Nov: the Nov 25 ops meeting: the position, JD and salary scale talked about.
    positionId: v.optional(v.string()),
    jd: v.optional(v.string()),
    salaryScale: v.optional(v.string()),
    leadId: v.string(),
    kind: v.string(),
    at: v.number(),
    state: v.string(),
    taLeadId: v.string(),
    rebookCount: v.number(),
    brief: v.string(),
    role: v.string(),
    packageSaid: v.string(),
    reason: v.union(v.string(), v.null()),
    bookedBy: v.string(),
    heldAt: v.union(v.number(), v.null()),
    alsoRequirement: v.optional(v.boolean()),
    lengthMin: v.optional(v.number()),
    organiserId: v.optional(v.string()),
    attendees: v.optional(v.array(v.object({ name: v.string(), email: v.string() }))),
    joinUrl: v.optional(v.union(v.string(), v.null())),
    graphEventId: v.optional(v.union(v.string(), v.null())),
    teamsProblem: v.optional(v.union(v.string(), v.null())),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_lead", ["leadId"])
    .index("by_at", ["at"]),

  /** The client agreement, one per client, versioned (15, Phase 2). */
  /** A company we work for (15, Phase 2 step 19). */
  opsClients: defineTable({
    // 26 Nov: the Nov 25 ops meeting: local or international client.
    clientType: v.optional(v.union(v.literal("local"), v.literal("international"))),
    leadId: v.union(v.string(), v.null()),
    taClientId: v.union(v.string(), v.null()),
    name: v.string(),
    nameKey: v.string(),
    stage: v.string(),
    billingName: v.string(),
    billingEmail: v.string(),
    billingAddress: v.string(),
    groupName: v.string(),
    industry: v.optional(v.string()),
    countries: v.optional(v.array(v.string())),
    shortCodes: v.optional(v.array(v.string())),
    logoFileId: v.optional(v.union(v.string(), v.null())),
    cardColor: v.optional(v.union(v.string(), v.null())),
    contacts: v.optional(v.array(v.object({ name: v.string(), email: v.string(), phone: v.string(), role: v.string(), designation: v.optional(v.string()), linkedinUrl: v.optional(v.string()) }))),
    notes: v.string(),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_nameKey", ["nameKey"])
    .index("by_stage", ["stage"])
    .index("by_created", ["createdAt"]),

  /** One round of CVs sent to a client (15, Phase 4). */
  opsClientSets: defineTable({
    taRoundId: v.string(),
    openingTaId: v.string(),
    setNumber: v.number(),
    clientId: v.union(v.string(), v.null()),
    clientTaId: v.string(),
    name: v.string(),
    role: v.string(),
    state: v.string(),
    candidates: v.any(),
    sourceMailId: v.optional(v.union(v.string(), v.null())),
    setVersion: v.optional(v.number()),
    sentByTa: v.optional(v.union(v.string(), v.null())),
    approvedByMail: v.optional(v.union(v.string(), v.null())),
    approvedAtMail: v.optional(v.union(v.number(), v.null())),
    approvalStatus: v.optional(v.union(v.literal("approved"), v.literal("partial_pending"), v.literal("waiting"), v.literal("not_approved"))),
    mailWarnings: v.optional(v.array(v.string())),
    trackerRow: v.optional(v.any()),
    dueAt: v.union(v.number(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    sentMessageId: v.union(v.string(), v.null()),
    sentTo: v.array(v.string()),
    receivedAt: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_round", ["taRoundId"])
    .index("by_state", ["state"])
    .index("by_created", ["createdAt"]),

  /** A position held because the client went quiet (15, Phase 4). */
  opsHolds: defineTable({
    openingTaId: v.string(),
    setId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    state: v.string(),
    reason: v.string(),
    liftedReason: v.union(v.string(), v.null()),
    noticeMessageId: v.union(v.string(), v.null()),
    proposedAt: v.number(),
    heldAt: v.union(v.number(), v.null()),
    liftedAt: v.union(v.number(), v.null()),
    reviewAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_opening", ["openingTaId"])
    .index("by_state", ["state"])
    .index("by_created", ["createdAt"]),

  /** What the client said they want (15, Phase 3). */
  opsRequirements: defineTable({
    leadId: v.string(),
    clientId: v.union(v.string(), v.null()),
    clientTaId: v.string(),
    meetingId: v.union(v.string(), v.null()),
    version: v.number(),
    fields: v.any(),
    practical: v.boolean(),
    reason: v.union(v.string(), v.null()),
    inviteBackAt: v.union(v.number(), v.null()),
    openedAt: v.union(v.number(), v.null()),
    // 14 Dec (P2 — A4): actual job order receipt date; older rows have none.
    receivedAt: v.optional(v.union(v.number(), v.null())),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_lead", ["leadId"])
    .index("by_created", ["createdAt"]),

  /** Our side of an opening in the TA System (15, Phase 3). */
  opsPositions: defineTable({
    // 26 Nov: the Nov 25 ops meeting: main and backup ops per position, a priority, and the salary the client named.
    backupOwnerId: v.optional(v.string()),
    // 1 Dec: a position may have several backups; the field above stays the first of them.
    backupOwnerIds: v.optional(v.array(v.string())),
    priority: v.optional(v.union(v.literal("P1"), v.literal("P2"), v.literal("P3"), v.literal("P4"), v.literal("P5"))),
    salaryMonthly: v.optional(v.number()),
    salaryCurrency: v.optional(v.string()),
    // 30 Nov: rows carried over from the old capacity planner (Mongo): where each came from, so a second run adds nothing, and its remarks.
    sourceRef: v.optional(v.string()),
    importNote: v.optional(v.string()),
    // 14 Dec (P2 — A4/A7): order receipt date & per-order outcome; older rows have none.
    receivedAt: v.optional(v.union(v.number(), v.null())),
    orderOutcome: v.optional(
      v.union(v.literal("open"), v.literal("impractical"), v.literal("paused"), v.literal("activated")),
    ),
    boardStage: v.optional(v.union(v.string(), v.null())),
    boardStageAt: v.optional(v.union(v.number(), v.null())),
    impracticalReason: v.optional(v.union(v.string(), v.null())),
    impracticalAt: v.optional(v.union(v.number(), v.null())),
    revisitAt: v.optional(v.union(v.number(), v.null())),
    requirementId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    clientTaId: v.string(),
    openingTaId: v.union(v.string(), v.null()),
    title: v.string(),
    stage: v.string(),
    primaryTaId: v.union(v.string(), v.null()),
    hundredPercentDay: v.union(v.string(), v.null()),
    taStatus: v.union(v.string(), v.null()),
    jdApprovedAt: v.union(v.number(), v.null()),
    linkedInUrl: v.union(v.string(), v.null()),
    linkedInPostedAt: v.union(v.number(), v.null()),
    depthStage: v.union(v.string(), v.null()),
    shortlistedTotal: v.union(v.number(), v.null()),
    pendingCount: v.union(v.number(), v.null()),
    depthCheckedAt: v.union(v.number(), v.null()),
    handedOverAt: v.number(),
    closedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    contacts: v.optional(v.array(v.object({ name: v.string(), email: v.string(), phone: v.string(), role: v.string(), designation: v.optional(v.string()), linkedinUrl: v.optional(v.string()) }))),
    team: v.optional(v.array(v.object({ taId: v.string(), addedBy: v.string(), addedAt: v.number() }))),
    testimonials: v.optional(v.array(v.object({ applicationTaId: v.string(), name: v.string(), askedAt: v.optional(v.number()), askedHow: v.optional(v.string()), askedBy: v.optional(v.string()), channel: v.optional(v.string()), text: v.optional(v.string()), receivedAt: v.optional(v.number()), receivedBy: v.optional(v.string()) }))),
    hiddenTaCandidateIds: v.optional(v.array(v.string())),
    candidateOverrides: v.optional(
      v.array(
        v.object({
          applicationTaId: v.string(),
          email: v.optional(v.string()),
          phone: v.optional(v.string()),
          linkedinUrl: v.optional(v.string()),
          age: v.optional(v.string()),
          notice: v.optional(v.string()),
          currentCompany: v.optional(v.string()),
          currentDesignation: v.optional(v.string()),
          currentRemuneration: v.optional(v.string()),
          expectedRemuneration: v.optional(v.string()),
          nationality: v.optional(v.string()),
          notes: v.optional(v.string()),
          updatedAt: v.number(),
          updatedBy: v.string(),
        }),
      ),
    ),
    manualCandidates: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          email: v.string(),
          phone: v.string(),
          note: v.string(),
          cvFileId: v.union(v.string(), v.null()),
          addedBy: v.string(),
          at: v.number(),
        }),
      ),
    ),
    strategies: v.optional(
      v.array(v.object({ id: v.string(), text: v.string(), ownerId: v.string(), at: v.number() })),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_opening", ["openingTaId"])
    .index("by_stage", ["stage"])
    .index("by_created", ["createdAt"]),

  /** One week's Talent Pulse (15, Phase 3 steps 14 and 15). */
  opsTalentPulse: defineTable({
    weekOf: v.string(),
    state: v.string(),
    lines: v.any(),
    postedAt: v.union(v.number(), v.null()),
    postedBy: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_week", ["weekOf"])
    .index("by_created", ["createdAt"]),

  /** One run of the AI layer (15, Phase 9 step 1). */
  opsAiRuns: defineTable({
    task: v.string(),
    provider: v.string(),
    model: v.union(v.string(), v.null()),
    read: v.array(v.string()),
    proposed: v.any(),
    outcome: v.union(v.string(), v.null()),
    kept: v.any(),
    ok: v.boolean(),
    because: v.union(v.string(), v.null()),
    tokensIn: v.number(),
    tokensOut: v.number(),
    cost: v.number(),
    ms: v.number(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    by: v.string(),
    at: v.number(),
  })
    .index("by_at", ["at"])
    .index("by_task", ["task"]),

  /** The desk assistant's thread, one row a line (8 Nov, docs/31). */
  opsChat: defineTable({
    memberId: v.string(),
    who: v.string(),
    text: v.string(),
    buttons: v.array(v.object({ label: v.string(), action: v.string(), fields: v.record(v.string(), v.string()), shows: v.array(v.object({ label: v.string(), value: v.string(), href: v.string(), field: v.string() })) })),
    state: v.string(),
    actionName: v.union(v.string(), v.null()),
    runId: v.union(v.string(), v.null()),
    at: v.number(),
    thread: v.optional(v.string()),
    ui: v.optional(v.string()),
  })
    .index("by_member", ["memberId", "at"])
    .index("by_at", ["at"]),

  opsChatThreads: defineTable({
    memberId: v.string(),
    name: v.string(),
    at: v.number(),
  }).index("by_member", ["memberId"]),

  /** One paid advert, TopJobs today (15, Phase 3 step 12). */
  opsAds: defineTable({
    channel: v.string(),
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    title: v.string(),
    state: v.string(),
    kind: v.string(),
    cost: v.union(v.number(), v.null()),
    flyerFileId: v.union(v.string(), v.null()),
    applyAlias: v.union(v.string(), v.null()),
    orderMessageId: v.union(v.string(), v.null()),
    requestedAt: v.number(),
    orderedAt: v.union(v.number(), v.null()),
    liveAt: v.union(v.number(), v.null()),
    closesAt: v.union(v.number(), v.null()),
    closedAt: v.union(v.number(), v.null()),
    cvCount: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_opening", ["openingTaId"])
    .index("by_state", ["state"])
    .index("by_created", ["createdAt"]),

  /** One guarantee: ninety days from joining, on a paid fee (15, Phase 7). */
  opsGuarantees: defineTable({
    placementId: v.string(),
    openingTaId: v.string(),
    clientId: v.union(v.string(), v.null()),
    candidateName: v.string(),
    candidatePhone: v.optional(v.union(v.string(), v.null())),
    state: v.string(),
    startsAt: v.number(),
    endsAt: v.number(),
    feePaidAt: v.union(v.number(), v.null()),
    leftAt: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    deadlineAt: v.union(v.number(), v.null()),
    replacedByPlacementId: v.union(v.string(), v.null()),
    refundPct: v.union(v.number(), v.null()),
    refundAmount: v.union(v.number(), v.null()),
    decidedBy: v.union(v.string(), v.null()),
    decidedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_placement", ["placementId"])
    .index("by_opening", ["openingTaId"])
    .index("by_end", ["endsAt"])
    .index("by_created", ["createdAt"]),

  /** The close checklist for one position (15, Phase 7 step 11). */
  opsCloseChecklists: defineTable({
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    trigger: v.string(),
    items: v.any(),
    completedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_opening", ["openingTaId"])
    .index("by_created", ["createdAt"]),

  /** A placement taken from TA, with the agreement's fee rule on it. */
  opsPlacements: defineTable({
    // 26 Nov: the Nov 25 ops meeting: expat fee, payment days, nationality (from the CV, then confirmed), payment details, testimonials.
    expatFeeMonths: v.optional(v.number()),
    paymentDays: v.optional(v.number()),
    nationality: v.optional(v.string()),
    nationalityFromCv: v.optional(v.string()),
    nationalityConfirmedBy: v.optional(v.string()),
    nationalityConfirmedAt: v.optional(v.number()),
    paymentDetails: v.optional(v.object({ offeredSalary: v.number(), receivedAt: v.number(), by: v.string(), note: v.optional(v.string()) })),
    testimonial: v.optional(v.object({ candidate: v.union(v.literal("pending"), v.literal("done")), client: v.union(v.literal("pending"), v.literal("done")), channel: v.optional(v.string()), doneAt: v.optional(v.number()), by: v.optional(v.string()), candidateChannel: v.optional(v.string()), candidateDoneAt: v.optional(v.number()), candidateBy: v.optional(v.string()), clientChannel: v.optional(v.string()), clientDoneAt: v.optional(v.number()), clientBy: v.optional(v.string()) })),
    placementTaId: v.string(),
    applicationTaId: v.string(),
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    candidateName: v.string(),
    candidatePhone: v.optional(v.union(v.string(), v.null())),
    state: v.string(),
    monthlySalary: v.union(v.number(), v.null()),
    basicSalary: v.union(v.number(), v.null()),
    allowances: v.number(),
    package: v.string(),
    currency: v.string(),
    offerLetterFileRef: v.union(v.string(), v.null()),
    joinDate: v.union(v.number(), v.null()),
    joinedAt: v.union(v.number(), v.null()),
    dojHistory: v.any(),
    feeMonths: v.number(),
    feeBasis: v.string(),
    isReplacementOf: v.union(v.string(), v.null()),
    invoiceId: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    noShowChoice: v.union(v.string(), v.null()),
    // 21 Dec: the Ops lead's checklists, follow-ups and joining confirmations (D17-D21); none on older rows.
    offerJoining: v.optional(v.any()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_placement_ta", ["placementTaId"])
    .index("by_opening", ["openingTaId"])
    .index("by_join", ["joinDate"])
    .index("by_created", ["createdAt"]),

  /** One invoice, with its payments on it (15, Phase 6). */
  opsInvoices: defineTable({
    // 26 Nov: the Nov 25 ops meeting: reminders sent, and when the client's details were asked for.
    remindersSent: v.optional(v.number()),
    detailsRequestedAt: v.optional(v.number()),
    number: v.string(),
    kind: v.string(),
    placementId: v.union(v.string(), v.null()),
    about: v.union(v.string(), v.null()),
    hiredStartDate: v.optional(v.union(v.string(), v.null())),
    setId: v.union(v.string(), v.null()),
    againstInvoiceId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    state: v.string(),
    amount: v.number(),
    currency: v.string(),
    lateCharge: v.number(),
    lateMonths: v.number(),
    disputed: v.boolean(),
    disputedReason: v.union(v.string(), v.null()),
    payments: v.any(),
    sentAt: v.union(v.number(), v.null()),
    sentMessageId: v.union(v.string(), v.null()),
    dueAt: v.union(v.number(), v.null()),
    paidAt: v.union(v.number(), v.null()),
    writtenOffAt: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_number", ["number"])
    .index("by_state", ["state"])
    .index("by_due", ["dueAt"])
    .index("by_created", ["createdAt"]),

  /** One interview, the client's side of it (15, Phase 5). */
  opsInterviews: defineTable({
    applicationTaId: v.string(),
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    candidateName: v.string(),
    scheduler: v.string(),
    state: v.string(),
    round: v.number(),
    slots: v.array(v.number()),
    slotAnswers: v.optional(v.array(v.object({ at: v.number(), free: v.boolean() }))),
    slotLoops: v.number(),
    reschedules: v.optional(
      v.array(v.object({ from: v.number(), to: v.number(), by: v.string(), at: v.number(), reason: v.string(), seenAt: v.optional(v.number()) })),
    ),
    at: v.union(v.number(), v.null()),
    format: v.string(),
    interviewers: v.array(v.string()),
    whereOrLink: v.string(),
    interviewTaId: v.union(v.string(), v.null()),
    inviteMessageId: v.union(v.string(), v.null()),
    calendarEventId: v.optional(v.union(v.string(), v.null())),
    calendarOrganiser: v.optional(v.union(v.string(), v.null())),
    calendarLengthMin: v.optional(v.union(v.number(), v.null())),
    bookedAt: v.optional(v.union(v.number(), v.null())),
    bookedBy: v.optional(v.union(v.string(), v.null())),
    attendedAt: v.union(v.number(), v.null()),
    decision: v.union(v.string(), v.null()),
    decisionReason: v.union(v.string(), v.null()),
    decidedAt: v.union(v.number(), v.null()),
    candidateFeedback: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_application", ["applicationTaId"])
    .index("by_opening", ["openingTaId"])
    .index("by_at", ["at"])
    .index("by_created", ["createdAt"]),

  /** A reference check, only when the client asks (15, Phase 5 step 17). */
  opsReferences: defineTable({
    applicationTaId: v.string(),
    openingTaId: v.string(),
    candidateName: v.string(),
    candidatePhone: v.optional(v.union(v.string(), v.null())),
    state: v.string(),
    report: v.union(v.string(), v.null()),
    requestedAt: v.number(),
    reportedAt: v.union(v.number(), v.null()),
    relayMessageId: v.union(v.string(), v.null()),
    decision: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_application", ["applicationTaId"])
    .index("by_created", ["createdAt"]),

  /** One weekly report, kept as it was built (15, Phase 7 step 9). */
  opsReports: defineTable({
    kind: v.string(),
    weekOf: v.string(),
    state: v.string(),
    rows: v.any(),
    note: v.union(v.string(), v.null()),
    builtAt: v.number(),
    approvedBy: v.union(v.string(), v.null()),
    approvedAt: v.union(v.number(), v.null()),
    messageId: v.union(v.string(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_week", ["weekOf"])
    .index("by_created", ["createdAt"]),

  opsEsa: defineTable({
    // 26 Nov: the Nov 25 ops meeting: absent = final.
    mode: v.optional(v.union(v.literal("draft"), v.literal("final"))),
    leadId: v.string(),
    clientTaId: v.union(v.string(), v.null()),
    state: v.string(),
    version: v.number(),
    fields: v.any(),
    draftFileId: v.union(v.string(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    sentMessageId: v.union(v.string(), v.null()),
    chaseStep: v.number(),
    expiresAt: v.union(v.number(), v.null()),
    signedAt: v.union(v.number(), v.null()),
    signedFileId: v.union(v.string(), v.null()),
    countersignedAt: v.union(v.number(), v.null()),
    countersignedFileId: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_lead", ["leadId"])
    .index("by_state", ["state"]),

  opsTemplates: defineTable({
    key: v.string(),
    channel: messageChannel,
    name: v.string(),
    subject: v.string(),
    body: v.string(),
    /** Whether routine notices from this wording may go without a person. */
    approvedForAuto: v.boolean(),
    updatedBy: v.union(v.string(), v.null()),
    updatedAt: v.union(v.number(), v.null()),
  }).index("by_key", ["key"]),

  opsSettings: defineTable({
    key: v.string(),
    value: v.union(v.string(), v.number(), v.boolean()),
    updatedBy: v.union(v.string(), v.null()),
    updatedAt: v.union(v.number(), v.null()),
  }).index("by_key", ["key"]),

  /** Sri Lanka's holidays, so "seven working days" means one thing. */
  opsHolidays: defineTable({
    date: v.string(),
    name: v.string(),
  }).index("by_date", ["date"]),

  /** One row per clock. The reason nobody has to hold a deadline in their head. */
  opsTimers: defineTable({
    kind: v.string(),
    subjectType: v.string(),
    subjectId: v.string(),
    startsAt: v.number(),
    dueAt: v.number(),
    warnAt: v.union(v.number(), v.null()),
    state: timerState,
    firedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    payload: v.record(v.string(), v.string()),
  })
    .index("by_state_due", ["state", "dueAt"])
    .index("by_subject", ["subjectType", "subjectId"])
    .index("by_owner", ["ownerId"]),

  /** The inbox is a view over these. */
  opsTasks: defineTable({
    kind: taskKind,
    followUp: v.optional(v.boolean()),
    leftTodayAt: v.optional(v.union(v.number(), v.null())),
    reviewedBy: v.optional(v.string()),
    reviewedAt: v.optional(v.number()),
    reviewNote: v.optional(v.string()),
    steps: v.optional(v.any()),
    workflowKind: v.optional(v.union(v.literal("schedule_interviews"), v.literal("interview_day"), v.literal("interview_feedback"))),
    eventDate: v.optional(v.union(v.string(), v.null())),
    title: v.string(),
    body: v.string(),
    assigneeId: v.string(),
    dueAt: v.number(),
    state: v.union(v.literal("open"), v.literal("done"), v.literal("dismissed"), v.literal("snoozed")),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    link: v.union(v.string(), v.null()),
    outcome: v.union(v.string(), v.null()),
    doneBy: v.union(v.string(), v.null()),
    doneAt: v.union(v.number(), v.null()),
    createdAt: v.number(),
    // Two-level Ops task assignment & supervision (14 Dec, P1A/P3). Optional: older rows have none.
    createdBy: v.optional(v.union(v.string(), v.null())),
    scope: v.optional(v.union(v.literal("personal"), v.literal("team"))),
    priority: v.optional(v.union(v.literal("P1"), v.literal("P2"), v.literal("P3"), v.literal("P4"), v.literal("P5"))),
    estimatedMinutes: v.optional(v.union(v.number(), v.null())),
    expectedFinishAt: v.optional(v.union(v.number(), v.null())),
    workState: v.optional(
      v.union(v.literal("open"), v.literal("in_progress"), v.literal("waiting"), v.literal("done"), v.literal("cancelled")),
    ),
    waitingOn: v.optional(v.union(v.string(), v.null())),
    nextCheckAt: v.optional(v.union(v.number(), v.null())),
    requiresApproval: v.optional(v.boolean()),
    approvalState: v.optional(
      v.union(v.literal("none"), v.literal("pending"), v.literal("approved"), v.literal("revision_required")),
    ),
    approvedBy: v.optional(v.union(v.string(), v.null())),
    approvedAt: v.optional(v.union(v.number(), v.null())),
    approvalNote: v.optional(v.union(v.string(), v.null())),
    instructions: v.optional(v.union(v.string(), v.null())),
    blockerNote: v.optional(v.union(v.string(), v.null())),
    extensionRequestedDueAt: v.optional(v.union(v.number(), v.null())),
    extensionReason: v.optional(v.union(v.string(), v.null())),
    carriedFromDate: v.optional(v.union(v.string(), v.null())),
    transferredFromId: v.optional(v.union(v.string(), v.null())),
    transferredAt: v.optional(v.union(v.number(), v.null())),
  })
    .index("by_assignee_state", ["assigneeId", "state"])
    .index("by_creator", ["createdBy"])
    .index("by_state_due", ["state", "dueAt"])
    .index("by_subject", ["subjectType", "subjectId"]),

  /** One way out. Nothing reaches a client except through a row here. */
  opsMessages: defineTable({
    channel: messageChannel,
    to: v.array(v.string()),
    /** Email copies and who wrote it by hand (2 Dec). Optional: older rows have neither. */
    cc: v.optional(v.array(v.string())),
    createdBy: v.optional(v.union(v.string(), v.null())),
    /** Deleted from its owner's mail lists (2 Dec). */
    removedAt: v.optional(v.number()),
    subject: v.string(),
    body: v.string(),
    /** Optional HTML body for consolidated CV tables (14 Dec, Phase 5 — T5). */
    htmlBody: v.optional(v.string()),
    templateKey: v.union(v.string(), v.null()),
    state: messageState,
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    approvedBy: v.union(v.string(), v.null()),
    approvedAt: v.union(v.number(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    /** When somebody started sending it (1 Jan 2027); cleared when it is settled, so one draft is never sent twice. */
    sendingAt: v.optional(v.number()),
    /** What the mail server called it when it went; a reply quotes this. */
    providerMessageId: v.union(v.string(), v.null()),
    /** The message this one answers, so a reply lands in their own thread. */
    inReplyToProviderId: v.optional(v.union(v.string(), v.null())),
    /** Why it was blocked or failed, in words a person can act on. */
    note: v.union(v.string(), v.null()),
    /**
     * Always a list, never missing (6 Nov).
     *
     * It was optional, so a message written without it came back from Convex
     * with no field at all, while the TypeScript type says `Id[]` - and the
     * mailbox read `.length` of it. Every screen was fine on the JSON store
     * and /mail was a 500 on the real one. A field the type calls required is
     * required here too.
     */
    attachmentFileIds: v.array(v.string()),
    createdAt: v.number(),
  })
    .index("by_state", ["state"])
    .index("by_subject", ["subjectType", "subjectId"]),

  /** One email that arrived. One way in, as opsMessages is the one way out. */
  opsInbound: defineTable({
    /** Deleted from the mailbox owner's lists (2 Dec). */
    removedAt: v.optional(v.number()),
    channel: v.union(v.literal("email"), v.literal("whatsapp")),
    mailbox: v.string(),
    from: v.string(),
    fromName: v.string(),
    receivedAt: v.number(),
    subject: v.string(),
    body: v.string(),
    providerId: v.string(),
    inReplyTo: v.union(v.string(), v.null()),
    matchedBy: v.union(
      v.literal("reference"),
      v.literal("thread"),
      v.literal("house"),
      v.literal("domain"),
      v.literal("phone"),
      v.literal("manual"),
      v.literal("none"),
    ),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    readState: v.union(v.literal("new"), v.literal("filed"), v.literal("actioned")),
    note: v.string(),
    direction: v.optional(v.union(v.literal("in"), v.literal("out"))),
    to: v.optional(v.array(v.string())),
    attachments: v.optional(v.array(v.string())),
    notEnquiry: v.optional(v.string()),
    setMailMeta: v.optional(v.any()),
    conversationId: v.optional(v.string()),
  })
    .index("by_provider", ["providerId"])
    .index("by_readState", ["readState"])
    .index("by_received", ["receivedAt"]),

  /** Who changed what, before and after, and why. Everything, always. */
  /** Team notes posted in Inbox -> Team news (19 Nov). */
  opsTeamNotes: defineTable({
    authorId: v.string(),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_created", ["createdAt"]),

  /** Career141 internal hiring vacancies (19 Nov). */
  opsVacancies: defineTable({
    // 26 Nov: the Nov 25 ops meeting: where the vacancy came from.
    source: v.optional(v.union(v.literal("scoop"), v.literal("job_post"), v.literal("referral"))),
    sourceDetail: v.optional(v.string()),
    department: v.optional(v.string()),
    dueAt: v.optional(v.union(v.number(), v.null())),
    holdSince: v.optional(v.union(v.number(), v.null())),
    holdBy: v.optional(v.union(v.string(), v.null())),
    title: v.string(),
    places: v.number(),
    filled: v.number(),
    status: v.string(),
    checks: v.array(v.string()),
    ownerId: v.string(),
    postedAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_created", ["createdAt"]),

  /** Applicants to Career141 internal vacancies (19 Nov). */
  opsApplicants: defineTable({
    // 26 Nov: the Nov 25 ops meeting: who called, what they said about pay and availability, why not interested.
    callerId: v.optional(v.string()),
    currentSalary: v.optional(v.string()),
    expectedSalary: v.optional(v.string()),
    availability: v.optional(v.string()),
    notInterestedReason: v.optional(v.string()),
    vacancyId: v.string(),
    name: v.string(),
    source: v.string(),
    phone: v.union(v.string(), v.null()),
    email: v.union(v.string(), v.null()),
    stage: v.string(),
    tries: v.number(),
    interviewRound: v.optional(v.number()),
    detail: v.string(),
    checkResults: v.any(),
    interviewAt: v.union(v.number(), v.null()),
    interviewer: v.union(v.string(), v.null()),
    place: v.union(v.string(), v.null()),
    score: v.union(v.number(), v.null()),
    notes: v.union(v.string(), v.null()),
    salary: v.union(v.string(), v.null()),
    startDate: v.union(v.string(), v.null()),
    rejectReason: v.union(v.string(), v.null()),
    rejectedAtStage: v.optional(v.union(v.string(), v.null())),
    cvFileId: v.union(v.string(), v.null()),
    /** Teams link and Outlook event for an online internal interview (21 Nov). */
    joinUrl: v.optional(v.union(v.string(), v.null())),
    graphEventId: v.optional(v.union(v.string(), v.null())),
    // A Scoop CV (23 Nov): read from the CV, or asked on the call. Rows from before have none.
    nic: v.optional(v.union(v.string(), v.null())),
    targetPosition: v.optional(v.union(v.string(), v.null())),
    packageSaid: v.optional(v.union(v.string(), v.null())),
    laptop: v.optional(v.union(v.string(), v.null())),
    scoopId: v.optional(v.union(v.string(), v.null())),
    repliedAt: v.optional(v.union(v.number(), v.null())),
    rank: v.optional(v.union(v.number(), v.null())),
    callDate: v.optional(v.union(v.number(), v.null())),
    workMode: v.optional(v.union(v.literal("Onsite"), v.literal("Hybrid"), v.literal("Remote"), v.null())),
    age: v.optional(v.union(v.number(), v.null())),
    english: v.optional(v.union(v.string(), v.null())),
    callNotes: v.optional(v.union(v.string(), v.null())),
    followUpAt: v.optional(v.union(v.number(), v.null())),
    interviewStatus: v.optional(
      v.union(
        v.literal("scheduled"),
        v.literal("completed"),
        v.literal("rescheduled"),
        v.literal("not_attended"),
        v.literal("withdrawn"),
        v.literal("cancelled"),
        v.null(),
      ),
    ),
    interviewAttended: v.optional(v.union(v.literal("yes"), v.literal("no"), v.literal("pending"), v.null())),
    roundHistory: v.optional(
      v.array(
        v.object({
          round: v.number(),
          status: v.string(),
          attended: v.union(v.literal("yes"), v.literal("no"), v.literal("pending")),
          interviewAt: v.optional(v.union(v.number(), v.null())),
        }),
      ),
    ),
    interviewNote: v.optional(v.union(v.string(), v.null())),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_vacancy", ["vacancyId"])
    .index("by_created", ["createdAt"]),

  opsAudit: defineTable({
    actorId: v.union(v.string(), v.null()),
    action: v.string(),
    subjectType: v.string(),
    subjectId: v.string(),
    before: v.union(v.string(), v.null()),
    after: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    at: v.number(),
  })
    .index("by_at", ["at"])
    .index("by_subject", ["subjectType", "subjectId"]),

  /** Daily work plans per Ops member and Colombo date (14 Dec, P1A/P3). Kept outside snapshot(). */
  opsDayPlans: defineTable({
    memberId: v.string(),
    date: v.string(),
    revision: v.number(),
    state: v.union(v.literal("draft"), v.literal("submitted"), v.literal("approved"), v.literal("revision_required")),
    items: v.array(
      v.object({
        taskId: v.string(),
        planned: v.boolean(),
        order: v.number(),
        estimatedMinutes: v.union(v.number(), v.null()),
        expectedFinishAt: v.union(v.number(), v.null()),
        remarks: v.string(),
      }),
    ),
    submittedAt: v.union(v.number(), v.null()),
    reviewedBy: v.union(v.string(), v.null()),
    reviewedAt: v.union(v.number(), v.null()),
    approvedAt: v.optional(v.union(v.number(), v.null())),
    reviewComment: v.union(v.string(), v.null()),
    eod: v.union(
      v.object({
        submittedAt: v.number(),
        completedIds: v.array(v.string()),
        pendingIds: v.array(v.string()),
        carriedForwardIds: v.array(v.string()),
        followUpsCompleted: v.number(),
        blockers: v.string(),
        remarks: v.string(),
      }),
      v.null(),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_member_date", ["memberId", "date"])
    .index("by_date", ["date"])
    .index("by_state", ["state"]),

  /** Versioned approval decisions (14 Dec, P1C). Kept outside snapshot(). */
  opsApprovals: defineTable({
    kind: v.union(
      v.literal("day_plan"),
      v.literal("task_execution"),
      v.literal("deadline_extension"),
      v.literal("withdrawal"),
      v.literal("rejection_email"),
      v.literal("submission"),
    ),
    subjectType: v.string(),
    subjectId: v.string(),
    version: v.number(),
    requesterId: v.string(),
    reviewerId: v.union(v.string(), v.null()),
    state: v.union(v.literal("pending"), v.literal("approved"), v.literal("revision_required"), v.literal("rejected")),
    reason: v.union(v.string(), v.null()),
    note: v.union(v.string(), v.null()),
    createdAt: v.number(),
    decidedAt: v.union(v.number(), v.null()),
  })
    .index("by_reviewer_state", ["reviewerId", "state"])
    .index("by_subject", ["subjectType", "subjectId"])
    .index("by_state", ["state"]),

  /** Persistent per-user in-app notifications (14 Dec, P1C/T4). Kept outside snapshot(). */
  opsNotifications: defineTable({
    recipientId: v.string(),
    type: v.string(),
    title: v.string(),
    body: v.string(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    link: v.union(v.string(), v.null()),
    priority: v.union(v.literal("normal"), v.literal("high"), v.literal("urgent")),
    createdAt: v.number(),
    readAt: v.union(v.number(), v.null()),
    dismissedAt: v.union(v.number(), v.null()),
  })
    .index("by_recipient_created", ["recipientId", "createdAt"])
    .index("by_recipient_read", ["recipientId", "readAt"]),

  /** Durable idempotent outbound send claims (14 Dec, P1C — F1 fix). Kept outside snapshot(). */
  opsDispatches: defineTable({
    eventKey: v.string(),
    subjectType: v.string(),
    subjectId: v.string(),
    version: v.number(),
    audience: v.string(),
    messageId: v.union(v.string(), v.null()),
    state: v.union(
      v.literal("draft"),
      v.literal("pending_review"),
      v.literal("approved"),
      v.literal("dispatching"),
      v.literal("sent"),
      v.literal("failed"),
      v.literal("uncertain"),
    ),
    providerMessageId: v.union(v.string(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    receivedAt: v.union(v.number(), v.null()),
    actorId: v.union(v.string(), v.null()),
    error: v.union(v.string(), v.null()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_eventKey", ["eventKey"])
    .index("by_subject", ["subjectType", "subjectId"])
    .index("by_message", ["messageId"]),

  /** Persistent background job queue for WhatsApp AI & heavy async tasks (14 Dec, P1C — T2). Kept outside snapshot(). */
  opsJobs: defineTable({
    kind: v.string(),
    status: v.union(
      v.literal("uploaded"),
      v.literal("processing"),
      v.literal("analysing"),
      v.literal("reconciling"),
      v.literal("completed"),
      v.literal("failed"),
      v.literal("cancelled"),
    ),
    progressDone: v.number(),
    progressTotal: v.number(),
    cancelRequested: v.boolean(),
    payload: v.string(),
    result: v.union(v.string(), v.null()),
    error: v.union(v.string(), v.null()),
    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_creator_created", ["createdBy", "createdAt"])
    .index("by_status", ["status"]),

  /** Upload-only WhatsApp chat exports & AI findings (14 Dec, Phase 4 — P4b). Kept outside snapshot(). */
  opsWhatsappImports: defineTable({
    uploaderId: v.string(),
    chatLabel: v.string(),
    chatKind: v.optional(v.union(v.literal("internal"), v.literal("client"))),
    fileName: v.string(),
    fileHash: v.string(),
    fileKey: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    positionId: v.union(v.string(), v.null()),
    timezone: v.string(),
    messageCount: v.number(),
    senders: v.array(v.string()),
    firstMessageAt: v.union(v.string(), v.null()),
    lastMessageAt: v.union(v.string(), v.null()),
    omittedMediaCount: v.number(),
    parseWarnings: v.array(v.string()),
    status: v.union(
      v.literal("previewed"),
      v.literal("analysing"),
      v.literal("reviewed"),
      v.literal("failed"),
      v.literal("purged"),
    ),
    jobId: v.union(v.string(), v.null()),
    summary: v.union(v.string(), v.null()),
    modelUsed: v.union(v.string(), v.null()),
    chunksTotal: v.number(),
    chunksDone: v.number(),
    findings: v.array(
      v.object({
        id: v.string(),
        category: v.string(),
        title: v.string(),
        proposedAction: v.string(),
        excerpt: v.string(),
        speaker: v.string(),
        localTime: v.string(),
        suggestedOwnerName: v.union(v.string(), v.null()),
        dueDate: v.union(v.string(), v.null()),
        candidateNames: v.optional(v.array(v.string())),
        round: v.optional(v.union(v.number(), v.null())),
        interviewDate: v.optional(v.union(v.string(), v.null())),
        confidence: v.union(v.literal("high"), v.literal("medium"), v.literal("low")),
        uncertainty: v.union(v.string(), v.null()),
        decision: v.union(v.literal("pending"), v.literal("confirmed"), v.literal("dismissed"), v.literal("linked")),
        resultingTaskId: v.union(v.string(), v.null()),
        dismissReason: v.union(v.string(), v.null()),
        fingerprint: v.string(),
      }),
    ),
    retentionUntil: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_uploader_created", ["uploaderId", "createdAt"])
    .index("by_hash", ["fileHash"]),

  /** Immutable archive of consolidated/client CV submissions (14 Dec, Phase 5 — P5). */
  opsSubmissionRevisions: defineTable({
    positionId: v.string(),
    clientId: v.union(v.string(), v.null()),
    revisionNumber: v.number(),
    setIds: v.array(v.string()),
    subject: v.string(),
    to: v.array(v.string()),
    cc: v.array(v.string()),
    htmlSnapshot: v.string(),
    textSnapshot: v.string(),
    rows: v.array(
      v.object({
        applicationTaId: v.string(),
        name: v.string(),
        noticePeriod: v.string(),
        clientSafeNotes: v.string(),
        currentCompany: v.string(),
        currentDesignation: v.string(),
        currentRemuneration: v.string(),
        expectedRemuneration: v.string(),
        cvFileId: v.union(v.string(), v.null()),
        cvSha256: v.union(v.string(), v.null()),
        sourceSetNumber: v.number(),
      }),
    ),
    messageId: v.union(v.string(), v.null()),
    createdBy: v.string(),
    createdAt: v.number(),
  }).index("by_position_created", ["positionId", "createdAt"]),
});
