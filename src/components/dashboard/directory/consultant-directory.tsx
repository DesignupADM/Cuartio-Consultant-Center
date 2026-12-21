"use client"

import { useState, useMemo } from "react"
import Image from "next/image"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Search,
  SearchX,
  Filter,
  Globe,
  Briefcase,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
  Languages,
  RefreshCw,
  AlertCircle,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { useFirestore, usePaginatedCollection } from "@/firebase"
import { collection, query, where, orderBy } from "firebase/firestore"
import { type Consultant } from "./admin-directory"
import { COUNTRIES, formatCountryDisplay } from "@/lib/countries"
import { compareNewestFirst, getRegisteredDate, isRecentDate } from "@/lib/dates"
import {
  DEFAULT_LANGUAGE_OPTIONS,
  DEFAULT_SECTOR_OPTIONS,
} from "@/lib/directory-options"

const getInitials = (firstName?: string, lastName?: string) =>
  `${firstName?.trim().charAt(0) ?? ""}${lastName?.trim().charAt(0) ?? ""}`.toUpperCase() || "?"

export function ConsultantDirectory() {
  const db = useFirestore()

  const [filters, setFilters] = useState({ country: '', sector: '', language: '', minYears: '' })
  const [searchQuery, setSearchQuery] = useState("")
  const [showQuickFilters, setShowQuickFilters] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  const consultantsQuery = useMemo(() => {
    void refreshTrigger
    // Verified consultants, newest registrations first. Free-form fields
    // (sector, language, years) are filtered client-side.
    let q = query(
      collection(db, "consultantProfiles"),
      where("status", "==", "verified"),
      orderBy("createdAt", "desc")
    )
    if (filters.country && filters.country !== 'all') {
      q = query(q, where('country', '==', filters.country))
    }
    return q
  }, [db, filters.country, refreshTrigger])

  const { data: consultants, loading, loadingMore, error, hasMore, loadMore } =
    usePaginatedCollection<Consultant>(consultantsQuery as any, 20)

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
    const sectorNeedle = filters.sector.toLowerCase().trim()
    const languageNeedle = filters.language.toLowerCase().trim()
    const minYears = Number(filters.minYears) || 0

    return orderedConsultants.filter((c) => {
      if (q) {
        const haystack = `${c.firstName} ${c.lastName} ${c.profession} ${c.country} ${c.sector} ${c.bio || ""}`.toLowerCase()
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
      return true
    })
  }, [orderedConsultants, searchQuery, filters])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (searchQuery.trim()) count += 1
    if (filters.country) count += 1
    if (filters.sector) count += 1
    if (filters.language) count += 1
    if (filters.minYears) count += 1
    return count
  }, [filters, searchQuery])

  const resetFilters = () => {
    setSearchQuery("")
    setFilters({ country: '', sector: '', language: '', minYears: '' })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6 pt-2">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-primary font-headline">Expert Network</h1>
          <p className="text-sm text-muted-foreground max-w-lg">
            Discover and collaborate with verified consultants across the globe. Contact details remain private for security.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-4 bg-card/60 backdrop-blur-xs p-2 rounded-2xl border border-border/60 shadow-xs">
          <div className="relative flex-1 group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <Input
              placeholder="Search by name, country, sector, or professional bio..."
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
              Filters
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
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
              <span className="text-[10px] uppercase font-bold text-muted-foreground ml-1.5 tracking-tight">Verified</span>
            </div>
          </div>
        </div>

        {showQuickFilters && (
          <div className="bg-card p-6 rounded-xl border shadow-xs animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Filter className="h-4 w-4 text-primary" />
                Filter Network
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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
            </div>
          </div>
        )}
      </div>

      {error && !loading ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-10 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive/70" />
          <h3 className="mt-3 font-headline text-lg font-semibold text-foreground">Could Not Load Consultants</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {error.message || "A network or permissions error occurred while loading the network."}
          </p>
          <Button variant="outline" className="mt-4" onClick={() => setRefreshTrigger(prev => prev + 1)}>
            <RefreshCw className="mr-2 h-4 w-4" /> Try Again
          </Button>
        </div>
      ) : loading && (!consultants || consultants.length === 0) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={`skeleton-${i}`} className="rounded-2xl border border-border/60 bg-card/40 p-6 space-y-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      ) : !loading && filteredConsultants.length === 0 ? (
        <div className="rounded-2xl border border-border/60 bg-card/40 shadow-xl backdrop-blur-md">
          <EmptyState
            icon={SearchX}
            title="No Consultants Found"
            description="No verified profiles match your current search or filters. Try adjusting your criteria."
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredConsultants.map((consultant, index) => {
            const registeredAt = getRegisteredDate(consultant)
            const isNew = isRecentDate(registeredAt)
            return (
              <div
                key={consultant.id}
                className="bg-card p-6 rounded-2xl border border-border/60 shadow-xs hover:shadow-md transition-all duration-300 flex flex-col gap-4 animate-in fade-in fill-mode-both"
                style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
              >
                <div className="flex items-center gap-4">
                  <div className="relative h-12 w-12 rounded-xl bg-linear-to-br from-primary/20 via-primary/5 to-accent/25 flex items-center justify-center overflow-hidden shrink-0 border border-primary/10 shadow-xs">
                    <span className="absolute inset-0 flex items-center justify-center font-headline text-sm font-black text-primary">
                      {getInitials(consultant.firstName, consultant.lastName)}
                    </span>
                    {consultant.avatarUrl && (
                      <Image
                        src={consultant.avatarUrl}
                        alt={`${consultant.firstName} ${consultant.lastName}`}
                        width={48}
                        height={48}
                        className="absolute inset-0 h-full w-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none"
                        }}
                      />
                    )}
                  </div>
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="font-bold text-base text-foreground truncate">
                        {consultant.firstName} {consultant.lastName}
                      </span>
                      {isNew && (
                        <span className="inline-flex shrink-0 items-center rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-primary">
                          New
                        </span>
                      )}
                    </span>
                    <span className="font-medium text-[13px] text-foreground/80 truncate">{consultant.profession || "Consultant"}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary" className="bg-muted/50 font-normal text-[11px] px-2">{consultant.sector || "General"}</Badge>
                  <div className="flex items-center gap-1.5 px-2 bg-muted/30 rounded-full border border-border/40 text-[11px] font-medium text-muted-foreground">
                    <Globe className="h-3 w-3" />
                    {consultant.country ? formatCountryDisplay(consultant.country) : "Global"}
                  </div>
                  <div className="flex items-center gap-1.5 px-2 bg-muted/30 rounded-full border border-border/40 text-[11px] font-medium text-muted-foreground">
                    <Briefcase className="h-3 w-3" />
                    {Number.isFinite(consultant.years) ? `${consultant.years}y Exp` : "—"}
                  </div>
                  {consultant.language && (
                    <div className="flex items-center gap-1.5 px-2 bg-muted/30 rounded-full border border-border/40 text-[11px] font-medium text-muted-foreground">
                      <Languages className="h-3 w-3" />
                      {consultant.language}
                    </div>
                  )}
                </div>
                {consultant.bio && (
                  <p className="text-sm text-foreground/70 italic line-clamp-3 leading-relaxed opacity-80 pt-2 border-t border-border/30">
                    &quot;{consultant.bio}&quot;
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center mt-6">
          <Button
            variant="outline"
            onClick={loadMore}
            disabled={loadingMore}
            className="w-full sm:w-auto bg-card"
          >
            {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Load More Network
          </Button>
        </div>
      )}
    </div>
  )
}
