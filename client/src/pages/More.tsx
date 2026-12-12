import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { Layout } from "@/components/Layout";
import { AccountActions } from "@/components/Sidebar";
import { recordRowHeight } from "@/components/ui/table";
import { moreNavigation, navigationHref } from "@/lib/navigation";

export default function More() {
  return (
    <Layout>
      <h1 className="text-2xl font-bold md:text-3xl">Diğer</h1>
      <div className="max-w-xl overflow-hidden rounded-2xl border bg-card">
        <nav aria-label="Diğer bölümler" className="divide-y divide-border">
          {moreNavigation.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={navigationHref(href)} className={`flex items-center gap-3 px-4 hover:bg-muted ${recordRowHeight}`}>
              <Icon className="size-5 text-primary" aria-hidden="true" />
              <span className="flex-1 font-medium">{label}</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </nav>
        <div className="space-y-1 border-t p-2">
          <AccountActions />
        </div>
      </div>
    </Layout>
  );
}
