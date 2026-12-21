"use client"

import { useState, useMemo, useEffect, useCallback, memo, useRef } from "react"
import Link from "next/link"
import Image from "next/image"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  FileText,
  Search,
  SearchX,
  Download,
  Upload,
  Filter,
  CircleCheck,
  CircleX,
  Mail,
  Phone,
  Globe,
  Briefcase,
  User,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Settings2,
  X,
  MoreHorizontal,
  MessageSquare,
  Loader2,
  Sparkles,
  ExternalLink,
  Trash2,
  RefreshCw,
  AlertCircle,
  Building2,
  Languages,
  Quote,
  Clock3
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
  SheetTrigger
} from "@/components/ui/sheet"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { COUNTRIES, formatCountryDisplay, COUNTRY_CODE_MAP } from "@/lib/countries"
import { adminCvInsightExtraction, AdminCvInsightExtractionOutput } from "@/ai/flows/admin-cv-insight-extraction"
import { CsvImportDialog } from "./csv-import-dialog"
import { formatDistanceToNow } from "date-fns"
import {
  compareNewestFirst,
  formatDate,
  formatDateTime,
  getRegisteredDate,
  getUpdatedDate,
  isRecentDate,
} from "@/lib/dates"
import {
  normalizeConsultantTimestamps,
  REGISTRATION_DATE_SCHEMA_VERSION,
} from "@/lib/consultant-timestamps"
import {
  DEFAULT_LANGUAGE_OPTIONS,
  DEFAULT_SECTOR_OPTIONS,
} from "@/lib/directory-options"

import { useToast } from "@/hooks/use-toast"
import { Separator } from "@/components/ui/separator"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuItem
} from "@/components/ui/dropdown-menu"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { useFirestore, useAuth, usePaginatedCollection, useCollection, useDoc } from "@/firebase"
import { collection, query, where, doc, updateDoc, writeBatch, getDocs, serverTimestamp, limit, startAfter, orderBy } from "firebase/firestore"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { EmptyState } from "@/components/ui/empty-state"

export type Consultant = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  lastUpdate?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  source?: string;
  country: string;
  state?: string;
  city?: string;
  years: number;
  profession: string;
  professions?: string[];
  sector: string;
  sectors?: string[];
  services?: string[];
  regions?: string[];
  language: string;
  nativeLanguage?: string;
  otherLanguages?: string[];
  bio: string;
  gender?: string;
  genderSelfDescribe?: string;
  dateOfBirth?: string;
  alternativeEmail?: string;
  highestDegree?: string;
  completionYear?: string;
  website?: string;
  skype?: string;
  status: 'verified' | 'pending' | 'rejected';
  step?: string;
  registrationDate?: unknown;
  cvUrl?: string;
  avatarUrl?: string;
  aiInsight?: AdminCvInsightExtractionOutput;
  customAnswers?: Record<string, any>;
}

const STATUS_META: Record<string, { dot: string; chip: string }> = {
  verified: {
    dot: "bg-emerald-500",
    chip: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  pending: {
    dot: "bg-amber-500",
    chip: "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  rejected: {
    dot: "bg-rose-500",
    chip: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  },
}

const getInitials = (firstName?: string, lastName?: string) =>
  `${firstName?.trim().charAt(0) ?? ""}${lastName?.trim().charAt(0) ?? ""}`.toUpperCase() || "?"

type VisibleColumns = {
  phone: boolean
  years: boolean
  sector: boolean
  language: boolean
  registered: boolean
  lastUpdate: boolean
  status: boolean
}

type ConsultantRowProps = {
  consultant: Consultant
  selected: boolean
  visibleColumns: VisibleColumns
  index: number
  onRowClick: (consultant: Consultant) => void
  onToggleSelect: (id: string) => void
  onOpenCV: (consultant: Consultant, e?: React.MouseEvent) => void
}

const ConsultantTableRow = memo(function ConsultantTableRow({
  consultant,
  selected,
  visibleColumns,
  index,
  onRowClick,
  onToggleSelect,
  onOpenCV,
}: ConsultantRowProps) {
  const statusMeta = STATUS_META[consultant.status] ?? {
    dot: "bg-muted-foreground/50",
    chip: "border-border bg-muted/50 text-muted-foreground",
  }
  const lastUpdate = getUpdatedDate(consultant)
  const registeredAt = getRegisteredDate(consultant)
  const isNew = isRecentDate(registeredAt)
  const yearsValid = Number.isFinite(consultant.years) && consultant.years > 0

  return (
    <TableRow
      className={`group cursor-pointer border-b border-border/40 transition-all duration-200 animate-in fade-in fill-mode-both ${
        selected
          ? "bg-primary/[0.05] hover:bg-primary/[0.06] shadow-[inset_3px_0_0_0_var(--color-primary)]"
          : "hover:bg-primary/[0.035]"
      }`}
      style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
      onClick={() => onRowClick(consultant)}
    >
      <TableCell onClick={(e) => e.stopPropagation()} className="pl-6">
        <Checkbox
          checked={selected}
          onCheckedChange={() => onToggleSelect(consultant.id)}
          className="border-muted-foreground/30 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
        />
      </TableCell>
      <TableCell className="py-3.5">
        <div className="flex items-center gap-3.5">
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-primary/15 bg-linear-to-br from-primary/15 via-primary/5 to-accent/25 shadow-xs transition-transform duration-300 group-hover:scale-[1.06]">
            <span className="absolute inset-0 flex items-center justify-center font-headline text-xs font-black tracking-wide text-primary">
              {getInitials(consultant.firstName, consultant.lastName)}
            </span>
            {consultant.avatarUrl && (
              <Image
                src={consultant.avatarUrl}
                alt=""
                width={40}
                height={40}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none"
                }}
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-2">
              <span className="truncate font-headline text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                {consultant.firstName} {consultant.lastName}
              </span>
              {isNew && (
                <span className="inline-flex shrink-0 items-center rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-primary">
                  New
                </span>
              )}
            </span>
            <span className="truncate font-mono text-[11px] text-muted-foreground/80">{consultant.email}</span>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <span className="text-[13px] font-medium text-foreground/85">{consultant.profession || "—"}</span>
      </TableCell>
      {visibleColumns.status && (
        <TableCell>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${statusMeta.chip}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
            {consultant.status || "pending"}
          </span>
        </TableCell>
      )}
      {visibleColumns.sector && (
        <TableCell>
          {consultant.sector ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/60 px-2.5 py-1 text-[11px] font-semibold text-foreground/80">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {consultant.sector}
            </span>
          ) : (
            <span className="text-muted-foreground/40">—</span>
          )}
        </TableCell>
      )}
      <TableCell>
        <div className="flex items-center gap-2">
          <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
          <span className="text-[13px] font-medium text-foreground/85">
            {consultant.country ? formatCountryDisplay(consultant.country) : "—"}
          </span>
        </div>
      </TableCell>
      {visibleColumns.phone && (
        <TableCell>
          {consultant.phone ? (
            <span className="whitespace-nowrap text-[13px] font-medium text-foreground/85">{consultant.phone}</span>
          ) : (
            <span className="text-muted-foreground/40">—</span>
          )}
        </TableCell>
      )}
      {visibleColumns.years && (
        <TableCell className="text-center">
          {yearsValid ? (
            <div className="mx-auto flex w-fit flex-col items-center gap-1.5">
              <span className="text-[13px] font-black leading-none tabular-nums text-foreground">{consultant.years}y</span>
              <span className="block h-[3px] w-12 overflow-hidden rounded-full bg-muted/80">
                <span
                  className="block h-full rounded-full bg-linear-to-r from-primary to-accent"
                  style={{ width: `${Math.min(100, (consultant.years / 30) * 100)}%` }}
                />
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground/40">—</span>
          )}
        </TableCell>
      )}
      {visibleColumns.language && (
        <TableCell>
          {consultant.language ? (
            <span className="text-[13px] font-medium text-foreground/85">{consultant.language}</span>
          ) : (
            <span className="text-muted-foreground/40">—</span>
          )}
        </TableCell>
      )}
      {visibleColumns.registered && (
        <TableCell>
          {registeredAt ? (
            <div className="flex flex-col">
              <span
                className="whitespace-nowrap text-[12px] font-medium tabular-nums text-foreground/85"
                title={formatDateTime(registeredAt)}
              >
                {formatDate(registeredAt)}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {formatDistanceToNow(registeredAt, { addSuffix: true })}
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground/40">—</span>
          )}
        </TableCell>
      )}
      {visibleColumns.lastUpdate && (
        <TableCell>
          {lastUpdate ? (
            <span
              className="whitespace-nowrap text-[11px] font-medium tabular-nums text-muted-foreground"
              title={formatDateTime(lastUpdate)}
            >
              {formatDistanceToNow(lastUpdate, { addSuffix: true })}
            </span>
          ) : (
            <span className="text-muted-foreground/40">—</span>
          )}
        </TableCell>
      )}
      <TableCell className="pr-6 text-right" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          <Button
            size="icon"
            variant="ghost"
            onClick={(e) => onOpenCV(consultant, e)}
            className="h-8 w-8 rounded-full text-muted-foreground transition-all duration-200 hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
            title={consultant.cvUrl ? "Open CV" : "No CV uploaded"}
            disabled={!consultant.cvUrl}
          >
            <FileText className="h-4 w-4" />
          </Button>
          <ChevronRight className="h-4 w-4 text-muted-foreground/30 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>
      </TableCell>
    </TableRow>
  )
})

function LoadingTableRows({ visibleColumns }: { visibleColumns: VisibleColumns }) {
  const cells = [
    { key: "identity", show: true, identity: true },
    { key: "profession", show: true, identity: false },
    { key: "status", show: visibleColumns.status, identity: false },
    { key: "sector", show: visibleColumns.sector, identity: false },
    { key: "region", show: true, identity: false },
    { key: "phone", show: visibleColumns.phone, identity: false },
    { key: "years", show: visibleColumns.years, identity: false },
    { key: "language", show: visibleColumns.language, identity: false },
    { key: "registered", show: visibleColumns.registered, identity: false },
    { key: "lastUpdate", show: visibleColumns.lastUpdate, identity: false },
  ]
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <TableRow key={`skeleton-${i}`} className="border-b border-border/40">
          <TableCell className="pl-6">
            <Skeleton className="h-4 w-4 rounded-[4px]" />
          </TableCell>
          {cells
            .filter((cell) => cell.show)
            .map((cell) => (
              <TableCell key={cell.key}>
                {cell.identity ? (
                  <div className="flex items-center gap-3.5">
                    <Skeleton className="h-10 w-10 rounded-xl" />
                    <div className="space-y-2">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-3 w-56" />
                    </div>
                  </div>
                ) : (
                  <Skeleton className="h-3.5 w-20" />
                )}
              </TableCell>
            ))}
          <TableCell className="pr-6 text-right">
            <Skeleton className="ml-auto h-8 w-12 rounded-full" />
          </TableCell>
        </TableRow>
      ))}
    </>
  )
}

function ProfileSectionHeading({
  icon: Icon,
  eyebrow,
  title,
  step,
  description,
}: {
  icon: LucideIcon
  eyebrow: string
  title: string
  step?: string
  description?: string
}) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary ring-1 ring-primary/10">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary/65">
            {eyebrow}
          </p>
          <h4 className="font-headline text-[19px] font-semibold leading-tight tracking-tight text-foreground">
            {title}
          </h4>
        </div>
        {step && (
          <span className="shrink-0 rounded-full border border-primary/15 bg-primary/[0.06] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-primary/80">
            Step {step}
          </span>
        )}
      </div>
      {description && (
        <p className="mt-2 pl-[58px] text-[13px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  )
}

function ProfileDetailTile({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon
  label: string
  value: string
}) {
  return (
    <div className="min-w-0 bg-card p-4 sm:p-5">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="h-4 w-4 text-primary/75" />
        <span className="text-[10px] font-bold uppercase tracking-[0.14em]">{label}</span>
      </div>
      <p
        className="mt-2.5 truncate text-[15px] font-semibold leading-snug text-foreground"
        title={value}
      >
        {value}
      </p>
    </div>
  )
}

export function AdminDirectory() {
  const db = useFirestore()
  const auth = useAuth()
  const { toast } = useToast()

  const settingsRef = useMemo(() => doc(db, "settings", "global"), [db])
  const { data: settings } = useDoc(settingsRef as any)
  const aiExtractionEnabled = settings?.aiExtraction ?? true

  const [filters, setFilters] = useState({ country: '', sector: '', language: '', minYears: '', status: '' })
  const [advancedFilters, setAdvancedFilters] = useState({ bioKeyword: '', updatedAfter: '' })
  const [isAdvancedFiltersOpen, setIsAdvancedFiltersOpen] = useState(false)
  const [isMessageDialogOpen, setIsMessageDialogOpen] = useState(false)
  const [messageForm, setMessageForm] = useState({ subject: '', body: '' })
  const [isSendingMessage, setIsSendingMessage] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [isNormalizingDates, setIsNormalizingDates] = useState(false)
  const normalizationStartedRef = useRef(false)

  const consultantsQuery = useMemo(() => {
    // refreshTrigger is intentionally in the dependency list: bumping it
    // recreates the query so the paginated fetch resets after bulk mutations.
    void refreshTrigger
    // Newest registrations first. Sector/language/minYears are free-form
    // values and are applied client-side after loading.
    let q = query(
      collection(db, "consultantProfiles"),
      orderBy("createdAt", "desc")
    );
    if (filters.country && filters.country !== 'all') q = query(q, where('country', '==', filters.country));
    if (filters.status && filters.status !== 'all') q = query(q, where('status', '==', filters.status));
    return q;
  }, [db, filters.country, filters.status, refreshTrigger])
  const { data: consultants, loading, loadingMore, error, hasMore, loadMore } = usePaginatedCollection<Consultant>(consultantsQuery as any, 20)

  // One-time repair for legacy profiles whose timestamps were stored as ISO
  // strings or missing, so server-side createdAt ordering includes them.
  useEffect(() => {
    if (normalizationStartedRef.current) return
    normalizationStartedRef.current = true
    const storageKey = "curatio:consultant-timestamp-schema"
    try {
      if (window.localStorage.getItem(storageKey) === String(REGISTRATION_DATE_SCHEMA_VERSION)) return
    } catch {
      // Storage unavailable; run the repair anyway.
    }
    setIsNormalizingDates(true)
    normalizeConsultantTimestamps(db)
      .then(({ updated }) => {
        try {
          window.localStorage.setItem(storageKey, String(REGISTRATION_DATE_SCHEMA_VERSION))
        } catch {
          // Ignore storage failures.
        }
        if (updated > 0) setRefreshTrigger(prev => prev + 1)
      })
      .catch((err) => console.warn("Registration date repair skipped:", err))
      .finally(() => setIsNormalizingDates(false))
  }, [db])

  const [isMigrating, setIsMigrating] = useState(false)

  const handleMigrateCountries = async () => {
    if (!confirm("Run legacy country migration? This will update all profiles with legacy country names to standardized ISO names.")) return;

    setIsMigrating(true)
    try {
      let migratedCount = 0;
      let batch = writeBatch(db);
      let lastDoc = null;
      let hasMore = true;

      while (hasMore) {
        let q = query(collection(db, "consultantProfiles"), limit(1000));
        if (lastDoc) {
          q = query(collection(db, "consultantProfiles"), startAfter(lastDoc), limit(1000));
        }
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
          hasMore = false;
          break;
        }

        for (const docSnap of snapshot.docs) {
          const data = docSnap.data()
          const currentCountry = data.country
          if (currentCountry) {
            const lowerCountry = currentCountry.toLowerCase().trim()
            const mappedName = COUNTRY_CODE_MAP[lowerCountry]
            if (mappedName && currentCountry !== mappedName) {
              batch.update(doc(db, "consultantProfiles", docSnap.id), {
                country: mappedName,
                updatedAt: serverTimestamp()
              });
              migratedCount++;

              if (migratedCount % 400 === 0) {
                await batch.commit();
                batch = writeBatch(db);
              }
            }
          }
        }
        lastDoc = snapshot.docs[snapshot.docs.length - 1];
      }

      if (migratedCount % 400 !== 0 && migratedCount > 0) {
        await batch.commit();
      }

      toast({
        title: "Migration Complete",
        description: `Successfully migrated ${migratedCount} profiles.`,
      })
      if (migratedCount > 0) setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      console.error("Migration failed:", err)
      toast({
        variant: "destructive",
        title: "Migration Failed",
        description: "An error occurred during migration."
      })
    } finally {
      setIsMigrating(false)
    }
  }

  const oppFieldsQuery = useMemo(() => query(collection(db, "opportunityFields")), [db]);
  const { data: oppFields } = useCollection(oppFieldsQuery as any);

  const [searchQuery, setSearchQuery] = useState("")
  const [isInsightLoading, setIsInsightLoading] = useState(false)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [activeConsultant, setActiveConsultant] = useState<Consultant | null>(null)
  const [showQuickFilters, setShowQuickFilters] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])


  const [visibleColumns, setVisibleColumns] = useState<VisibleColumns>({
    phone: false,
    years: true,
    sector: true,
    language: false,
    registered: true,
    lastUpdate: true,
    status: true
  })

  const orderedConsultants = useMemo(
    () =>
      [...(consultants || [])].sort((a, b) =>
        compareNewestFirst(a, b, (x, y) =>
          `${x.firstName || ""} ${x.lastName || ""}`.localeCompare(`${y.firstName || ""} ${y.lastName || ""}`)
        )
      ),
    [consultants]
  )

  const sectorOptions = useMemo(() => {
    const seen = new Map<string, string>()
    const add = (value: unknown) => {
      if (typeof value !== "string") return
      value
        .split(/[,;]+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((part) => {
          const key = part.toLowerCase()
          if (!seen.has(key)) seen.set(key, part)
        })
    }
    DEFAULT_SECTOR_OPTIONS.forEach(add)
    orderedConsultants.forEach((c) => {
      add(c.sector)
      if (Array.isArray(c.sectors)) c.sectors.forEach(add)
    })
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b))
  }, [orderedConsultants])

  const languageOptions = useMemo(() => {
    const seen = new Map<string, string>()
    const add = (value: unknown) => {
      if (typeof value !== "string") return
      value
        .split(/[,;]+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((part) => {
          const key = part.toLowerCase()
          if (!seen.has(key)) seen.set(key, part)
        })
    }
    DEFAULT_LANGUAGE_OPTIONS.forEach(add)
    orderedConsultants.forEach((c) => {
      add(c.language)
      add(c.nativeLanguage)
      if (Array.isArray(c.otherLanguages)) c.otherLanguages.forEach(add)
    })
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b))
  }, [orderedConsultants])

  const filteredConsultants = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    const bioKeyword = advancedFilters.bioKeyword.toLowerCase().trim()
    const sectorNeedle = filters.sector.toLowerCase().trim()
    const languageNeedle = filters.language.toLowerCase().trim()
    const minYears = Number(filters.minYears) || 0
    const updatedAfter = advancedFilters.updatedAfter
      ? new Date(advancedFilters.updatedAfter).getTime()
      : null

    return orderedConsultants.filter(c => {
      if (q) {
        const haystack = `${c.firstName} ${c.lastName} ${c.email || ""} ${c.profession} ${c.country} ${c.sector} ${c.bio || ""}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (sectorNeedle) {
        const sectorText = [c.sector, ...(Array.isArray(c.sectors) ? c.sectors : [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
        if (!sectorText.includes(sectorNeedle)) return false
      }
      if (languageNeedle) {
        const languageText = [
          c.language,
          c.nativeLanguage,
          ...(Array.isArray(c.otherLanguages) ? c.otherLanguages : []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
        if (!languageText.includes(languageNeedle)) return false
      }
      if (minYears > 0 && !(Number(c.years) >= minYears)) return false
      if (bioKeyword && !(c.bio || "").toLowerCase().includes(bioKeyword)) return false
      if (updatedAfter !== null) {
        const updated = getUpdatedDate(c)
        if (!updated || updated.getTime() < updatedAfter) return false
      }
      return true
    })
  }, [orderedConsultants, searchQuery, filters, advancedFilters])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (searchQuery.trim()) count += 1
    if (filters.country) count += 1
    if (filters.sector) count += 1
    if (filters.language) count += 1
    if (filters.minYears) count += 1
    if (filters.status) count += 1
    if (advancedFilters.bioKeyword.trim()) count += 1
    if (advancedFilters.updatedAfter) count += 1
    return count
  }, [filters, advancedFilters, searchQuery])

  const resetFilters = useCallback(() => {
    setFilters({ country: '', sector: '', language: '', minYears: '', status: '' })
    setAdvancedFilters({ bioKeyword: '', updatedAfter: '' })
    setSearchQuery('')
  }, [])

  const handleRepairRegistrationDates = async () => {
    if (isNormalizingDates) return
    setIsNormalizingDates(true)
    try {
      const { scanned, updated } = await normalizeConsultantTimestamps(db)
      try {
        window.localStorage.setItem(
          "curatio:consultant-timestamp-schema",
          String(REGISTRATION_DATE_SCHEMA_VERSION)
        )
      } catch {
        // Ignore storage failures.
      }
      toast({
        title: "Registration Dates Repaired",
        description: `Scanned ${scanned} profiles and updated ${updated}.`,
      })
      if (updated > 0) setRefreshTrigger(prev => prev + 1)
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Date Repair Failed",
        description: err instanceof Error ? err.message : "Could not normalize registration dates.",
      })
    } finally {
      setIsNormalizingDates(false)
    }
  }

  const handleOpenCV = useCallback((consultant: Consultant, e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (consultant.cvUrl) {
      window.open(consultant.cvUrl, '_blank')
    } else {
      toast({
        title: "No CV Uploaded",
        description: "This consultant has not uploaded a CV yet.",
        variant: "destructive"
      })
    }
  }, [toast])

  const handleExport = async () => {
    try {
      toast({ title: "Generating Export", description: "Preparing your CSV on the server..." })

      const currentUser = auth.currentUser
      if (!currentUser) {
        toast({ variant: "destructive", title: "Not Authenticated", description: "Please sign in again to export data." })
        return
      }

      const idToken = await currentUser.getIdToken()
      const response = await fetch("/api/export/consultants", {
        headers: { Authorization: `Bearer ${idToken}` },
      })

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || `Export failed (${response.status})`)
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `curatio_consultants_${new Date().toISOString().split('T')[0]}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      toast({ title: "Export Complete", description: "Your download should begin shortly." })
    } catch (err) {
      console.error("Export failed:", err)
      toast({
        variant: "destructive",
        title: "Export Failed",
        description: err instanceof Error ? err.message : "An error occurred generating the export.",
      })
    }
  }

  const handleRowClick = useCallback((consultant: Consultant) => {
    setActiveConsultant(consultant)
    setIsDetailsOpen(true)
  }, [])

  const handleToggleSelection = useCallback((id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    )
  }, [])

  const handleGenerateInsight = async () => {
    if (!activeConsultant) return
    if (!aiExtractionEnabled) {
      toast({
        variant: "destructive",
        title: "AI Analysis Disabled",
        description: "AI CV extraction is turned off in System Settings.",
      })
      return
    }
    setIsInsightLoading(true)
    try {
      const result = await adminCvInsightExtraction({
        cvUrl: activeConsultant.cvUrl
      })

      const userRef = doc(db, "consultantProfiles", activeConsultant.id)
      await updateDoc(userRef, { aiInsight: result, updatedAt: serverTimestamp() })

      setActiveConsultant((prev) =>
        prev?.id === activeConsultant.id ? { ...prev, aiInsight: result, updatedAt: new Date() } : prev
      )
      toast({ title: "AI Analysis Saved" })
    } catch (error) {
      toast({
        variant: "destructive",
        title: "AI Analysis Error",
        description: "Could not generate AI insights for this consultant's CV."
      })
    } finally {
      setIsInsightLoading(false)
    }
  }

  const toggleAll = () => {
    if (selectedIds.length === filteredConsultants.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredConsultants.map(c => c.id))
    }
  }

  const handleBulkMessage = () => {
    if (selectedIds.length === 0) return;
    setIsMessageDialogOpen(true);
  }

  const handleSendMessageSubmit = async () => {
    if (selectedIds.length === 0) return

    const subject = messageForm.subject.trim()
    const body = messageForm.body.trim()
    if (!subject || !body) {
      toast({
        variant: "destructive",
        title: "Missing Fields",
        description: "A subject line and message body are required."
      })
      return
    }

    setIsSendingMessage(true)
    try {
      const currentUser = auth.currentUser
      if (!currentUser) {
        toast({ variant: "destructive", title: "Not Authenticated", description: "Please sign in again to send messages." })
        return
      }

      const idToken = await currentUser.getIdToken()
      const response = await fetch("/api/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ recipientIds: selectedIds, subject, message: body }),
      })

      const result = await response.json().catch(() => null)
      if (!response.ok) {
        toast({
          variant: "destructive",
          title: "Send Failed",
          description: result?.error || "Could not dispatch the messages."
        })
        return
      }

      const failed = result?.failed ?? 0
      toast({
        title: failed > 0 ? "Messages Partially Sent" : "Messages Sent",
        description:
          failed > 0
            ? `${result.sent} email(s) sent, ${failed} failed. Check the Notification Center for details.`
            : `Delivered to ${result.sent} recipient(s) and logged in the Notification Center.`
      })
      setIsMessageDialogOpen(false)
      setMessageForm({ subject: '', body: '' })
      setSelectedIds([])
    } catch (err) {
      console.error("Bulk message failed:", err)
      toast({ variant: "destructive", title: "Send Failed", description: "Could not dispatch the messages." })
    } finally {
      setIsSendingMessage(false)
    }
  }

  const handleBulkVerify = async () => {
    if (selectedIds.length === 0) return;

    try {
      const chunks = [];
      for (let i = 0; i < selectedIds.length; i += 400) {
        chunks.push(selectedIds.slice(i, i + 400));
      }

      for (const chunk of chunks) {
        const batch = writeBatch(db);
        chunk.forEach(id => {
          const docRef = doc(db, "consultantProfiles", id);
          batch.update(docRef, { status: 'verified', updatedAt: serverTimestamp() });
        });
        await batch.commit();
      }

      toast({
        title: "Bulk Verify Successful",
        description: `Marked ${selectedIds.length} profiles as verified.`
      });
      setSelectedIds([]);
      setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      console.error("Bulk Verify Failed", err);
      toast({ variant: "destructive", title: "Bulk Verify Failed" });
    }
  }

  const handleBulkReject = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Mark the ${selectedIds.length} selected profiles as rejected?`)) {
      return;
    }

    try {
      const chunks = [];
      for (let i = 0; i < selectedIds.length; i += 400) {
        chunks.push(selectedIds.slice(i, i + 400));
      }

      for (const chunk of chunks) {
        const batch = writeBatch(db);
        chunk.forEach(id => {
          batch.update(doc(db, "consultantProfiles", id), { status: 'rejected', updatedAt: serverTimestamp() });
        });
        await batch.commit();
      }

      toast({
        title: "Bulk Reject Successful",
        description: `Marked ${selectedIds.length} profiles as rejected.`
      });
      setSelectedIds([]);
      setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      console.error("Bulk reject failed:", err);
      toast({ variant: "destructive", title: "Bulk Reject Failed" });
    }
  }

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Are you sure you want to permanently delete the ${selectedIds.length} selected consultant profiles? This action cannot be undone.`)) {
      return;
    }

    try {
      const chunks = [];
      for (let i = 0; i < selectedIds.length; i += 400) {
        chunks.push(selectedIds.slice(i, i + 400));
      }

      for (const chunk of chunks) {
        const batch = writeBatch(db);
        chunk.forEach(id => {
          batch.delete(doc(db, "consultantProfiles", id));
        });
        await batch.commit();
      }

      toast({
        title: "Bulk Delete Successful",
        description: `Successfully deleted ${selectedIds.length} consultant profiles.`
      });
      setSelectedIds([]);
      setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      console.error("Bulk delete failed:", err);
      toast({
        variant: "destructive",
        title: "Bulk Delete Failed",
        description: "An error occurred while deleting the profiles."
      });
    }
  }

  const handleVerifyProfile = async (id: string) => {
    const userRef = doc(db, "consultantProfiles", id)
    try {
      await updateDoc(userRef, { status: 'verified', updatedAt: serverTimestamp() })
      toast({
        title: "Profile Verified",
        description: "Consultant status has been updated to verified."
      })
      if (activeConsultant?.id === id) {
        setActiveConsultant(prev => prev ? { ...prev, status: 'verified', updatedAt: new Date() } : null)
      }
      setRefreshTrigger(prev => prev + 1)
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Update Failed",
        description: "Could not verify the profile."
      })
    }
  }

  const handleRejectProfile = async (id: string) => {
    const userRef = doc(db, "consultantProfiles", id)
    try {
      await updateDoc(userRef, { status: 'rejected', updatedAt: serverTimestamp() })
      toast({
        title: "Profile Rejected",
        description: "Consultant status has been updated to rejected."
      })
      if (activeConsultant?.id === id) {
        setActiveConsultant(prev => prev ? { ...prev, status: 'rejected', updatedAt: new Date() } : null)
      }
      setRefreshTrigger(prev => prev + 1)
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Update Failed",
        description: "Could not reject the profile."
      })
    }
  }

  const activeStatusMeta = activeConsultant
    ? (STATUS_META[activeConsultant.status] ?? STATUS_META.pending)
    : STATUS_META.pending
  const activeStatusLabel = activeConsultant?.status
    ? `${activeConsultant.status.charAt(0).toUpperCase()}${activeConsultant.status.slice(1)}`
    : "Pending"
  const activeRegisteredAt = getRegisteredDate(activeConsultant)
  const activeUpdatedAt = getUpdatedDate(activeConsultant)
  const activeHasCustomAnswers = Boolean(
    activeConsultant?.customAnswers && Object.keys(activeConsultant.customAnswers).length > 0
  )
  const activeAnalysisStep = activeHasCustomAnswers ? "04" : "03"

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6 pt-2">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-primary font-headline">Consultant Directory</h1>
          <p className="text-sm text-muted-foreground max-w-lg">
            Manage and analyze your global expert network. View profiles, CV insights, and verification status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {selectedIds.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="default" className="bg-accent text-accent-foreground animate-in fade-in zoom-in-95">
                  <MoreHorizontal className="mr-2 h-4 w-4" />
                  Bulk Actions ({selectedIds.length})
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Batch Operations</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleBulkMessage}>
                  <MessageSquare className="mr-2 h-4 w-4" /> Send Message
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleBulkVerify}>
                  <CircleCheck className="mr-2 h-4 w-4" /> Mark as Verified
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleBulkReject}>
                  <CircleX className="mr-2 h-4 w-4" /> Mark as Rejected
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive" onClick={handleBulkDelete}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete Profiles
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive" onClick={() => setSelectedIds([])}>
                  Clear Selection
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>

          <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}>
            <Upload className="mr-2 h-4 w-4" />
            Import CSV
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Settings2 className="mr-2 h-4 w-4" />
                Actions
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>Admin Actions</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleMigrateCountries} disabled={isMigrating}>
                <Globe className="mr-2 h-4 w-4" /> {isMigrating ? "Migrating..." : "Migrate Countries"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleRepairRegistrationDates} disabled={isNormalizingDates}>
                <RefreshCw className={`mr-2 h-4 w-4 ${isNormalizingDates ? "animate-spin" : ""}`} />
                {isNormalizingDates ? "Repairing Dates..." : "Repair Registration Dates"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Settings2 className="mr-2 h-4 w-4" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Toggle Visibility</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={visibleColumns.status}
                onCheckedChange={(checked) => setVisibleColumns(v => ({...v, status: !!checked}))}
              >
                Status
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={visibleColumns.phone}
                onCheckedChange={(checked) => setVisibleColumns(v => ({...v, phone: !!checked}))}
              >
                Phone Number
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={visibleColumns.years}
                onCheckedChange={(checked) => setVisibleColumns(v => ({...v, years: !!checked}))}
              >
                Experience (Years)
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={visibleColumns.sector}
                onCheckedChange={(checked) => setVisibleColumns(v => ({...v, sector: !!checked}))}
              >
                Sector
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={visibleColumns.language}
                onCheckedChange={(checked) => setVisibleColumns(v => ({...v, language: !!checked}))}
              >
                Primary Language
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={visibleColumns.registered}
                onCheckedChange={(checked) => setVisibleColumns(v => ({...v, registered: !!checked}))}
              >
                Registered Date
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={visibleColumns.lastUpdate}
                onCheckedChange={(checked) => setVisibleColumns(v => ({...v, lastUpdate: !!checked}))}
              >
                Last Updated
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Sheet open={isAdvancedFiltersOpen} onOpenChange={setIsAdvancedFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 relative border-dashed hover:border-primary/50 transition-colors">
                <Filter className="mr-2 h-3.5 w-3.5" />
                Advanced Filters
                {activeFilterCount > 0 && (
                  <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto flex flex-col">
              <SheetHeader>
                <SheetTitle>Advanced Filters</SheetTitle>
              </SheetHeader>
              <div className="flex-1 grid gap-6 px-6 py-6 overflow-y-auto">
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Language & Communication</h3>
                  <div className="space-y-2">
                    <Label>Languages</Label>
                    <Select
                      value={filters.language || "all"}
                      onValueChange={(v) => setFilters(prev => ({ ...prev, language: v === "all" ? "" : v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="All languages" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Languages</SelectItem>
                        {languageOptions.map((language) => (
                          <SelectItem key={language} value={language}>{language}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-4 border-t pt-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Profile Details</h3>
                  <div className="space-y-2">
                    <Label>Keywords in Bio</Label>
                    <Input
                      placeholder="e.g. 'renewable', 'legal', 'policy'..."
                      value={advancedFilters.bioKeyword}
                      onChange={(e) => setAdvancedFilters(prev => ({ ...prev, bioKeyword: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Last Updated After</Label>
                    <Input
                      type="date"
                      value={advancedFilters.updatedAfter}
                      onChange={(e) => setAdvancedFilters(prev => ({ ...prev, updatedAfter: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
              <SheetFooter className="flex flex-col gap-2">
                <Button className="w-full bg-primary" onClick={() => setIsAdvancedFiltersOpen(false)}>
                  Apply Advanced Filters
                </Button>
                <Button
                  variant="ghost"
                  className="w-full text-muted-foreground"
                  onClick={resetFilters}
                >
                  Clear All
                </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-4 bg-card/60 backdrop-blur-xs p-2 rounded-2xl border border-border/60 shadow-xs">
          <div className="relative flex-1 group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <Input
              placeholder="Search by name, country, or professional bio..."
              className="pl-10 bg-transparent border-none focus-visible:ring-0 h-11 text-base placeholder:text-muted-foreground/60 w-full"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 px-2 border-l border-border/50">
            <Button
              variant={showQuickFilters ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowQuickFilters(!showQuickFilters)}
              className="h-9 gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              <Filter className="h-3.5 w-3.5" />
              Quick Filters
              {showQuickFilters ? <ChevronUp className="h-3.5 w-3.5 text-primary" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </Button>
            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-9 gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
            <Separator orientation="vertical" className="h-6 mx-1" />
            <div
              className="px-3 py-1.5 bg-primary/5 rounded-lg border border-primary/10 whitespace-nowrap"
              title={hasMore ? "Matches among loaded profiles. Load more for older registrations." : "Matches among loaded profiles."}
            >
              <span className="text-xs font-bold text-primary">{filteredConsultants.length}{hasMore ? "+" : ""}</span>
              <span className="text-[10px] uppercase font-bold text-muted-foreground ml-1.5 tracking-tight">Loaded</span>
            </div>
          </div>
        </div>

        {showQuickFilters && (
          <div className="bg-card p-6 rounded-xl border shadow-xs animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Filter className="h-4 w-4 text-primary" />
                Core Filter Criteria
              </h3>
              <div className="flex items-center gap-1">
                {activeFilterCount > 0 && (
                  <Button variant="ghost" size="sm" onClick={resetFilters} className="h-8 text-xs text-muted-foreground hover:text-destructive">
                    <X className="mr-1.5 h-3.5 w-3.5" /> Clear All
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => setShowQuickFilters(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Status</Label>
                <Select
                  value={filters.status || "all"}
                  onValueChange={(v) => setFilters(prev => ({...prev, status: v === "all" ? "" : v}))}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="verified">Verified</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Country</Label>
                <Select value={filters.country || "all"} onValueChange={(v) => setFilters(prev => ({...prev, country: v === "all" ? "" : v}))}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="All Countries" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Countries</SelectItem>
                    {COUNTRIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Sector / Area</Label>
                <Select
                  value={filters.sector || "all"}
                  onValueChange={(v) => setFilters(prev => ({...prev, sector: v === "all" ? "" : v}))}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="All Sectors" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Sectors</SelectItem>
                    {sectorOptions.map((sector) => (
                      <SelectItem key={sector} value={sector}>{sector}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Language</Label>
                <Select
                  value={filters.language || "all"}
                  onValueChange={(v) => setFilters(prev => ({...prev, language: v === "all" ? "" : v}))}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="All Languages" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Languages</SelectItem>
                    {languageOptions.map((language) => (
                      <SelectItem key={language} value={language}>{language}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Min. Experience</Label>
                <Select
                  value={filters.minYears || "all"}
                  onValueChange={(v) => setFilters(prev => ({...prev, minYears: v === "all" ? "" : v}))}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="Any" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any</SelectItem>
                    <SelectItem value="5">5+ Years</SelectItem>
                    <SelectItem value="10">10+ Years</SelectItem>
                    <SelectItem value="15">15+ Years</SelectItem>
                    <SelectItem value="20">20+ Years</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                <Button className="w-full h-9 bg-primary/90 hover:bg-primary" onClick={() => setShowQuickFilters(false)}>
                  Apply
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {error && !loading ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-10 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive/70" />
          <h3 className="mt-3 font-headline text-lg font-semibold text-foreground">Could Not Load Consultants</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {error.message || "A network or permissions error occurred while loading the directory."}
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => setRefreshTrigger(prev => prev + 1)}
          >
            <RefreshCw className="mr-2 h-4 w-4" /> Try Again
          </Button>
        </div>
      ) : !loading && filteredConsultants.length === 0 ? (
        <div className="rounded-2xl border border-border/60 bg-card/40 shadow-xl backdrop-blur-md">
          <EmptyState
            icon={SearchX}
            title="No Consultants Found"
            description="No profiles match your current search or filters. Try adjusting your criteria."
            action={
              activeFilterCount > 0 ? (
                <Button variant="outline" onClick={resetFilters}>
                  <X className="mr-2 h-4 w-4" />
                  Clear Filters
                </Button>
              ) : undefined
            }
            className="py-20"
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-border/60 bg-card/40 shadow-xl overflow-hidden backdrop-blur-md">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent border-b border-border/60">
                  <TableHead className="w-[50px] pl-6">
                    <Checkbox
                      checked={selectedIds.length === filteredConsultants.length && filteredConsultants.length > 0}
                      onCheckedChange={toggleAll}
                      className="border-muted-foreground/30 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                    />
                  </TableHead>
                  <TableHead className="w-[300px] font-black text-[11px] uppercase tracking-widest text-muted-foreground py-4">
                    Expert
                  </TableHead>
                  <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Expertise</TableHead>
                  {visibleColumns.status && <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Status</TableHead>}
                  {visibleColumns.sector && <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Sector</TableHead>}
                  <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Region</TableHead>
                  {visibleColumns.phone && <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Phone</TableHead>}
                  {visibleColumns.years && <TableHead className="text-center font-black text-[11px] uppercase tracking-widest text-muted-foreground">Exp.</TableHead>}
                  {visibleColumns.language && <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Language</TableHead>}
                  {visibleColumns.registered && <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Registered</TableHead>}
                  {visibleColumns.lastUpdate && <TableHead className="font-black text-[11px] uppercase tracking-widest text-muted-foreground">Last Updated</TableHead>}
                  <TableHead className="pr-6 text-right font-black text-[11px] uppercase tracking-widest text-muted-foreground">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && (!consultants || consultants.length === 0) ? (
                  <LoadingTableRows visibleColumns={visibleColumns} />
                ) : (
                  filteredConsultants.map((consultant, index) => (
                    <ConsultantTableRow
                      key={consultant.id}
                      consultant={consultant}
                      selected={selectedIds.includes(consultant.id)}
                      visibleColumns={visibleColumns}
                      index={index}
                      onRowClick={handleRowClick}
                      onToggleSelect={handleToggleSelection}
                      onOpenCV={handleOpenCV}
                    />
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {hasMore && (
            <div className="p-4 border-t border-border/50 flex justify-center bg-muted/10">
              <Button
                variant="outline"
                onClick={loadMore}
                disabled={loadingMore}
                className="w-full sm:w-auto bg-primary/10 hover:bg-primary/20"
              >
                {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Load More Consultants
              </Button>
            </div>
          )}
        </div>
      )}

      <Sheet open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-full gap-0 overflow-hidden border-l border-border/70 bg-background p-0 shadow-2xl sm:max-w-[760px]"
        >
          {activeConsultant && (
            <>
              <SheetDescription className="sr-only">
                Profile details and verification actions for {activeConsultant.firstName}{" "}
                {activeConsultant.lastName}.
              </SheetDescription>
              <SheetClose asChild>
                <button
                  type="button"
                  aria-label="Close profile panel"
                  className="absolute right-4 top-4 z-30 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-primary/75 text-white shadow-lg shadow-primary/20 backdrop-blur-md transition-all hover:scale-105 hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X className="h-4 w-4" />
                </button>
              </SheetClose>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="relative">
                  <div className="relative h-40 overflow-hidden bg-primary">
                    <Image
                      src="/consultant-background.png"
                      alt=""
                      fill
                      priority
                      sizes="760px"
                      className="object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-br from-[#0b2540]/85 via-primary/70 to-primary/25" />
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_82%_-10%,rgba(60,221,221,0.4),transparent_52%)]" />
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background/35 to-transparent" />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-4 right-5 select-none font-headline text-[112px] font-black leading-none tracking-tighter text-white/[0.07]"
                    >
                      {getInitials(activeConsultant.firstName, activeConsultant.lastName)}
                    </span>
                    <div className="absolute left-7 top-6 flex items-center gap-2 text-white/90 sm:left-8">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_rgba(60,221,221,0.8)]" />
                      <span className="text-[11px] font-bold uppercase tracking-[0.22em]">
                        Consultant Profile
                      </span>
                    </div>
                  </div>

                  <div className="relative -mt-12 px-7 sm:px-8">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div className="flex min-w-0 flex-1 basis-[340px] items-end gap-4">
                        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-white/60 bg-card shadow-xl ring-4 ring-background">
                          {activeConsultant.avatarUrl ? (
                            <Image
                              src={activeConsultant.avatarUrl}
                              alt={`${activeConsultant.firstName} ${activeConsultant.lastName}`}
                              width={96}
                              height={96}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/15 via-card to-accent/25 font-headline text-2xl font-black tracking-wide text-primary">
                              {getInitials(activeConsultant.firstName, activeConsultant.lastName)}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 pb-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <SheetTitle
                              className="line-clamp-2 min-w-0 font-headline text-[26px] font-bold leading-tight tracking-tight text-foreground sm:text-[28px]"
                              title={`${activeConsultant.firstName} ${activeConsultant.lastName}`}
                            >
                              {activeConsultant.firstName} {activeConsultant.lastName}
                            </SheetTitle>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${activeStatusMeta.chip}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${activeStatusMeta.dot}`} />
                              {activeStatusLabel}
                            </span>
                          </div>
                          <p
                            className="mt-1 truncate text-base font-medium text-foreground/70"
                            title={activeConsultant.profession || "Consultant"}
                          >
                            {activeConsultant.profession || "Consultant"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pb-1 sm:justify-end">
                        {activeConsultant.status !== "verified" && (
                          <Button
                            size="sm"
                            onClick={() => handleVerifyProfile(activeConsultant.id)}
                            className="h-10 rounded-xl bg-emerald-600 px-5 text-sm text-white shadow-sm hover:bg-emerald-700"
                          >
                            <CircleCheck className="mr-2 h-4 w-4" /> Verify Profile
                          </Button>
                        )}
                        {activeConsultant.status !== "rejected" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRejectProfile(activeConsultant.id)}
                            className="h-10 rounded-xl border-destructive/25 bg-card/60 text-sm text-destructive hover:bg-destructive/10 hover:text-destructive"
                          >
                            <CircleX className="mr-2 h-4 w-4" /> Reject
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-8 px-7 pb-10 pt-7 sm:px-8">
                  <section>
                    <ProfileSectionHeading
                      icon={User}
                      eyebrow="At a glance"
                      title="Profile Snapshot"
                      step="01"
                      description="Contact details, expertise and registration timeline in one scan."
                    />
                    <div className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <a
                          href={activeConsultant.email ? `mailto:${activeConsultant.email}` : undefined}
                          className="group flex min-w-0 items-center gap-3.5 rounded-2xl border border-border/60 bg-card p-4 shadow-xs transition-all hover:border-primary/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary ring-1 ring-primary/10 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            <Mail className="h-[18px] w-[18px]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                              Email
                            </p>
                            <p
                              className="mt-0.5 truncate text-[15px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary"
                              title={activeConsultant.email || undefined}
                            >
                              {activeConsultant.email || "—"}
                            </p>
                          </div>
                        </a>

                        <a
                          href={activeConsultant.phone ? `tel:${activeConsultant.phone}` : undefined}
                          className="group flex min-w-0 items-center gap-3.5 rounded-2xl border border-border/60 bg-card p-4 shadow-xs transition-all hover:border-primary/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary ring-1 ring-primary/10 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            <Phone className="h-[18px] w-[18px]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                              Phone
                            </p>
                            <p
                              className="mt-0.5 truncate text-[15px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary"
                              title={activeConsultant.phone || undefined}
                            >
                              {activeConsultant.phone || "—"}
                            </p>
                          </div>
                        </a>
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-border/60 bg-border/50 shadow-xs">
                        <div className="grid grid-cols-2 gap-px sm:grid-cols-4">
                          <ProfileDetailTile
                            icon={Briefcase}
                            label="Experience"
                            value={
                              Number.isFinite(activeConsultant.years)
                                ? `${activeConsultant.years} ${activeConsultant.years === 1 ? "year" : "years"}`
                                : "—"
                            }
                          />
                          <ProfileDetailTile
                            icon={Building2}
                            label="Sector"
                            value={activeConsultant.sector || "—"}
                          />
                          <ProfileDetailTile
                            icon={Languages}
                            label="Language"
                            value={activeConsultant.language || "—"}
                          />
                          <ProfileDetailTile
                            icon={Globe}
                            label="Country"
                            value={
                              activeConsultant.country
                                ? formatCountryDisplay(activeConsultant.country)
                                : "—"
                            }
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-border/60 bg-muted/25 px-4 py-3 text-xs text-muted-foreground">
                          <span
                            className="inline-flex items-center gap-2"
                            title={formatDateTime(activeRegisteredAt)}
                          >
                            <CalendarDays className="h-4 w-4 text-primary/75" />
                            Registered{" "}
                            <span className="font-semibold text-foreground/85">
                              {formatDate(activeRegisteredAt)}
                            </span>
                          </span>
                          <span
                            className="inline-flex items-center gap-2"
                            title={formatDateTime(activeUpdatedAt)}
                          >
                            <Clock3 className="h-4 w-4 text-primary/75" />
                            Updated{" "}
                            <span className="font-semibold text-foreground/85">
                              {formatDate(activeUpdatedAt)}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section>
                    <ProfileSectionHeading
                      icon={Quote}
                      eyebrow="In their words"
                      title="Professional Bio"
                      step="02"
                      description="How the consultant presents their experience and focus."
                    />
                    <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-card p-5 pl-7 shadow-xs sm:p-6 sm:pl-7">
                      <span className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-primary via-primary/60 to-accent" />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-5 right-5 select-none font-serif text-[96px] leading-none text-primary/[0.07]"
                      >
                        &ldquo;
                      </span>
                      <p
                        className={`relative line-clamp-5 text-[15px] leading-7 ${
                          activeConsultant.bio ? "text-foreground/90" : "italic text-muted-foreground"
                        }`}
                        title={activeConsultant.bio || undefined}
                      >
                        {activeConsultant.bio
                          ? `\u201c${activeConsultant.bio}\u201d`
                          : "No bio provided."}
                      </p>
                    </div>
                  </section>

                  {activeHasCustomAnswers && activeConsultant.customAnswers && (
                    <section>
                      <ProfileSectionHeading
                        icon={MessageSquare}
                        eyebrow="Application details"
                        title="Project Application Data"
                        step="03"
                        description="Additional questions answered as part of the application."
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        {Object.entries(activeConsultant.customAnswers).map(([key, val]) => {
                          const fieldDef = oppFields?.find((f: any) => f.id === key);
                          const label = fieldDef ? fieldDef.label : key;
                          const value = String(val);
                          return (
                            <div
                              key={key}
                              className={`rounded-2xl border border-border/60 bg-card p-5 shadow-xs ${
                                value.length > 80 ? "sm:col-span-2" : ""
                              }`}
                            >
                              <p
                                className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-primary/65"
                                title={label}
                              >
                                {label}
                              </p>
                              <p
                                className="mt-2 line-clamp-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground/90"
                                title={value}
                              >
                                {value}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    </section>
                  )}

                  <section>
                    <div className="relative overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/[0.055] via-card to-accent/[0.08] shadow-xs">
                      <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-accent/15 blur-3xl" />
                      <div className="relative flex items-center justify-between gap-3 border-b border-primary/10 px-6 py-5">
                        <div className="flex items-center gap-3.5">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20">
                            <Sparkles className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary/65">
                              Step {activeAnalysisStep} · Curatio Intelligence
                            </p>
                            <h4 className="font-headline text-[19px] font-semibold leading-tight text-foreground">
                              AI Profile Analysis
                            </h4>
                          </div>
                        </div>
                        {isInsightLoading ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary/80">
                            <Loader2 className="h-4 w-4 animate-spin" /> Analyzing
                          </span>
                        ) : activeConsultant.aiInsight ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-background/60 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-primary/80">
                            <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Ready
                          </span>
                        ) : null}
                      </div>

                      {isInsightLoading ? (
                        <div className="relative space-y-3 p-6">
                          <Skeleton className="h-16 w-full rounded-xl bg-primary/[0.07]" />
                          <div className="flex gap-2">
                            <Skeleton className="h-6 w-20 rounded-lg bg-primary/[0.07]" />
                            <Skeleton className="h-6 w-24 rounded-lg bg-primary/[0.07]" />
                            <Skeleton className="h-6 w-16 rounded-lg bg-primary/[0.07]" />
                          </div>
                          <Skeleton className="h-3 w-5/6 bg-primary/[0.07]" />
                          <Skeleton className="h-3 w-4/6 bg-primary/[0.07]" />
                        </div>
                      ) : activeConsultant.aiInsight ? (
                        <div className="relative space-y-6 p-6">
                          <div className="rounded-xl border border-primary/10 bg-background/70 p-5 shadow-2xs">
                            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-primary/65">
                              Executive Summary
                            </p>
                            <p
                              className="line-clamp-5 text-[15px] leading-7 text-foreground/90"
                              title={activeConsultant.aiInsight.summary}
                            >
                              {activeConsultant.aiInsight.summary}
                            </p>
                          </div>

                          <div className="space-y-3">
                            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-primary/65">
                              Top Skills
                              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/10 px-1 text-[9px] font-bold tracking-normal text-primary">
                                {(activeConsultant.aiInsight.skills || []).length}
                              </span>
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {(activeConsultant.aiInsight.skills || []).map((s: string, i: number) => (
                                <Badge
                                  key={i}
                                  variant="outline"
                                  title={s}
                                  className="h-auto max-w-full truncate rounded-lg border-primary/15 bg-background/70 px-3 py-1 text-xs font-semibold text-primary/90 transition-colors hover:bg-primary/10"
                                >
                                  {s}
                                </Badge>
                              ))}
                            </div>
                          </div>

                          {(activeConsultant.aiInsight.qualifications || []).length > 0 && (
                            <div className="space-y-3">
                              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary/65">
                                Qualifications
                              </p>
                              <ul className="grid gap-2.5">
                                {(activeConsultant.aiInsight.qualifications || []).map((q: string, i: number) => (
                                  <li
                                    key={i}
                                    className="flex items-start gap-3 rounded-xl border border-border/50 bg-background/55 px-4 py-3 text-sm leading-relaxed text-foreground/90"
                                  >
                                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/50" />
                                    <span className="line-clamp-2 min-w-0 break-words" title={q}>
                                      {q}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="relative flex flex-col items-center px-6 py-9 text-center">
                          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                            <Sparkles className="h-5 w-5" />
                          </span>
                          <h5 className="mt-3 font-headline text-lg font-semibold text-foreground">
                            {aiExtractionEnabled ? "No Insights Yet" : "AI Analysis Disabled"}
                          </h5>
                          <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                            {aiExtractionEnabled
                              ? "Generate an AI profile analysis from this consultant's CV to surface key strengths and qualifications."
                              : "AI CV extraction has been turned off by an administrator in System Settings."}
                          </p>
                          {aiExtractionEnabled && (
                            <Button
                              onClick={handleGenerateInsight}
                              disabled={!activeConsultant.cvUrl || isInsightLoading}
                              className="mt-4 h-10 rounded-xl bg-primary px-5 shadow-sm shadow-primary/20 hover:bg-primary/90"
                              size="sm"
                            >
                              <Sparkles className="mr-2 h-4 w-4" /> Generate AI Profile Analysis
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>

              <SheetFooter className="shrink-0 gap-3 border-t border-border/60 bg-card/95 px-7 py-4 backdrop-blur-md sm:px-8">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-xs text-muted-foreground">
                    Reviewed the preview? Continue to the full record.
                  </p>
                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.16em] text-primary/60">
                    Next step
                  </span>
                </div>
                <Button
                  asChild
                  className="h-11 w-full rounded-xl bg-primary text-sm shadow-sm shadow-primary/20 hover:bg-primary/90"
                >
                  <Link href={`/dashboard/directory/${activeConsultant.id}`}>
                    <ExternalLink className="mr-2 h-4 w-4" />
                    View Full Profile
                  </Link>
                </Button>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    onClick={() => handleOpenCV(activeConsultant)}
                    className="h-10 w-full rounded-xl border-border/70 bg-background/70 text-sm"
                    variant="outline"
                    disabled={!activeConsultant.cvUrl}
                  >
                    <FileText className="mr-2 h-4 w-4" />
                    {activeConsultant.cvUrl ? "Open CV PDF" : "No CV"}
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="h-10 w-full rounded-xl border-border/70 bg-background/70 text-sm"
                  >
                    <a href={`mailto:${activeConsultant.email}`}>
                      <Mail className="mr-2 h-4 w-4" /> Email
                    </a>
                  </Button>
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={isMessageDialogOpen} onOpenChange={setIsMessageDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Send Message</DialogTitle>
            <DialogDescription>
              Send an email notification to {selectedIds.length} selected consultant{selectedIds.length === 1 ? "" : "s"}.
              The send is logged in the Notification Center.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Subject Line</Label>
              <Input
                placeholder="Enter email subject"
                value={messageForm.subject}
                onChange={e => setMessageForm(prev => ({...prev, subject: e.target.value}))}
              />
            </div>
            <div className="space-y-2">
              <Label>Message Body</Label>
              <Textarea
                placeholder="Type your message here..."
                className="min-h-[120px]"
                value={messageForm.body}
                onChange={e => setMessageForm(prev => ({...prev, body: e.target.value}))}
              />
            </div>
          </div>

          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setIsMessageDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleSendMessageSubmit}
              disabled={isSendingMessage || !messageForm.subject.trim() || !messageForm.body.trim()}
            >
              {isSendingMessage ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending...
                </>
              ) : (
                `Send to ${selectedIds.length} Consultant${selectedIds.length === 1 ? "" : "s"}`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CsvImportDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
        onImportComplete={() => setRefreshTrigger(prev => prev + 1)}
      />
    </div>
  )
}
