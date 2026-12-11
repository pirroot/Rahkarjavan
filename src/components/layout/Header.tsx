"use client";

import { LangSwitch } from "@/components/layout/LangSwitch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAuth, useSettings } from "@/hooks/use-auth";
import { useT } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  Home,
  Info,
  LogOut,
  Menu as MenuIcon,
  Newspaper,
  Phone,
  Search,
  Settings,
  User as UserIcon,
  Video,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

export function Header() {
  const {
    navigate,
    page,
    params,
    hamburgerOpen,
    setHamburgerOpen,
    searchOpen,
    setSearchOpen,
    user,
  } = useStore();
  const { logout } = useAuth();
  const settings = useSettings();
  const t = useT();
  const [searchQuery, setSearchQuery] = useState("");
  // Top-nav category list. We fetch once on mount; categories change rarely.
  const [navCategories, setNavCategories] = useState<any[]>([]);
  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => {
        // Show up to 6 article/video categories in the top bar; rest are
        // accessible from the magazine page.
        setNavCategories((d.categories || []).slice(0, 6));
      })
      .catch(() => {});
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate("search", { q: searchQuery.trim() });
      setSearchOpen(false);
    }
  };

  const siteName = settings.site_name || "راهکار جوان";
  const logoUrl = settings.logo_url || "";
  // Brand name + slogan are shown in Persian; the Google Translate widget
  // translates the whole page (including this text) when the visitor picks
  // English. Brand name carries translate="no" so the brand identity stays
  // intact — only the slogan gets translated.
  const siteNameDisplay = siteName;
  const slogan = t("slogan");

  return (
    <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b border-border">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-20 gap-4">
          {/* Hamburger Menu */}
          <div className="flex items-center gap-2">
            <Sheet open={hamburgerOpen} onOpenChange={setHamburgerOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hover:bg-secondary"
                  aria-label="منو"
                >
                  <MenuIcon className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-[320px] sm:w-[400px] bg-sidebar border-l border-sidebar-border p-0"
              >
                <SheetHeader className="p-6 pb-4 border-b border-sidebar-border">
                  <SheetTitle className="text-right text-lg font-bold text-sidebar-foreground">
                    {t("nav.menu")}
                  </SheetTitle>
                </SheetHeader>
                <div className="flex flex-col p-4 gap-1">
                  <MenuLink
                    icon={<Home className="h-4 w-4" />}
                    label={t("nav.home")}
                    onClick={() => navigate("home")}
                    active={page === "home"}
                  />
                  <MenuLink
                    icon={<Video className="h-4 w-4" />}
                    label={t("nav.videos")}
                    onClick={() => navigate("videos")}
                    active={page === "videos"}
                  />
                  <MenuLink
                    icon={<Newspaper className="h-4 w-4" />}
                    label={t("nav.magazine")}
                    onClick={() => navigate("magazine")}
                    active={page === "magazine"}
                  />
                  <MenuLink
                    icon={<Info className="h-4 w-4" />}
                    label={t("nav.about")}
                    onClick={() => navigate("about")}
                    active={page === "about"}
                  />
                  <MenuLink
                    icon={<Phone className="h-4 w-4" />}
                    label={t("nav.contact")}
                    onClick={() => navigate("contact")}
                    active={page === "contact"}
                  />

                  <div className="my-2 h-px bg-sidebar-border" />

                  {user ? (
                    <>
                      <MenuLink
                        icon={<UserIcon className="h-4 w-4" />}
                        label={t("nav.profile")}
                        onClick={() => navigate("profile")}
                        active={page === "profile"}
                      />
                      {(user.role === "ADMIN" || user.role === "EDITOR") && (
                        <MenuLink
                          icon={<Settings className="h-4 w-4" />}
                          label={t("nav.admin")}
                          onClick={() => navigate("admin")}
                          active={page === "admin"}
                        />
                      )}
                      <MenuLink
                        icon={<LogOut className="h-4 w-4" />}
                        label={t("nav.logout")}
                        onClick={logout}
                        active={false}
                        danger
                      />
                    </>
                  ) : (
                    <MenuLink
                      icon={<UserIcon className="h-4 w-4" />}
                      label={t("nav.login")}
                      onClick={() => navigate("auth")}
                      active={page === "auth"}
                    />
                  )}
                </div>
              </SheetContent>
            </Sheet>

            {/* Logo + Slogan — larger and more prominent so visitors
                immediately recognise this as a news site.
                translate="no" on the brand container tells Google Translate
                to leave the brand name + logo untranslated (brand identity
                stays intact). The slogan sits outside translate="no" so
                it DOES get translated for English visitors. */}
            <button
              onClick={() => navigate("home")}
              className="flex items-center gap-3 hover:opacity-90 transition-opacity"
            >
              <span translate="no">
                {logoUrl ? (
                  <Image
                    src={logoUrl}
                    alt={siteName}
                    width={50}
                    height={50}
                    className="h-14 w-auto max-w-50 object-contain rounded-lg"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl brand-gradient flex items-center justify-center text-primary-foreground font-bold text-2xl shrink-0 shadow-lg shadow-primary/20">
                    ر
                  </div>
                )}
              </span>
              <span className="hidden sm:flex text-xs text-muted-foreground font-medium leading-tight">
                {slogan}
              </span>
            </button>
          </div>

          {/* Search (center) */}
          <div className="flex-1 max-w-md hidden md:block">
            <form onSubmit={handleSearch} className="relative">
              <Input
                type="text"
                placeholder={t("search.placeholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-secondary border-border pr-9 focus-visible:ring-primary"
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary"
              >
                <Search className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-2">
            {/* Language toggle (fa ⇄ en) — drives the Google Translate widget
                via the `googtrans` cookie; the whole page is then reloaded so
                the widget translates everything to English (and back). */}
            <LangSwitch />
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label="جستجو"
            >
              {searchOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Search className="h-5 w-5" />
              )}
            </Button>

            {user ? (
              <button
                onClick={() => navigate("profile")}
                className="flex items-center gap-2 hover:bg-secondary rounded-md px-2 py-1 transition-colors"
              >
                <Avatar className="w-8 h-8 border border-border">
                  <AvatarImage src={user.avatar || undefined} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                    {user.displayName?.charAt(0) || user.name?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
                <span className="text-sm hidden lg:inline text-foreground">
                  {user.displayName || user.name}
                </span>
              </button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => navigate("auth")}
                className="text-foreground hover:bg-secondary"
              >
                <UserIcon className="h-4 w-4 ml-1" />
                <span className="hidden sm:inline">ورود</span>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile search */}
        {searchOpen && (
          <div className="md:hidden pb-3">
            <form onSubmit={handleSearch} className="relative">
              <Input
                type="text"
                placeholder={t("search.placeholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
                className="bg-secondary border-border pr-9"
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                <Search className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Section navigation bar — separates the two main site sections:
          رسانه تصویری (home) | مجله خبری (magazine) | دسته‌بندی‌ها | درباره/تماس.
          Visible only on md+ screens (mobile users use the hamburger menu). */}
      <nav className="hidden md:block border-t border-border bg-background/95">
        <div className="container mx-auto px-4">
          <div className="flex items-center gap-1 h-10 overflow-x-auto no-scrollbar">
            <SectionLink
              label={t("nav.home")}
              active={page === "home"}
              onClick={() => navigate("home")}
            />
            <SectionLink
              label={t("nav.videos")}
              active={page === "videos"}
              onClick={() => navigate("videos")}
            />
            <SectionLink
              label={t("nav.magazine")}
              active={page === "magazine"}
              onClick={() => navigate("magazine")}
            />
            <div className="w-px h-4 bg-border mx-1 shrink-0" />
            {navCategories.map((cat) => (
              <SectionLink
                key={cat.id}
                label={cat.name}
                dotColor={cat.color}
                active={page === "category" && params.slug === cat.slug}
                onClick={() => navigate("category", { slug: cat.slug })}
              />
            ))}
            <div className="w-px h-4 bg-border mx-1 shrink-0" />
            <SectionLink
              label={t("nav.about")}
              active={page === "about"}
              onClick={() => navigate("about")}
            />
            <SectionLink
              label={t("nav.contact")}
              active={page === "contact"}
              onClick={() => navigate("contact")}
            />
          </div>
        </div>
      </nav>

      {/* Breaking news ticker — placed BELOW the header bar (آخرین خبرها) */}
      <BreakingNewsTicker />
    </header>
  );
}

function SectionLink({
  label,
  active,
  onClick,
  dotColor,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  dotColor?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "shrink-0 px-3 py-1.5 text-sm rounded-md transition-colors flex items-center gap-1.5",
        active
          ? "text-primary font-semibold"
          : "text-foreground/80 hover:text-primary hover:bg-secondary/60",
      )}
    >
      {dotColor && (
        <span style={{ color: dotColor }} className="text-[10px]">
          ●
        </span>
      )}
      {label}
    </button>
  );
}

function MenuLink({
  icon,
  label,
  onClick,
  active,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active: boolean;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors text-right",
        active
          ? "bg-primary/10 text-primary"
          : "text-sidebar-foreground hover:bg-sidebar-accent",
        danger && "text-destructive hover:bg-destructive/10",
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function BreakingNewsTicker() {
  const { navigate } = useStore();
  const t = useT();
  const [items, setItems] = useState<
    { id: string; title: string; slug: string }[]
  >([]);

  useEffect(() => {
    fetch("/api/articles?sort=latest&limit=8")
      .then((r) => r.json())
      .then((d) => {
        if (d.articles) {
          setItems(
            d.articles.map((a: any) => ({
              id: a.id,
              title: a.title,
              slug: a.slug,
            })),
          );
        }
      })
      .catch(() => {});
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="bg-primary text-primary-foreground py-1.5 overflow-hidden border-t border-primary-foreground/10">
      <div className="container mx-auto px-4 flex items-center gap-3">
        <span className="bg-primary-foreground text-primary px-2 py-0.5 text-xs font-bold rounded shrink-0">
          {t("ticker.label")}
        </span>
        <div className="flex-1 overflow-hidden">
          <div className="flex gap-8 animate-marquee whitespace-nowrap text-sm">
            {[...items, ...items].map((item, i) => (
              <span
                key={i}
                className="text-primary-foreground/90 cursor-pointer hover:text-primary-foreground"
                onClick={() => navigate("article", { slug: item.slug })}
              >
                {item.title}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
