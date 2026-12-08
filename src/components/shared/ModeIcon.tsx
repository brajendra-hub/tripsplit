"use client";

import {
  Bike,
  Bus,
  Car,
  Footprints,
  Plane,
  TrainFront,
  BedDouble,
  Utensils,
  Ticket,
  ShoppingBag,
  Receipt,
} from "lucide-react";
import type { ExpenseCategory, TravelMode } from "@/lib/engine";

export function ModeIcon({
  mode,
  className = "h-4 w-4",
}: {
  mode: TravelMode;
  className?: string;
}) {
  switch (mode) {
    case "train":
      return <TrainFront className={className} />;
    case "bus":
      return <Bus className={className} />;
    case "flight":
      return <Plane className={className} />;
    case "bike":
      return <Bike className={className} />;
    case "walk":
      return <Footprints className={className} />;
    default:
      return <Car className={className} />;
  }
}

export function CategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: ExpenseCategory;
  className?: string;
}) {
  switch (category) {
    case "stay":
      return <BedDouble className={className} />;
    case "food":
      return <Utensils className={className} />;
    case "transport":
      return <Car className={className} />;
    case "activities":
      return <Ticket className={className} />;
    case "shopping":
      return <ShoppingBag className={className} />;
    default:
      return <Receipt className={className} />;
  }
}
