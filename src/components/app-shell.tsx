import { useState, type ReactNode } from 'react'
import { LayoutDashboard, Monitor } from 'lucide-react'
import { T1Icon } from '@rdthunderthailand/thunderone-theme/icons'
import logo from '@rdthunderthailand/thunderone-theme/brand/thunderone-logo-horizontal-color.svg'
import mark from '@rdthunderthailand/thunderone-theme/brand/thunderone-mark-t1-dark.svg'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

const APP_NAME = 'LED configurator'

export type Page = 'configurator' | 'board'

function Sidebar({ active, collapsed, onToggle, drawer }: { active: Page; collapsed: boolean; onToggle?: () => void; drawer?: boolean }) {
  // A room link (#room=…) travels with the page change, so people stay in the same room.
  const hash = typeof location === 'undefined' ? '' : location.hash.startsWith('#room=') ? location.hash : ''
  const links = [
    { id: 'configurator' as const, label: 'Configurator', href: `/${hash}`, icon: Monitor },
    { id: 'board' as const, label: 'Board', href: `/?view=board${hash}`, icon: LayoutDashboard },
  ]
  const items = links.map((l) => {
    const Icon = l.icon
    const link = (
      <a
        key={l.id}
        href={l.href}
        aria-current={l.id === active ? 'page' : undefined}
        aria-label={collapsed ? l.label : undefined}
        className={cn(
          'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring',
          l.id === active ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:bg-muted',
          collapsed && 'justify-center px-0',
        )}
      >
        <Icon className="size-4" />
        {!collapsed && l.label}
      </a>
    )
    return collapsed ? (
      <Tooltip key={l.id}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{l.label}</TooltipContent>
      </Tooltip>
    ) : (
      link
    )
  })
  return (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-border bg-sidebar transition-[width] duration-200',
        drawer ? 'w-sidebar-drawer' : collapsed ? 'w-sidebar-collapsed' : 'w-sidebar',
      )}
    >
      <div className={cn('flex h-header shrink-0 items-center border-b border-border', collapsed ? 'justify-center' : 'pl-3')}>
        {collapsed ? (
          <img src={mark} alt="ThunderOne" className="size-9" />
        ) : (
          <div className="flex flex-col gap-1">
            <img src={logo} alt="ThunderOne" className="h-7 w-auto self-start" />
            <span className="text-label-type uppercase text-muted-foreground">{APP_NAME}</span>
          </div>
        )}
      </div>
      <nav className="t1-scroll-quiet flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-3">{items}</nav>
      {onToggle && (
        <div className="border-t border-border p-2">
          <Button
            variant="ghost"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className={cn('h-10 w-full rounded-lg px-3', collapsed ? 'justify-center' : 'justify-start')}
          >
            {collapsed ? <T1Icon.expandSidebar className="size-4" /> : <T1Icon.collapseSidebar className="size-4" />}
            {!collapsed && 'Collapse'}
          </Button>
        </div>
      )}
    </aside>
  )
}

export function AppShell({ active, bleed, subtitle, actions, status, children }: { active: Page; /** Fill the page edge to edge (a canvas) instead of a padded, scrolling column. */ bleed?: boolean; subtitle: string; actions?: ReactNode; status: ReactNode; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1280)
  const [drawerOpen, setDrawerOpen] = useState(false)

  return (
    <div className="flex h-screen bg-background text-foreground print:block print:h-auto">
      <div className="hidden h-screen shrink-0 lg:block print:hidden">
        <Sidebar active={active} collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-overlay/60" onClick={() => setDrawerOpen(false)} />
          <div className="relative h-full w-fit">
            <Sidebar active={active} collapsed={false} drawer />
            <Button variant="ghost" size="icon-sm" aria-label="Close menu" className="absolute top-4 right-2" onClick={() => setDrawerOpen(false)}>
              <T1Icon.close className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-header shrink-0 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 print:hidden">
          <Button variant="ghost" size="icon" aria-label="Open menu" className="lg:hidden" onClick={() => setDrawerOpen(true)}>
            <T1Icon.menu className="size-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-title-page">{APP_NAME}</h1>
            <p className="truncate text-body-sm text-muted-foreground">{subtitle}</p>
          </div>
          {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
        </header>

        <main className={cn('min-h-0 flex-1', bleed ? 'relative' : 'overflow-y-auto px-4 py-5 sm:px-6 print:overflow-visible print:p-0')}>{children}</main>

        <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-card px-4 py-2 text-caption-2xs text-muted-foreground sm:px-6 print:hidden">
          {status}
        </footer>
      </div>
    </div>
  )
}
