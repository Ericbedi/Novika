"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Order } from "@/server/data/types";
import { Money } from "@/components/app/money";
import { StatusBadge } from "@/components/app/status-badge";
import { InitialsAvatar } from "@/components/app/bits";
import { cn } from "@/lib/utils";

interface RecentOrdersTableProps {
  orders: Order[];
  storeSlug: string;
  className?: string;
}

/** Une seule ligne défilante des 15 commandes les plus récentes. Une nouvelle commande remplace la plus ancienne. */
export function RecentOrdersTable({
  orders,
  storeSlug,
  className,
}: RecentOrdersTableProps) {
  const latestOrders = [...orders]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 15);

  return (
    <div
      className={cn(
        "rounded-2xl border border-black/[0.08] bg-[#FAF8F5] p-5 shadow-[0_2px_12px_rgba(17,17,17,0.03)]",
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-black/[0.06] pb-4 mb-4">
        <div>
          <h3 className="text-base font-bold text-[#111111]">
            Dernières commandes
          </h3>
          <p className="text-xs text-[#666660]">
            Commandes récentes en attente de confirmation ou livraison
          </p>
        </div>
        <Link
          href={`/app/${storeSlug}/commandes`}
          className="text-xs font-bold text-[#111111] hover:underline inline-flex items-center gap-1"
        >
          Toutes les commandes ({orders.length}) <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {latestOrders.length === 0 ? (
        <p className="text-sm text-[#666660]">Aucune commande récente.</p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:thin]">
          {latestOrders.map((order) => {
            const item = order.items[0];
            return (
              <Link
                key={order.id}
                href={`/app/${storeSlug}/commandes/${order.orderNumber}`}
                className="snap-start shrink-0 w-64 rounded-xl border border-black/[0.08] bg-white p-3 hover:bg-[#F4F1EA] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-[13px] font-semibold text-[#111111]">
                    {order.orderNumber}
                  </span>
                  <StatusBadge status={order.status} size="sm" />
                </div>
                <div className="mt-2 flex items-center gap-2.5">
                  <InitialsAvatar name={order.customerName} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111111] truncate">
                      {order.customerName}
                    </p>
                    <p className="num text-[11px] text-[#55555F] truncate">
                      {order.customerPhone}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[#111111] truncate">
                  {item?.productName}
                  {order.items.length > 1 && ` +${order.items.length - 1} autre`}
                </p>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="text-xs font-black text-[#111111]">
                    <Money value={order.totalAmount} />
                  </div>
                  <p className="num text-[10px] text-[#666660] truncate">
                    {order.createdAt}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
