import { createContext } from "react";
export const BadgeContext = createContext<ReadonlySet<string>>(new Set());
