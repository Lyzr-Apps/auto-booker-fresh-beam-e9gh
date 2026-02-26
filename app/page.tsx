'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import parseLLMJson from '@/lib/jsonParser'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  FiCalendar,
  FiMessageSquare,
  FiList,
  FiSettings,
  FiSend,
  FiClock,
  FiUsers,
  FiVideo,
  FiPlus,
  FiTrash2,
  FiCheck,
  FiX,
  FiChevronRight,
  FiAlertCircle,
  FiRefreshCw,
  FiExternalLink,
  FiLoader,
  FiActivity,
  FiChevronDown,
  FiChevronUp,
} from 'react-icons/fi'

// --- Constants ---
const AGENT_ID = '69a0199bd52d80a5e9a6f8ad'
const AGENT_NAME = 'Calendar Scheduling Agent'

const HOURS = Array.from({ length: 13 }, (_, i) => i + 7)

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Kolkata',
  'Australia/Sydney',
  'Pacific/Auckland',
]

// --- Types ---
interface SlotItem {
  date: string
  start_time: string
  end_time: string
}

interface EventItem {
  title: string
  date: string
  start_time: string
  end_time: string
  attendees?: string[]
  meet_link?: string
  status?: string
}

interface AgentData {
  message?: string
  suggested_slots?: SlotItem[]
  event_details?: EventItem | null
  action_taken?: string
  events_list?: EventItem[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  text: string
  agentData?: AgentData
  timestamp: string
}

interface SettingsData {
  workingDays: Record<string, boolean>
  workStart: string
  workEnd: string
  meetingDuration: number
  bufferTime: number
  timezone: string
  autoMeetLink: boolean
}

type TabId = 'dashboard' | 'chat' | 'meetings' | 'settings'

// --- Sample Data ---
const SAMPLE_EVENTS: EventItem[] = [
  {
    title: 'Team Standup',
    date: '2026-02-26',
    start_time: '9:00 AM',
    end_time: '9:30 AM',
    attendees: ['alice@company.com', 'bob@company.com'],
    meet_link: 'https://meet.google.com/abc-defg-hij',
    status: 'confirmed',
  },
  {
    title: 'Product Review',
    date: '2026-02-26',
    start_time: '11:00 AM',
    end_time: '12:00 PM',
    attendees: ['carol@company.com', 'dave@company.com'],
    meet_link: 'https://meet.google.com/klm-nopq-rst',
    status: 'confirmed',
  },
  {
    title: 'Design Sync',
    date: '2026-02-26',
    start_time: '2:00 PM',
    end_time: '2:45 PM',
    attendees: ['eve@company.com'],
    meet_link: 'https://meet.google.com/uvw-xyza-bcd',
    status: 'confirmed',
  },
  {
    title: 'Sprint Planning',
    date: '2026-02-27',
    start_time: '10:00 AM',
    end_time: '11:30 AM',
    attendees: ['alice@company.com', 'bob@company.com', 'carol@company.com'],
    meet_link: 'https://meet.google.com/efg-hijk-lmn',
    status: 'confirmed',
  },
  {
    title: 'Client Call - Acme Corp',
    date: '2026-02-28',
    start_time: '3:00 PM',
    end_time: '4:00 PM',
    attendees: ['john@acme.com', 'sales@company.com'],
    meet_link: 'https://meet.google.com/opq-rstu-vwx',
    status: 'confirmed',
  },
]

const SAMPLE_CHAT: ChatMessage[] = [
  {
    id: 's1',
    role: 'user',
    text: 'Find me a slot for a 30-minute call with alex@company.com tomorrow',
    timestamp: '10:15 AM',
  },
  {
    id: 's2',
    role: 'agent',
    text: '',
    agentData: {
      message: 'I found 3 available slots for a 30-minute call with alex@company.com tomorrow.',
      suggested_slots: [
        { date: '2026-02-27', start_time: '10:00 AM', end_time: '10:30 AM' },
        { date: '2026-02-27', start_time: '2:00 PM', end_time: '2:30 PM' },
        { date: '2026-02-27', start_time: '4:00 PM', end_time: '4:30 PM' },
      ],
      action_taken: 'found_slots',
      events_list: [],
    },
    timestamp: '10:16 AM',
  },
  {
    id: 's3',
    role: 'user',
    text: 'Book the 2:00 PM slot please',
    timestamp: '10:17 AM',
  },
  {
    id: 's4',
    role: 'agent',
    text: '',
    agentData: {
      message: 'Done! I have booked your meeting with alex@company.com.',
      event_details: {
        title: 'Call with Alex',
        date: '2026-02-27',
        start_time: '2:00 PM',
        end_time: '2:30 PM',
        attendees: ['alex@company.com'],
        meet_link: 'https://meet.google.com/xyz-abcd-efg',
        status: 'confirmed',
      },
      action_taken: 'created_event',
      events_list: [],
    },
    timestamp: '10:18 AM',
  },
]

// --- Default Settings ---
const DEFAULT_SETTINGS: SettingsData = {
  workingDays: {
    Monday: true,
    Tuesday: true,
    Wednesday: true,
    Thursday: true,
    Friday: true,
    Saturday: false,
    Sunday: false,
  },
  workStart: '09:00',
  workEnd: '17:00',
  meetingDuration: 30,
  bufferTime: 15,
  timezone: 'America/New_York',
  autoMeetLink: true,
}

// --- Helpers ---
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function generateId() {
  return Math.random().toString(36).substring(2, 12)
}

function formatTime12(time24: string): string {
  if (!time24) return ''
  const [hStr, mStr] = time24.split(':')
  const h = parseInt(hStr, 10)
  const m = mStr || '00'
  if (isNaN(h)) return time24
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h
  return `${h12}:${m} ${ampm}`
}

function getStatusColor(status?: string): string {
  switch (status?.toLowerCase()) {
    case 'confirmed':
      return 'bg-green-100 text-green-700 border-green-200'
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200'
    case 'tentative':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200'
    default:
      return 'bg-muted text-muted-foreground'
  }
}

function parseTimeToHour(timeStr?: string): { hour: number; minute: number } | null {
  if (!timeStr) return null
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i)
  if (!match) return null
  let hour = parseInt(match[1], 10)
  const minute = parseInt(match[2], 10)
  const ampm = match[3].toUpperCase()
  if (ampm === 'PM' && hour !== 12) hour += 12
  if (ampm === 'AM' && hour === 12) hour = 0
  return { hour, minute }
}

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Sidebar Navigation ---
function Sidebar({
  activeTab,
  onTabChange,
  activeAgentId,
}: {
  activeTab: TabId
  onTabChange: (t: TabId) => void
  activeAgentId: string | null
}) {
  const navItems: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <FiCalendar className="w-5 h-5" /> },
    { id: 'chat', label: 'Schedule', icon: <FiMessageSquare className="w-5 h-5" /> },
    { id: 'meetings', label: 'Meetings', icon: <FiList className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <FiSettings className="w-5 h-5" /> },
  ]

  return (
    <div className="w-64 h-screen flex flex-col border-r border-border bg-[hsl(210,40%,97%)] flex-shrink-0">
      <div className="p-6 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
            <FiCalendar className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-foreground">CalendarPal</h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              <span className="text-xs text-muted-foreground">Calendar connected</span>
            </div>
          </div>
        </div>
      </div>
      <Separator />
      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onTabChange(item.id)}
            className={cn(
              'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
              activeTab === item.id
                ? 'bg-primary text-primary-foreground shadow-md'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
      <Separator />
      <div className="p-4">
        <div className="rounded-xl bg-card border border-border p-3">
          <div className="flex items-center gap-2 mb-1.5">
            <FiActivity className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs font-medium text-foreground">Agent Status</span>
          </div>
          <p className="text-xs text-muted-foreground mb-1 truncate">{AGENT_NAME}</p>
          <div className="flex items-center gap-1.5">
            <span className={cn('w-2 h-2 rounded-full', activeAgentId ? 'bg-amber-500 animate-pulse' : 'bg-green-500')} />
            <span className="text-xs text-muted-foreground">
              {activeAgentId ? 'Processing...' : 'Ready'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

// --- Dashboard Screen ---
function DashboardScreen({
  events,
  loading,
  error,
  onRetry,
  onNavigateToChat,
  sampleMode,
}: {
  events: EventItem[]
  loading: boolean
  error: string | null
  onRetry: () => void
  onNavigateToChat: () => void
  sampleMode: boolean
}) {
  const displayEvents = sampleMode ? SAMPLE_EVENTS : events
  const todayStr = '2026-02-26'
  const todayEvents = displayEvents.filter((e) => e?.date === todayStr)
  const upcomingEvents = displayEvents.filter((e) => e?.date !== todayStr).slice(0, 5)

  function getEventTop(startTime?: string): number {
    const parsed = parseTimeToHour(startTime)
    if (!parsed) return 0
    return (parsed.hour - 7) * 64 + (parsed.minute / 60) * 64
  }

  function getEventHeight(startTime?: string, endTime?: string): number {
    const start = parseTimeToHour(startTime)
    const end = parseTimeToHour(endTime)
    if (!start || !end) return 64
    const diff = (end.hour * 60 + end.minute) - (start.hour * 60 + start.minute)
    return Math.max((diff / 60) * 64, 32)
  }

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
          <p className="text-muted-foreground text-sm mt-0.5">Your schedule at a glance</p>
        </div>
        <Button onClick={onNavigateToChat} className="gap-2 rounded-xl">
          <FiPlus className="w-4 h-4" />
          Schedule Meeting
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">
          <FiAlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm flex-1">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry} className="gap-1.5 rounded-lg">
            <FiRefreshCw className="w-3.5 h-3.5" /> Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today Timeline */}
        <div className="lg:col-span-2">
          <Card className="border border-border shadow-md rounded-2xl backdrop-blur-[16px] bg-white/75">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <FiClock className="w-4 h-4 text-muted-foreground" />
                Today&apos;s Schedule
              </CardTitle>
              <CardDescription className="text-xs">Thursday, February 26, 2026</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((n) => (
                    <Skeleton key={n} className="h-16 rounded-xl" />
                  ))}
                </div>
              ) : todayEvents.length === 0 && !sampleMode ? (
                <div className="text-center py-12">
                  <FiCalendar className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                  <p className="text-sm font-medium text-muted-foreground">No meetings today</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">Start scheduling to see events here</p>
                  <Button variant="outline" size="sm" onClick={onNavigateToChat} className="mt-4 gap-1.5 rounded-xl">
                    <FiPlus className="w-3.5 h-3.5" /> Schedule a meeting
                  </Button>
                </div>
              ) : (
                <ScrollArea className="h-[420px]">
                  <div className="relative" style={{ height: `${13 * 64}px` }}>
                    {HOURS.map((hour) => (
                      <div key={hour} className="absolute left-0 right-0 flex items-start" style={{ top: `${(hour - 7) * 64}px`, height: '64px' }}>
                        <span className="text-xs text-muted-foreground w-14 flex-shrink-0 pt-0.5">
                          {hour === 0 ? '12 AM' : hour <= 12 ? `${hour} AM` : `${hour - 12} PM`}
                        </span>
                        <div className="flex-1 border-t border-border/50 h-full" />
                      </div>
                    ))}
                    {todayEvents.map((event, idx) => {
                      const top = getEventTop(event?.start_time)
                      const height = getEventHeight(event?.start_time, event?.end_time)
                      const colors = [
                        'bg-blue-50 border-blue-300 text-blue-800',
                        'bg-violet-50 border-violet-300 text-violet-800',
                        'bg-emerald-50 border-emerald-300 text-emerald-800',
                        'bg-amber-50 border-amber-300 text-amber-800',
                        'bg-rose-50 border-rose-300 text-rose-800',
                      ]
                      return (
                        <div
                          key={idx}
                          className={cn('absolute left-16 right-2 rounded-xl border-l-4 px-3 py-1.5 shadow-sm transition-all duration-200 hover:shadow-md', colors[idx % colors.length])}
                          style={{ top: `${top}px`, height: `${height}px`, minHeight: '32px' }}
                        >
                          <p className="text-xs font-semibold truncate">{event?.title ?? 'Untitled'}</p>
                          <p className="text-xs opacity-80 mt-0.5">
                            {event?.start_time ?? ''} - {event?.end_time ?? ''}
                          </p>
                          {(event?.attendees?.length ?? 0) > 0 && (
                            <p className="text-xs opacity-60 mt-0.5 truncate">
                              <FiUsers className="w-3 h-3 inline mr-1" />
                              {Array.isArray(event?.attendees) ? event.attendees.join(', ') : ''}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Upcoming Meetings */}
        <div className="lg:col-span-1">
          <Card className="border border-border shadow-md rounded-2xl backdrop-blur-[16px] bg-white/75">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <FiChevronRight className="w-4 h-4 text-muted-foreground" />
                Upcoming
              </CardTitle>
              <CardDescription className="text-xs">Next scheduled meetings</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <Skeleton key={n} className="h-20 rounded-xl" />
                  ))}
                </div>
              ) : upcomingEvents.length === 0 && todayEvents.length === 0 && !sampleMode ? (
                <div className="text-center py-8">
                  <FiList className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
                  <p className="text-xs text-muted-foreground">No upcoming meetings</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(upcomingEvents.length > 0 ? upcomingEvents : todayEvents.slice(0, 5)).map((event, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-secondary/50 border border-border/50 hover:bg-secondary transition-colors duration-200">
                      <p className="text-sm font-medium truncate">{event?.title ?? 'Untitled'}</p>
                      <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground">
                        <FiCalendar className="w-3 h-3" />
                        <span>{event?.date ?? ''}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                        <FiClock className="w-3 h-3" />
                        <span>{event?.start_time ?? ''} - {event?.end_time ?? ''}</span>
                      </div>
                      {event?.meet_link && (
                        <a
                          href={event.meet_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 hover:text-blue-800 font-medium"
                        >
                          <FiVideo className="w-3 h-3" /> Join Meet
                          <FiExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// --- Chat Screen ---
function ChatScreen({
  messages,
  input,
  onInputChange,
  onSend,
  onSlotClick,
  loading,
  sampleMode,
  settings,
}: {
  messages: ChatMessage[]
  input: string
  onInputChange: (v: string) => void
  onSend: () => void
  onSlotClick: (slot: SlotItem) => void
  loading: boolean
  sampleMode: boolean
  settings: SettingsData
}) {
  const displayMessages = sampleMode ? SAMPLE_CHAT : messages
  const scrollRef = useRef<HTMLDivElement>(null)
  const [contextOpen, setContextOpen] = useState(false)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [displayMessages.length])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSend()
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-49px)]">
      {/* Chat Header */}
      <div className="p-4 border-b border-border bg-white/60 backdrop-blur-sm flex items-center justify-between flex-shrink-0">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Schedule a Meeting</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Describe your meeting needs and the agent will find available slots
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5 rounded-xl" onClick={() => setContextOpen(!contextOpen)}>
          <FiSettings className="w-3.5 h-3.5" />
          Preferences
          {contextOpen ? <FiChevronUp className="w-3.5 h-3.5" /> : <FiChevronDown className="w-3.5 h-3.5" />}
        </Button>
      </div>

      {/* Context Panel */}
      {contextOpen && (
        <div className="p-4 border-b border-border bg-secondary/30 flex-shrink-0">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground">Working Hours</span>
              <p className="font-medium mt-0.5">{formatTime12(settings.workStart)} - {formatTime12(settings.workEnd)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Duration</span>
              <p className="font-medium mt-0.5">{settings.meetingDuration} min</p>
            </div>
            <div>
              <span className="text-muted-foreground">Buffer</span>
              <p className="font-medium mt-0.5">{settings.bufferTime} min</p>
            </div>
            <div>
              <span className="text-muted-foreground">Timezone</span>
              <p className="font-medium mt-0.5">{settings.timezone}</p>
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-5">
        {displayMessages.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
              <FiMessageSquare className="w-8 h-8 text-primary/50" />
            </div>
            <h3 className="text-base font-semibold text-foreground">Start Scheduling</h3>
            <p className="text-sm text-muted-foreground mt-2 max-w-md">
              Tell the agent who you want to meet, when, and for how long. It will check your calendar and suggest available slots.
            </p>
            <div className="flex flex-wrap gap-2 mt-6 justify-center max-w-lg">
              {[
                'Book a 30-min call with alex@company.com this week',
                'What does my schedule look like tomorrow?',
                'Find a free slot for a team sync on Friday',
              ].map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => onInputChange(suggestion)}
                  className="px-3 py-2 rounded-xl text-xs bg-secondary hover:bg-accent border border-border transition-colors text-left"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {displayMessages.map((msg) => (
          <div key={msg.id} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div className={cn('max-w-[75%] rounded-2xl px-4 py-3', msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-card border border-border shadow-sm')}>
              {/* User message */}
              {msg.role === 'user' && <p className="text-sm">{msg.text}</p>}

              {/* Agent message */}
              {msg.role === 'agent' && (
                <div className="space-y-3">
                  {msg.agentData?.message && renderMarkdown(msg.agentData.message)}

                  {/* Suggested Slots */}
                  {Array.isArray(msg.agentData?.suggested_slots) && msg.agentData.suggested_slots.length > 0 && (
                    <div className="space-y-2 mt-2">
                      <p className="text-xs text-muted-foreground font-medium">Available Slots:</p>
                      <div className="flex flex-wrap gap-2">
                        {msg.agentData.suggested_slots.map((slot, sIdx) => (
                          <button
                            key={sIdx}
                            onClick={() => onSlotClick(slot)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 hover:border-blue-300 transition-all duration-200 hover:shadow-sm"
                          >
                            <FiClock className="w-3 h-3" />
                            {slot?.date ?? ''} {slot?.start_time ?? ''} - {slot?.end_time ?? ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Created Event Card */}
                  {msg.agentData?.action_taken === 'created_event' && msg.agentData?.event_details && (
                    <div className="mt-3 p-3 rounded-xl bg-green-50 border border-green-200">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                          <FiCheck className="w-3.5 h-3.5 text-green-600" />
                        </div>
                        <span className="text-xs font-semibold text-green-700">Meeting Booked</span>
                      </div>
                      <div className="space-y-1 text-xs text-green-800">
                        <p className="font-medium">{msg.agentData.event_details?.title ?? 'Untitled'}</p>
                        <p>{msg.agentData.event_details?.date ?? ''} | {msg.agentData.event_details?.start_time ?? ''} - {msg.agentData.event_details?.end_time ?? ''}</p>
                        {Array.isArray(msg.agentData.event_details?.attendees) && msg.agentData.event_details.attendees.length > 0 && (
                          <p className="flex items-center gap-1">
                            <FiUsers className="w-3 h-3" />
                            {msg.agentData.event_details.attendees.join(', ')}
                          </p>
                        )}
                        {msg.agentData.event_details?.meet_link && (
                          <a href={msg.agentData.event_details.meet_link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-green-600 hover:text-green-800 font-medium mt-1">
                            <FiVideo className="w-3 h-3" /> Join Google Meet <FiExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {msg.agentData.event_details?.status && (
                          <Badge variant="outline" className={cn('mt-1 text-[10px]', getStatusColor(msg.agentData.event_details.status))}>
                            {msg.agentData.event_details.status}
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Deleted Event */}
                  {msg.agentData?.action_taken === 'deleted_event' && (
                    <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <div className="flex items-center gap-2">
                        <FiTrash2 className="w-4 h-4 text-amber-600" />
                        <span className="text-xs font-medium text-amber-700">Event cancelled successfully</span>
                      </div>
                    </div>
                  )}

                  {/* Events List */}
                  {Array.isArray(msg.agentData?.events_list) && msg.agentData.events_list.length > 0 && (
                    <div className="space-y-2 mt-2">
                      <p className="text-xs text-muted-foreground font-medium">Your Events:</p>
                      {msg.agentData.events_list.map((ev, eIdx) => (
                        <div key={eIdx} className="p-2.5 rounded-lg bg-secondary/50 border border-border/50 text-xs space-y-1">
                          <p className="font-medium">{ev?.title ?? 'Untitled'}</p>
                          <div className="flex items-center gap-3 text-muted-foreground">
                            <span className="flex items-center gap-1"><FiCalendar className="w-3 h-3" /> {ev?.date ?? ''}</span>
                            <span className="flex items-center gap-1"><FiClock className="w-3 h-3" /> {ev?.start_time ?? ''} - {ev?.end_time ?? ''}</span>
                          </div>
                          {Array.isArray(ev?.attendees) && ev.attendees.length > 0 && (
                            <p className="text-muted-foreground flex items-center gap-1"><FiUsers className="w-3 h-3" /> {ev.attendees.join(', ')}</p>
                          )}
                          {ev?.meet_link && (
                            <a href={ev.meet_link} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1"><FiVideo className="w-3 h-3" /> Meet Link</a>
                          )}
                          {ev?.status && (
                            <Badge variant="outline" className={cn('text-[10px]', getStatusColor(ev.status))}>{ev.status}</Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Fallback for text-only */}
                  {!msg.agentData?.message && msg.text && renderMarkdown(msg.text)}
                </div>
              )}

              <p className={cn('text-[10px] mt-2', msg.role === 'user' ? 'opacity-60' : 'text-muted-foreground/60')}>{msg.timestamp}</p>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-card border border-border rounded-2xl px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <FiLoader className="w-4 h-4 animate-spin" />
                <span>Checking your calendar...</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <div className="p-4 border-t border-border bg-white/60 backdrop-blur-sm flex-shrink-0">
        <div className="flex items-center gap-3 max-w-4xl mx-auto">
          <Input
            placeholder="e.g., Book a call with alex@company.com this week"
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1 rounded-xl bg-card border-border h-11"
            disabled={loading}
          />
          <Button
            onClick={onSend}
            disabled={loading || !input.trim()}
            className="rounded-xl h-11 px-5 gap-2"
          >
            {loading ? <FiLoader className="w-4 h-4 animate-spin" /> : <FiSend className="w-4 h-4" />}
            Send
          </Button>
        </div>
      </div>
    </div>
  )
}

// --- Meetings Screen ---
function MeetingsScreen({
  events,
  loading,
  error,
  onRetry,
  onCancel,
  sampleMode,
}: {
  events: EventItem[]
  loading: boolean
  error: string | null
  onRetry: () => void
  onCancel: (event: EventItem) => void
  sampleMode: boolean
}) {
  const displayEvents = sampleMode ? SAMPLE_EVENTS : events
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const filteredEvents = useMemo(() => {
    if (statusFilter === 'all') return displayEvents
    return displayEvents.filter((e) => e?.status?.toLowerCase() === statusFilter)
  }, [displayEvents, statusFilter])

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-5xl mx-auto">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Upcoming Meetings</h2>
        <p className="text-muted-foreground text-sm mt-0.5">Manage all your scheduled events</p>
      </div>

      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">
          <FiAlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm flex-1">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry} className="gap-1.5 rounded-lg">
            <FiRefreshCw className="w-3.5 h-3.5" /> Retry
          </Button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex items-center gap-2">
        {['all', 'confirmed', 'cancelled'].map((filter) => (
          <Button
            key={filter}
            variant={statusFilter === filter ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter(filter)}
            className="rounded-xl capitalize text-xs"
          >
            {filter}
          </Button>
        ))}
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={onRetry} className="gap-1.5 rounded-xl">
          <FiRefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      {/* Meeting List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="text-center py-16">
          <FiCalendar className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm font-medium text-muted-foreground">
            {statusFilter === 'all' ? 'No meetings scheduled yet' : `No ${statusFilter} meetings`}
          </p>
          <p className="text-xs text-muted-foreground/70 mt-1">Your meetings will appear here once scheduled</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEvents.map((event, idx) => (
            <Card key={idx} className="border border-border shadow-sm rounded-2xl hover:shadow-md transition-shadow duration-200 backdrop-blur-[16px] bg-white/75">
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                      <h3 className="text-sm font-semibold truncate">{event?.title ?? 'Untitled'}</h3>
                      {event?.status && (
                        <Badge variant="outline" className={cn('text-[10px] flex-shrink-0', getStatusColor(event.status))}>
                          {event.status}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <FiCalendar className="w-3.5 h-3.5" /> {event?.date ?? ''}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <FiClock className="w-3.5 h-3.5" /> {event?.start_time ?? ''} - {event?.end_time ?? ''}
                      </span>
                      {Array.isArray(event?.attendees) && event.attendees.length > 0 && (
                        <span className="flex items-center gap-1.5">
                          <FiUsers className="w-3.5 h-3.5" /> {event.attendees.join(', ')}
                        </span>
                      )}
                    </div>
                    {event?.meet_link && (
                      <a
                        href={event.meet_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 mt-2.5 text-xs text-blue-600 hover:text-blue-800 font-medium"
                      >
                        <FiVideo className="w-3.5 h-3.5" /> Join Google Meet <FiExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {event?.status?.toLowerCase() !== 'cancelled' && (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onCancel(event)}
                            className="rounded-xl text-destructive border-destructive/30 hover:bg-destructive/10 flex-shrink-0 ml-4"
                          >
                            <FiX className="w-3.5 h-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Cancel meeting</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

// --- Settings Screen ---
function SettingsScreen({
  settings,
  onSettingsChange,
}: {
  settings: SettingsData
  onSettingsChange: (s: SettingsData) => void
}) {
  const [saved, setSaved] = useState(false)

  const handleSave = () => {
    try {
      localStorage.setItem('calendarpal_settings', JSON.stringify(settings))
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch {
      // ignore
    }
  }

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Settings</h2>
          <p className="text-muted-foreground text-sm mt-0.5">Configure your scheduling preferences</p>
        </div>
        <div className="flex items-center gap-3">
          {saved && (
            <span className="text-xs text-green-600 font-medium flex items-center gap-1">
              <FiCheck className="w-3.5 h-3.5" /> Saved
            </span>
          )}
          <Button onClick={handleSave} className="rounded-xl gap-1.5">
            <FiCheck className="w-4 h-4" /> Save Settings
          </Button>
        </div>
      </div>

      {/* Working Days */}
      <Card className="border border-border shadow-md rounded-2xl backdrop-blur-[16px] bg-white/75">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Working Days</CardTitle>
          <CardDescription className="text-xs">Toggle which days you are available for meetings</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {DAYS_OF_WEEK.map((day) => (
              <div
                key={day}
                className={cn(
                  'flex items-center gap-2.5 p-3 rounded-xl border transition-colors duration-200 cursor-pointer',
                  settings.workingDays[day] ? 'bg-primary/5 border-primary/30' : 'bg-card border-border'
                )}
                onClick={() =>
                  onSettingsChange({
                    ...settings,
                    workingDays: { ...settings.workingDays, [day]: !settings.workingDays[day] },
                  })
                }
              >
                <Switch
                  checked={settings.workingDays[day] ?? false}
                  onCheckedChange={(checked) =>
                    onSettingsChange({
                      ...settings,
                      workingDays: { ...settings.workingDays, [day]: checked },
                    })
                  }
                />
                <Label className="text-sm cursor-pointer">{day.slice(0, 3)}</Label>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Working Hours */}
      <Card className="border border-border shadow-md rounded-2xl backdrop-blur-[16px] bg-white/75">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Working Hours</CardTitle>
          <CardDescription className="text-xs">Set your availability window</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1.5 block">Start Time</Label>
              <Input
                type="time"
                value={settings.workStart}
                onChange={(e) => onSettingsChange({ ...settings, workStart: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1.5 block">End Time</Label>
              <Input
                type="time"
                value={settings.workEnd}
                onChange={(e) => onSettingsChange({ ...settings, workEnd: e.target.value })}
                className="rounded-xl"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Meeting Defaults */}
      <Card className="border border-border shadow-md rounded-2xl backdrop-blur-[16px] bg-white/75">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Meeting Defaults</CardTitle>
          <CardDescription className="text-xs">Default duration and buffer between meetings</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1.5 block">Default Duration</Label>
              <Select
                value={String(settings.meetingDuration)}
                onValueChange={(v) => onSettingsChange({ ...settings, meetingDuration: parseInt(v, 10) })}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="15">15 minutes</SelectItem>
                  <SelectItem value="30">30 minutes</SelectItem>
                  <SelectItem value="45">45 minutes</SelectItem>
                  <SelectItem value="60">60 minutes</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1.5 block">Buffer Time</Label>
              <Select
                value={String(settings.bufferTime)}
                onValueChange={(v) => onSettingsChange({ ...settings, bufferTime: parseInt(v, 10) })}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">No buffer</SelectItem>
                  <SelectItem value="5">5 minutes</SelectItem>
                  <SelectItem value="10">10 minutes</SelectItem>
                  <SelectItem value="15">15 minutes</SelectItem>
                  <SelectItem value="30">30 minutes</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Timezone & Meet */}
      <Card className="border border-border shadow-md rounded-2xl backdrop-blur-[16px] bg-white/75">
        <CardHeader>
          <CardTitle className="text-base font-semibold">General</CardTitle>
          <CardDescription className="text-xs">Timezone and meeting link preferences</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Timezone</Label>
            <Select value={settings.timezone} onValueChange={(v) => onSettingsChange({ ...settings, timezone: v })}>
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIMEZONES.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm font-medium">Auto-generate Google Meet link</Label>
              <p className="text-xs text-muted-foreground mt-0.5">Automatically add a Meet link to new events</p>
            </div>
            <Switch
              checked={settings.autoMeetLink}
              onCheckedChange={(checked) => onSettingsChange({ ...settings, autoMeetLink: checked })}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// --- Main Page ---
export default function Page() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard')
  const [sampleMode, setSampleMode] = useState(false)

  // Agent state
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [dashboardLoading, setDashboardLoading] = useState(false)
  const [dashboardError, setDashboardError] = useState<string | null>(null)
  const [dashboardEvents, setDashboardEvents] = useState<EventItem[]>([])

  const [meetingsLoading, setMeetingsLoading] = useState(false)
  const [meetingsError, setMeetingsError] = useState<string | null>(null)
  const [meetingsList, setMeetingsList] = useState<EventItem[]>([])

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)

  const [settings, setSettings] = useState<SettingsData>(DEFAULT_SETTINGS)

  const sessionIdRef = useRef<string>('')
  const dashboardFetchedRef = useRef(false)
  const meetingsFetchedRef = useRef(false)

  // Init session_id and load settings
  useEffect(() => {
    sessionIdRef.current = crypto.randomUUID()

    try {
      const stored = localStorage.getItem('calendarpal_settings')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed && typeof parsed === 'object') {
          setSettings((prev) => ({ ...prev, ...parsed }))
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // Build context from settings
  const buildContext = useCallback(() => {
    const activeDays = Object.entries(settings.workingDays)
      .filter(([, v]) => v)
      .map(([k]) => k)
      .join(', ')
    return `My availability preferences: Working days: ${activeDays}. Working hours: ${formatTime12(settings.workStart)} to ${formatTime12(settings.workEnd)}. Default meeting duration: ${settings.meetingDuration} minutes. Buffer between meetings: ${settings.bufferTime} minutes. Timezone: ${settings.timezone}. ${settings.autoMeetLink ? 'Please include a Google Meet link.' : ''}`
  }, [settings])

  // Parse agent response
  const parseAgentResponse = useCallback((result: any): AgentData => {
    const parsed = parseLLMJson(result?.response)
    const agentData = parsed?.result || parsed
    return {
      message: agentData?.message || '',
      suggested_slots: Array.isArray(agentData?.suggested_slots) ? agentData.suggested_slots : [],
      event_details: agentData?.event_details || null,
      action_taken: agentData?.action_taken || 'general_response',
      events_list: Array.isArray(agentData?.events_list) ? agentData.events_list : [],
    }
  }, [])

  // Fetch dashboard
  const fetchDashboard = useCallback(async () => {
    setDashboardLoading(true)
    setDashboardError(null)
    setActiveAgentId(AGENT_ID)
    try {
      const result = await callAIAgent(
        `What's on my schedule for today? ${buildContext()}`,
        AGENT_ID,
        { session_id: sessionIdRef.current }
      )
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentResponse(result)
        const allEvents = [
          ...(Array.isArray(data.events_list) ? data.events_list : []),
          ...(data.event_details ? [data.event_details] : []),
        ]
        setDashboardEvents(allEvents)
      } else {
        setDashboardError(result.error || 'Failed to fetch schedule')
      }
    } catch (err) {
      setDashboardError('Network error. Please try again.')
      setActiveAgentId(null)
    }
    setDashboardLoading(false)
  }, [buildContext, parseAgentResponse])

  // Fetch meetings
  const fetchMeetings = useCallback(async () => {
    setMeetingsLoading(true)
    setMeetingsError(null)
    setActiveAgentId(AGENT_ID)
    try {
      const result = await callAIAgent(
        `List all my upcoming meetings and events. ${buildContext()}`,
        AGENT_ID,
        { session_id: sessionIdRef.current }
      )
      setActiveAgentId(null)
      if (result.success) {
        const data = parseAgentResponse(result)
        const allEvents = [
          ...(Array.isArray(data.events_list) ? data.events_list : []),
          ...(data.event_details ? [data.event_details] : []),
        ]
        setMeetingsList(allEvents)
      } else {
        setMeetingsError(result.error || 'Failed to fetch meetings')
      }
    } catch {
      setMeetingsError('Network error. Please try again.')
      setActiveAgentId(null)
    }
    setMeetingsLoading(false)
  }, [buildContext, parseAgentResponse])

  // Mount fetch for dashboard
  useEffect(() => {
    if (!dashboardFetchedRef.current) {
      dashboardFetchedRef.current = true
      fetchDashboard()
    }
  }, [fetchDashboard])

  // Tab change: fetch meetings when first navigating to meetings tab
  useEffect(() => {
    if (activeTab === 'meetings' && !meetingsFetchedRef.current) {
      meetingsFetchedRef.current = true
      fetchMeetings()
    }
  }, [activeTab, fetchMeetings])

  // Chat send
  const handleChatSend = useCallback(async () => {
    const text = chatInput.trim()
    if (!text || chatLoading) return

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setChatMessages((prev) => [...prev, userMsg])
    setChatInput('')
    setChatLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const fullMessage = `${text}\n\n${buildContext()}`
      const result = await callAIAgent(fullMessage, AGENT_ID, { session_id: sessionIdRef.current })
      setActiveAgentId(null)
      const data = parseAgentResponse(result)

      const agentMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        text: data.message || (result.success ? '' : (result.error || 'Something went wrong')),
        agentData: result.success ? data : undefined,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
      setChatMessages((prev) => [...prev, agentMsg])

      // Refresh dashboard/meetings if event created/deleted
      if (data.action_taken === 'created_event' || data.action_taken === 'deleted_event') {
        fetchDashboard()
        fetchMeetings()
      }
    } catch {
      setActiveAgentId(null)
      const errMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        text: 'Sorry, something went wrong. Please try again.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
      setChatMessages((prev) => [...prev, errMsg])
    }
    setChatLoading(false)
  }, [chatInput, chatLoading, buildContext, parseAgentResponse, fetchDashboard, fetchMeetings])

  // Slot click handler
  const handleSlotClick = useCallback(
    (slot: SlotItem) => {
      const text = `Book the slot on ${slot?.date ?? ''} from ${slot?.start_time ?? ''} to ${slot?.end_time ?? ''}`
      setChatInput('')
      setChatLoading(true)
      setActiveAgentId(AGENT_ID)

      const userMsg: ChatMessage = {
        id: generateId(),
        role: 'user',
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
      setChatMessages((prev) => [...prev, userMsg])

      const fullMessage = `${text}\n\n${buildContext()}`
      callAIAgent(fullMessage, AGENT_ID, { session_id: sessionIdRef.current })
        .then((result) => {
          setActiveAgentId(null)
          const data = parseAgentResponse(result)
          const agentMsg: ChatMessage = {
            id: generateId(),
            role: 'agent',
            text: data.message || '',
            agentData: result.success ? data : undefined,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }
          setChatMessages((prev) => [...prev, agentMsg])

          if (data.action_taken === 'created_event' || data.action_taken === 'deleted_event') {
            fetchDashboard()
            fetchMeetings()
          }
        })
        .catch(() => {
          setActiveAgentId(null)
          const errMsg: ChatMessage = {
            id: generateId(),
            role: 'agent',
            text: 'Sorry, something went wrong. Please try again.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }
          setChatMessages((prev) => [...prev, errMsg])
        })
        .finally(() => {
          setChatLoading(false)
        })
    },
    [buildContext, parseAgentResponse, fetchDashboard, fetchMeetings]
  )

  // Cancel meeting
  const handleCancelMeeting = useCallback(
    async (event: EventItem) => {
      setMeetingsLoading(true)
      setActiveAgentId(AGENT_ID)
      try {
        const result = await callAIAgent(
          `Cancel/delete the event titled "${event?.title ?? 'Untitled'}" on ${event?.date ?? ''} at ${event?.start_time ?? ''}. ${buildContext()}`,
          AGENT_ID,
          { session_id: sessionIdRef.current }
        )
        setActiveAgentId(null)
        if (result.success) {
          fetchMeetings()
          fetchDashboard()
        } else {
          setMeetingsError(result.error || 'Failed to cancel event')
        }
      } catch {
        setMeetingsError('Network error. Please try again.')
        setActiveAgentId(null)
      }
      setMeetingsLoading(false)
    },
    [buildContext, fetchMeetings, fetchDashboard]
  )

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gradient-to-br from-[hsl(210,20%,97%)] via-[hsl(220,25%,95%)] to-[hsl(230,15%,97%)] text-foreground flex">
        {/* Sidebar */}
        <Sidebar activeTab={activeTab} onTabChange={setActiveTab} activeAgentId={activeAgentId} />

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
          {/* Top bar */}
          <div className="flex items-center justify-between px-6 py-3 border-b border-border bg-white/50 backdrop-blur-sm flex-shrink-0">
            <div />
            <div className="flex items-center gap-3">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">
                Sample Data
              </Label>
              <Switch
                id="sample-toggle"
                checked={sampleMode}
                onCheckedChange={setSampleMode}
              />
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto">
            {activeTab === 'dashboard' && (
              <DashboardScreen
                events={dashboardEvents}
                loading={dashboardLoading}
                error={dashboardError}
                onRetry={fetchDashboard}
                onNavigateToChat={() => setActiveTab('chat')}
                sampleMode={sampleMode}
              />
            )}
            {activeTab === 'chat' && (
              <ChatScreen
                messages={chatMessages}
                input={chatInput}
                onInputChange={setChatInput}
                onSend={handleChatSend}
                onSlotClick={handleSlotClick}
                loading={chatLoading}
                sampleMode={sampleMode}
                settings={settings}
              />
            )}
            {activeTab === 'meetings' && (
              <MeetingsScreen
                events={meetingsList}
                loading={meetingsLoading}
                error={meetingsError}
                onRetry={fetchMeetings}
                onCancel={handleCancelMeeting}
                sampleMode={sampleMode}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsScreen settings={settings} onSettingsChange={setSettings} />
            )}
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
