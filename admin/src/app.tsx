import {
  CloudUpload,
  Crosshair,
  ExternalLink,
  Gauge,
  LayoutDashboard,
  Package,
  RefreshCw,
  Route,
  Timer,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { loadReport } from "@/lib/api";
import { PICKED } from "@/lib/ui";
import { clock } from "@/lib/format";
import type { AdminReport, View } from "@/lib/model";
import { VERSION } from "../../src/data/version.ts";
import { Combat } from "./views/combat.tsx";
import { Content } from "./views/content.tsx";
import { Overview } from "./views/overview.tsx";
import { Players } from "./views/players.tsx";
import { Progression } from "./views/progression.tsx";
import { Saves } from "./views/saves.tsx";
import { Technique } from "./views/technique.tsx";

const VIEWS: { id: View; title: string; icon: LucideIcon }[] = [
  { id: "apercu", title: "Vue d'ensemble", icon: LayoutDashboard },
  { id: "joueurs", title: "Joueurs", icon: Users },
  { id: "progression", title: "Progression", icon: Route },
  { id: "combat", title: "Combat", icon: Crosshair },
  { id: "contenu", title: "Contenu", icon: Package },
  { id: "technique", title: "Technique", icon: Gauge },
  { id: "sauvegardes", title: "Sauvegardes", icon: CloudUpload },
];

/** Periods the server offers, until its answer lists them. */
const PERIODS = [1, 7, 30, 90, 365];
const periodName = (d: number): string => (d === 1 ? "24 h" : d === 365 ? "1 an" : `${d} j`);

const viewFromHash = (): View => {
  const h = location.hash.slice(1);
  return VIEWS.some((v) => v.id === h) ? (h as View) : "apercu";
};
const daysFromUrl = (): number => {
  const n = Number(new URLSearchParams(location.search).get("days"));
  return PERIODS.includes(n) ? n : 7;
};

/** The view in the URL's hash (#combat), so a link or a reload opens the same one. */
function useView(): [View, (v: View) => void] {
  const [view, setView] = useState(viewFromHash);
  useEffect(() => {
    const on = () => setView(viewFromHash());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const go = useCallback((v: View) => {
    if (location.hash !== `#${v}`) location.hash = v;
    scrollTo({ top: 0 });
  }, []);
  return [view, go];
}

interface Load {
  data: AdminReport | null;
  error: string | null;
  loading: boolean;
  at: number | null;
}

/** The report for the period; the previous one stays on screen while the next loads. */
function useReport(days: number): Load & { reload: () => void } {
  const [state, setState] = useState<Load>({ data: null, error: null, loading: true, at: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    setState((s) => ({ ...s, loading: true }));
    loadReport(days, ctl.signal).then(
      (data) => setState({ data, error: null, loading: false, at: Date.now() }),
      (e: unknown) => {
        if (ctl.signal.aborted) return;
        setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : String(e) }));
      },
    );
    return () => ctl.abort();
  }, [days, tick]);
  return { ...state, reload: useCallback(() => setTick((t) => t + 1), []) };
}

const AUTO_KEY = "starfall.admin.auto";
/** Seconds between two automatic refreshes. */
const AUTO_EVERY = 60;

/** Refreshes every minute while switched on and the page is visible; the choice is kept in this browser. */
function useAutoRefresh(reload: () => void): [boolean, () => void] {
  const [on, setOn] = useState(() => localStorage.getItem(AUTO_KEY) === "1");
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, AUTO_EVERY * 1000);
    const back = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [on, reload]);
  const toggle = useCallback(() => {
    setOn((v) => {
      localStorage.setItem(AUTO_KEY, v ? "0" : "1");
      return !v;
    });
  }, []);
  return [on, toggle];
}

function Nav({ view, go }: { view: View; go: (v: View) => void }) {
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Starfall">
              <a href="#apercu">
                <img src="/favicon-192.png" alt="" className="size-8 shrink-0" />
                <span className="grid leading-tight">
                  <span className="font-heading text-lg font-bold">Starfall</span>
                  <span className="text-xs text-muted-foreground">Tableau de bord</span>
                </span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {VIEWS.map((v) => (
                <SidebarMenuItem key={v.id}>
                  <SidebarMenuButton
                    isActive={v.id === view}
                    tooltip={v.title}
                    onClick={() => {
                      go(v.id);
                      if (isMobile) setOpenMobile(false);
                    }}
                  >
                    <v.icon />
                    <span>{v.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Ouvrir le jeu">
              <a href="/">
                <ExternalLink />
                <span>Ouvrir le jeu</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <p className="px-2 pb-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          Version {VERSION}
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Chargement des chiffres">
      <Skeleton className="h-28 w-full" />
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 xl:col-span-2" />
        <Skeleton className="h-80" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function App() {
  const [view, go] = useView();
  const [days, setDays] = useState(daysFromUrl);
  const { data, error, loading, at, reload } = useReport(days);
  const [auto, toggleAuto] = useAutoRefresh(reload);
  const periods = data?.periods ?? PERIODS;
  const current = VIEWS.find((v) => v.id === view) ?? VIEWS[0];

  const pick = (v: string) => {
    const n = Number(v);
    if (!n || n === days) return;
    setDays(n);
    const url = new URL(location.href);
    url.searchParams.set("days", String(n));
    history.replaceState(null, "", url);
  };

  useEffect(() => {
    document.title = `${current.title} · Starfall`;
  }, [current.title]);

  const r = data?.report ?? null;

  return (
    <TooltipProvider delayDuration={150}>
      <SidebarProvider>
        <Nav view={view} go={go} />
        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-background/90 px-4 py-3 backdrop-blur md:px-6">
            <SidebarTrigger className="-ml-1" aria-label="Afficher ou masquer le menu" />
            <Separator orientation="vertical" className="h-5" />
            <div className="min-w-0">
              <h1 className="font-heading text-xl leading-tight font-semibold">{current.title}</h1>
              {data && (
                <p className="text-xs text-muted-foreground">
                  {data.days === 1 ? "Les dernières 24 heures" : `Les ${data.days} derniers jours`}
                </p>
              )}
            </div>
            <div className="ml-auto flex items-center gap-1.5 max-sm:w-full max-sm:justify-between">
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                spacing={0}
                value={String(days)}
                onValueChange={pick}
                aria-label="Période"
              >
                {periods.map((p) => (
                  <ToggleGroupItem key={p} value={String(p)} className={`px-2.5 ${PICKED}`}>
                    {periodName(p)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={reload}
                    disabled={loading}
                    aria-label="Actualiser les chiffres"
                  >
                    <RefreshCw className={loading ? "animate-spin motion-reduce:animate-none" : undefined} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{at ? `Chiffres de ${clock(at)}. Actualiser` : "Actualiser"}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={toggleAuto}
                    aria-pressed={auto}
                    aria-label="Actualiser toutes les minutes"
                    className="aria-pressed:bg-primary/15 aria-pressed:text-primary"
                  >
                    <Timer />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {auto ? "Actualisé toutes les minutes. Arrêter" : "Actualiser toutes les minutes"}
                </TooltipContent>
              </Tooltip>
            </div>
          </header>
          <div className="mx-auto flex w-full max-w-[96rem] min-w-0 flex-col gap-4 p-4 md:p-6" aria-busy={loading}>
            {error && (
              <Alert variant="destructive">
                <AlertTitle>
                  {data ? "Les chiffres n'ont pas été actualisés" : "Les chiffres n'ont pas pu être chargés"}
                </AlertTitle>
                <AlertDescription>{error}</AlertDescription>
                <AlertAction>
                  <Button size="sm" variant="outline" onClick={reload}>
                    Réessayer
                  </Button>
                </AlertAction>
              </Alert>
            )}
            {!data ? (
              !error && <Loading />
            ) : view === "sauvegardes" ? (
              <Saves data={data} />
            ) : !r ? (
              <Alert>
                <AlertTitle>Le serveur ne garde pas de statistiques</AlertTitle>
                <AlertDescription>
                  Seuls les chiffres des sauvegardes en ligne sont disponibles : ouvrez la vue Sauvegardes.
                </AlertDescription>
                <AlertAction>
                  <Button size="sm" variant="outline" onClick={() => go("sauvegardes")}>
                    Voir les sauvegardes
                  </Button>
                </AlertAction>
              </Alert>
            ) : view === "joueurs" ? (
              data.insights && <Players insights={data.insights} days={data.days} />
            ) : view === "contenu" ? (
              data.insights && <Content insights={data.insights} />
            ) : view === "progression" ? (
              <Progression report={r} />
            ) : view === "combat" ? (
              <Combat report={r} insights={data.insights} />
            ) : view === "technique" ? (
              <Technique report={r} insights={data.insights} />
            ) : (
              <Overview data={data} report={r} go={go} />
            )}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
