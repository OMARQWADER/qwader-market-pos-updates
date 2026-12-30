import { useAuth } from "@/_core/hooks/useAuth";
import { Link, useLocation } from "wouter";
import { BarChart3, Boxes, ChevronLeft, ChevronRight, LayoutDashboard, LogOut, Monitor, RotateCcw, Settings2, ShoppingCart, Store, UsersRound, Warehouse, HandCoins, Tags } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

const nav = [
  { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
  { href: "/pos", label: "نقطة البيع", icon: Monitor, accent: true },
  { href: "/products", label: "المنتجات والمخزون", icon: Boxes },
  { href: "/purchases", label: "فواتير المشتريات", icon: ShoppingCart },
  { href: "/sales", label: "المبيعات والفواتير", icon: ShoppingCart },
  { href: "/reports", label: "التقارير والتحليلات", icon: BarChart3 },
  { href: "/people", label: "الموردون والعملاء", icon: UsersRound },
  { href: "/debts", label: "الذمم والأجل", icon: HandCoins },
  { href: "/returns", label: "المرتجعات", icon: RotateCcw },
];

export function AppShell({ children, title, eyebrow }: { children: ReactNode; title: string; eyebrow?: string }) {
  const [location, navigate] = useLocation();
  const { user, loading, logout } = useAuth();
  const offlineMode = import.meta.env.VITE_OFFLINE_MODE === "true";
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("qwader:sidebar-collapsed") === "true");
  const [seniorMode, setSeniorMode] = useState(() => localStorage.getItem("qwader:senior-mode") === "true");
  const [sidebarSide, setSidebarSide] = useState<"right" | "left">(() => localStorage.getItem("qwader:sidebar-side") === "left" ? "left" : "right");

  useEffect(() => { localStorage.setItem("qwader:sidebar-collapsed", String(sidebarCollapsed)); }, [sidebarCollapsed]);
  useEffect(() => {
    const onPreferences = () => { setSeniorMode(localStorage.getItem("qwader:senior-mode") === "true"); setSidebarSide(localStorage.getItem("qwader:sidebar-side") === "left" ? "left" : "right"); };
    window.addEventListener("qwader:preferences", onPreferences);
    return () => window.removeEventListener("qwader:preferences", onPreferences);
  }, []);

  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior }); }, [location]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (event.key === "F1" || event.code === "F1") {
        event.preventDefault();
        navigate("/pos");
      }
      if ((event.key === "F2" || event.code === "F2") && location.startsWith("/pos")) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("pos:new-sale"));
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [location, navigate]);

  useEffect(() => {
    let buffer = "";
    let lastAt = 0;
    let timer: number | undefined;
    const onGlobalScanner = (event: KeyboardEvent) => {
      const now = Date.now();
      const target = event.target as HTMLElement | null;
      const isEditable = !!target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (now - lastAt > 120) buffer = "";
      if (event.key === "Enter") {
        const code = buffer.trim(); buffer = "";
        if (code.length >= 4) {
          event.preventDefault();
          if (!location.startsWith("/pos")) navigate("/pos");
          window.clearTimeout(timer);
          timer = window.setTimeout(() => window.dispatchEvent(new CustomEvent("pos:barcode", { detail: code })), 120);
        }
        lastAt = now;
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
        if (!isEditable || now - lastAt < 120) buffer += event.key;
        lastAt = now;
      }
    };
    window.addEventListener("keydown", onGlobalScanner, true);
    return () => { window.removeEventListener("keydown", onGlobalScanner, true); if (timer) window.clearTimeout(timer); };
  }, [location, navigate]);

  if (loading) return <div className="loading-screen"><div className="loading-orb" /><p>جاري تجهيز النظام…</p></div>;
  return <div className={`app-shell ${sidebarCollapsed ? "sidebar-is-collapsed" : ""} ${seniorMode ? "senior-mode" : ""} sidebar-${sidebarSide}`} dir="rtl">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Store size={21} /></div><div><strong>بقالة قويدر</strong><span>QWADER MARKET</span></div></div>
      <button className="sidebar-toggle" onClick={() => setSidebarCollapsed(value => !value)} aria-label={sidebarCollapsed ? "توسيع القائمة" : "تصغير القائمة"}>{sidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}<span>{sidebarCollapsed ? "توسيع القائمة" : "تصغير القائمة"}</span></button>
      <div className="branch-pill"><span className="status-dot" /> الفرع الرئيسي <span className="branch-code">#01</span></div>
      <nav className="main-nav" aria-label="التنقل الرئيسي">
        <div className="nav-label">مساحات العمل</div>
        {nav.map(item => {
          const Icon = item.icon;
          const active = item.href === "/" ? location === "/" : location.startsWith(item.href);
          return <Link key={item.href} href={item.href} className={`nav-item ${active ? "active" : ""} ${item.accent ? "accent" : ""}`}><Icon size={18} strokeWidth={active ? 2.4 : 1.8} /><span>{item.label}</span>{item.accent && <kbd>F1</kbd>}</Link>;
        })}
        <div className="nav-label second">إدارة المحل</div>
        <Link href="/settings" className={`nav-item ${location.startsWith("/settings") ? "active" : ""}`}><Settings2 size={18} /><span>الصندوق والشفت</span></Link>
      </nav>
      <div className="sidebar-bottom">
        <div className="mini-status"><span className="status-dot" /><div><strong>{offlineMode ? "نظام محلي" : "النظام متصل"}</strong><small>{offlineMode ? "البيانات محفوظة في قاعدة البيانات" : "آخر مزامنة الآن"}</small></div></div>
        <div className="user-row"><div className="avatar">{(user?.name || "م").slice(0, 1)}</div><div className="user-meta"><strong>{user?.name || "المستخدم الحالي"}</strong><small>{user?.role === "admin" ? "مالك / مدير" : "موظف"}</small></div><button className="icon-button" aria-label="تسجيل الخروج" onClick={() => logout()}><LogOut size={16} /></button></div>
      </div>
    </aside>
    <main className={`main-content ${location.startsWith("/pos") ? "pos-main" : ""}`}>
      <header className="topbar"><div><p className="eyebrow">{eyebrow || "نظرة عامة"}</p><h1>{title}</h1></div><div className="topbar-actions"><div className="date-chip"><span className="status-dot" /> {new Intl.DateTimeFormat("ar-JO", { dateStyle: "full" }).format(new Date())}</div><Link href="/pos"><Button className="quick-pos"><Monitor size={17} /> فتح الكاشير <kbd>F1</kbd></Button></Link></div></header>
      {children}
    </main>
  </div>;
}
