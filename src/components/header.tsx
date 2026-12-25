import Link from "next/link";
import { getCurrentUser, shortAddress } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getChain } from "@/lib/chain";
import { formatUsdc } from "@/lib/money";
import { logoutAction } from "@/actions/auth";

async function WalletPill({ userId }: { userId: string }) {
  const wallet = await prisma.wallet.findFirst({ where: { userId, isDefault: true } });
  if (!wallet) return null;
  const balance = await getChain().getBalance(wallet.address, "USDC");
  return (
    <div className="hidden items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs sm:flex">
      <span className="h-2 w-2 rounded-full bg-emerald-500" title="Connected (mock)" />
      <span className="font-mono text-zinc-500">{shortAddress(wallet.address)}</span>
      <span className="font-semibold text-zinc-900">{formatUsdc(balance)}</span>
    </div>
  );
}

export async function Header() {
  const user = await getCurrentUser();

  const publicLinks = [
    { href: "/properties", label: "Properties" },
    { href: "/how-it-works", label: "How it works" },
    { href: "/learn", label: "Learn" },
  ];

  const appLinks =
    user && user.role !== "SPONSOR" && user.role !== "ADMIN"
      ? [
          { href: "/app/overview", label: "Overview" },
          { href: "/app/portfolio", label: "Portfolio" },
          { href: "/app/distributions", label: "Distributions" },
          { href: "/app/governance", label: "Governance" },
          { href: "/app/verification", label: "Verification" },
        ]
      : [];

  const consoleLink =
    user?.role === "SPONSOR"
      ? { href: "/console", label: "Sponsor console" }
      : user?.role === "ADMIN"
        ? { href: "/admin/offerings", label: "Admin" }
        : null;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4">
        <div className="flex min-w-0 items-center gap-3 sm:gap-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 text-sm font-bold text-white">
              K
            </span>
            <span className="text-base font-bold tracking-tight text-zinc-900">KOLONY</span>
          </Link>
          <span
            className="hidden items-center gap-1.5 rounded-full bg-[#7D00FF]/10 px-2.5 py-1 text-xs font-semibold text-[#7D00FF] ring-1 ring-inset ring-[#7D00FF]/25 sm:inline-flex"
            title="Stellar network · testnet · USDC settlement · Soroban contracts"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#7D00FF]" />
            Stellar Testnet
          </span>
          <nav className="hidden items-center gap-1 md:flex">
            {(user && appLinks.length > 0 ? [...publicLinks, ...appLinks] : publicLinks).map(
              (l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="rounded-md px-2.5 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                >
                  {l.label}
                </Link>
              )
            )}
            {consoleLink ? (
              <Link
                href={consoleLink.href}
                className="rounded-md px-2.5 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
              >
                {consoleLink.label}
              </Link>
            ) : null}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {user ? (
            <>
              <WalletPill userId={user.id} />
              <span className="hidden text-sm text-zinc-500 sm:block">{user.name}</span>
              <form action={logoutAction}>
                <button className="rounded-md px-2.5 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900">
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Mobile nav */}
      <nav className="flex gap-1 overflow-x-auto border-t border-zinc-100 px-3 py-1.5 md:hidden">
        {(user && appLinks.length > 0 ? [...publicLinks, ...appLinks] : publicLinks).map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
          >
            {l.label}
          </Link>
        ))}
        {consoleLink ? (
          <Link
            href={consoleLink.href}
            className="whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium text-emerald-700"
          >
            {consoleLink.label}
          </Link>
        ) : null}
      </nav>
    </header>
  );
}
